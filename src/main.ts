// Sunrise: a bedside clock that wakes you with a light that grows like a sunrise.
//
//   The clock    wheel: see the time, then the alarm   OK: the menu   Start: alarm on or off   Back: leave
//   The menu     wheel: choose   Start or OK: open   Back: the clock. Alarm time, Alarm on/off, Wind down, Demo
//   Alarm time   wheel: the time   Start or OK: save and switch on   Back: cancel
//   Wind down    wheel: 10 to 30 minutes   Start or OK: begin   Back: the menu
//   Demo         a whole night in about a minute; any press ends it
//   The dawn     the display becomes the light and the bar's brightness rises with it, to full at the alarm
//   Ringing      Start or the wheel: snooze   OK or Back: stop
//   Snoozed      Start or the wheel: see the time   OK or Back: stop
//   A child      hold OK: the parents' menu   Back: nothing (a grown-up holds Back, and the bar leaves the app)
//
// This file only wires the parts together. Where the night stands is worked out from the time every second
// (plan.ts); what happens by itself is course.ts, what a control does is input.ts and actions.ts, what the displays
// show is frames.ts, the light's animation sections are scene.ts and the bar's brightness is light.ts.
import { device } from "@shared/device";
import manifest from "./appmeta/manifest.json";
import { createActions } from "./actions.ts";
import { createBarReader } from "./bar.ts";
import { DEFAULTS, sameConfig } from "./config.ts";
import { createCourse } from "./course.ts";
import { backViewOf, brightnessOf, frontOf, pictureOf, veilOf } from "./frames.ts";
import { controlOf, handle, type Control } from "./input.ts";
import { createLight } from "./light.ts";
import { createModel, phaseOf, viewOf } from "./model.ts";
import { createScene } from "./scene.ts";
import { createScreen } from "./screen.ts";
import { measureSkew } from "./skew.ts";
import { createPlayer } from "./sound.ts";
import { startHints, yieldToAlarm } from "./state.ts";
import { hintSeen, loadAlarm, loadAnswer, reportStorageTo } from "./store.ts";
import { createTimer } from "./timer.ts";
import { hintCount } from "./views.ts";

const APP = manifest.id;

/** The tick: once a second, just after the second turns on the app's clock, so the minutes change on time. */
const TICK_MS = 1000;
const TICK_LATE_MS = 5;
/** The settings are read again every few seconds (changes made in the bar's web page), the volume every minute. */
const SETTINGS_EVERY_TICKS = 5;
const VOLUME_EVERY_TICKS = 60;

function main(): void {
  const report = (err: unknown): void => console.error(`${APP}: ${err instanceof Error ? err.message : String(err)}`);
  reportStorageTo(report);

  const model = createModel(loadAlarm(), loadAnswer());
  const { state } = model;
  // While a BUSY session holds the displays (firmware 1.5.1 refuses the app's frames then), the bar has its own
  // brightness back.
  let held = false;
  const screen = createScreen(APP, device, report, (now) => {
    held = now;
    draw();
  });
  const scene = createScene();
  const player = createPlayer(APP, report);
  const light = createLight(() => model.config.bright, report);
  const bar = createBarReader(report);
  const tickTimer = createTimer();
  const actions = createActions(model, player, leave);
  const course = createCourse(model, player, actions);
  let ticks = 0;
  let ready = false;
  let stopped = false;

  function draw(led?: string): void {
    if (stopped || !ready) return;
    const now = Date.now();
    const view = viewOf(model, now);
    const frame = frontOf(view);
    const picture = scene.at(pictureOf(view), now);
    if (picture !== null) frame.push(picture);
    const veil = veilOf(view);
    if (veil !== null) frame.push(veil);
    screen.show(frame.concat(backViewOf(view)), led);
    light.want(held ? "own" : brightnessOf(view, light.ownLevel()));
  }

  function tick(): void {
    if (stopped) return;
    ticks += 1;
    const led = course.step(Date.now());
    if (ticks % SETTINGS_EVERY_TICKS === 0) readSettings();
    if (ticks % VOLUME_EVERY_TICKS === 1) readVolume();
    draw(led);
    tickTimer.start(TICK_MS - (Date.now() % TICK_MS) + TICK_LATE_MS, tick);
  }

  function readSettings(): void {
    void bar
      .settings()
      .then((next) => {
        if (stopped || next === null || sameConfig(next, model.config)) return;
        model.config = next;
        if (state.hint >= hintCount(next.child)) state.hint = hintCount(next.child) - 1;
        draw();
      })
      .catch(report);
  }

  function readVolume(): void {
    void bar
      .volumeIsZero()
      .then((zero) => {
        if (zero !== null) model.volumeZero = zero;
      })
      .catch(report);
  }

  function leave(): void {
    if (stopped) return;
    stopped = true;
    tickTimer.cancel();
    player.stop();
    screen.close();
    void light
      .restore()
      .catch(report)
      .then(() => setTimeout(unbind, 0));
  }

  /**
   * Controls pressed in the moment before the settings and the bar's brightness are read: a few are kept and handled
   * in order once the app is ready, so no press is lost at launch.
   */
  const early: Control[] = [];
  const EARLY_MOST = 4;

  const unbind = listen("input", (event) => {
    if (stopped) return;
    const control = controlOf(event);
    if (control === null) return;
    if (!ready) {
      if (early.length < EARLY_MOST) early.push(control);
      return;
    }
    onControl(control);
  });

  function onControl(control: Control): void {
    if (control.key === "back" && !control.long) {
      // Firmware 1.3.1 takes the app's elements away on a short Back: start again from a clean display.
      screen.reset();
      scene.restart();
    }
    const now = Date.now();
    const phase = phaseOf(model, now);
    yieldToAlarm(state, phase, false);
    handle(control, { state, phase, config: model.config, alarmOn: model.alarm.on, alarmMinutes: model.alarm.minutes, now, act: actions });
    draw();
  }

  // The first frame waits only for the settings and the bar's brightness (two quick answers), not for the clock
  // measurement, which takes up to a second and a half: until then the bar would show its own "Loading...".
  void Promise.all([bar.settings(), light.begin().catch(report)])
    .then(([settings]) => {
      if (stopped) return;
      model.config = settings ?? DEFAULTS;
      ready = true;
      course.begin(Date.now());
      // The tips show at the first launch, and at every launch with Show tips on Always (settings that cannot be
      // read count as Once).
      const first = !hintSeen();
      if (first || model.config.tipsAlways) startHints(state, Date.now(), first);
      tick();
      for (const control of early.splice(0)) onControl(control);
    })
    .catch(report);
  void measureSkew()
    .catch(() => 0)
    .then((skew) => {
      if (stopped) return;
      model.skew = skew;
      draw();
    });
}

main();
