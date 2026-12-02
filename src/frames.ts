// What the displays show, which picture plays and how bright the bar is: pure functions of one moment's View.
// src/main.ts builds the View every second and on every control; nothing here changes anything.
import { DAWN_BEHIND_TEXT, DAWN_STAGES, DUSK_BEHIND_TEXT, DUSK_STAGES, FADE_IN, MORNING_BEHIND_TEXT } from "./art.ts";
import { HOUR, MINUTE, durationText, minutesOf, nextRing, timeParts, timeText, weekdayOf } from "./clock.ts";
import type { Config } from "./config.ts";
import { demoStage, demoTimes } from "./demo.ts";
import type { Level } from "./light.ts";
import type { Phase } from "./plan.ts";
import { FRAME_MS, stageAt, type Program } from "./scene.ts";
import type { Element } from "./screen.ts";
import { covered, inUse, MENU, type MenuItem, type State } from "./state.ts";
import type { SavedAlarm } from "./store.ts";
import {
  backOf,
  card,
  clockFront,
  countdown,
  darkFront,
  dimmer,
  editorFront,
  hintFront,
  lowLine,
  menuFront,
  notYetFront,
  okFront,
  okTime,
  topLine,
  windPickFront,
  wordsOver,
} from "./views.ts";

export interface View {
  state: State;
  config: Config;
  alarm: SavedAlarm;
  phase: Phase;
  now: number;
  /** The bar's volume is 0: the alarm will be light only. */
  volumeZero: boolean;
  /** How far the bar's clock is ahead of the app's, in ms: countdowns are counted on the bar's. */
  skew: number;
}

/** The words under the ringing sun, and on the alarm setting's top line, take turns this often. */
const TURNS_MS = 3000;
const EDITOR_TURNS_MS = 2500;
/**
 * The dawn's brightness levels. The firmware's brightness curve (brightness_conv.c) makes each about the same step
 * up in light (some 15 %), as fine as whole numbers allow at the dim end; the drawn light rises smoothly between
 * them. Kept to 26 because the firmware saves every change to flash.
 */
const RAMP = [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 13, 15, 17, 20, 23, 27, 31, 36, 41, 47, 54, 61, 70, 79, 89, 100];
/** The display's brightness at night, and the words' share of their brightness when the app may not set it. */
const NIGHT_LEVEL = { off: 0, lowest: 0, low: 4, medium: 12 } as const;
const NIGHT_SHARE = { off: 0.12, lowest: 0.12, low: 0.22, medium: 0.4 } as const;
/** The last part of a look at the clock shows the alarm in words. */
const ALARM_PAGE_MS = 3500;
/** A look at the time at night: enough to read by, not the bar's daytime brightness. */
const LOOK_LEVEL = 15;
/** Wind down starts no brighter than this and falls in this many steps to the night level. */
const WIND_FROM = 60;
const WIND_STEPS = 10;
const FULL = 100;
/** The most stars "Not yet" shows: a row of 12 fills the display. */
const MOST_STARS = 12;
/** Without brightness control the light is dimmed by a black veil: this dark at the dawn's start, in this many steps. */
const VEIL_MOST = 0.9;
const VEIL_STEPS = 40;

const wholeMinutes = (ms: number): number => Math.round(ms / MINUTE);
const barSeconds = (v: View, at: number): number => Math.round((at + v.skew) / 1000);
const timeOf = (v: View, ms: number): string => timeText(minutesOf(ms), v.config.hour24);
const alarmText = (v: View): string => timeText(v.alarm.minutes, v.config.hour24);
const isNight = (phase: Phase): boolean => phase.kind !== "clock" || phase.night;

/** Words over the full morning light. */
const MORNING_WORDS = wordsOver(MORNING_BEHIND_TEXT);

/** How far the demo's dawn has come, 0 to 1 (full at the alarm). */
function demoDawn(v: View): number {
  const demo = v.state.demo;
  if (demo === null) return 1;
  const { dawnAt, sunAt } = demoTimes(v.config.child);
  return Math.max(0, Math.min(1, (v.now - demo.start - dawnAt) / (sunAt - dawnAt)));
}

/** The light behind the demo's words at this moment of its dawn. */
function demoLight(v: View): readonly [number, number, number] {
  const into = demoDawn(v);
  return into >= 1 ? MORNING_BEHIND_TEXT : DAWN_BEHIND_TEXT[Math.max(0, Math.floor(into * DAWN_STAGES))];
}

/** Minutes past midnight, brought round into one day. */
const dayMinutes = (minutes: number): number => ((minutes % 1440) + 1440) % 1440;

/**
 * The demo, stage by stage (src/demo.ts): what a real night shows at each, at made-up times around the alarm, so the
 * night clock reads the minute before the dawn and the dawn's time runs on to the alarm. A turn shows "OK: stop".
 */
function demoFront(v: View): Element[] {
  const { state, config, now } = v;
  if (state.demo === null) return [];
  const since = now - state.demo.start;
  const { stage, at } = demoStage(config.child, since);
  const alarm = v.alarm.minutes;
  const dawn = wholeMinutes(config.dawn);
  const stopHint = now < state.stopHintUntil;
  switch (stage) {
    case "night":
      if (stopHint) return [...lowLine("OK: stop", wordsOver(demoLight(v)))];
      if (config.child) return [];
      return clockFront({ now: dayMinutes(alarm - dawn - 1), hour24: config.hour24, alarmOn: true, alarm, share: 1, alarmPage: false });
    case "dawn": {
      const colour = wordsOver(demoLight(v));
      if (stopHint) return [...lowLine("OK: stop", colour)];
      if (config.child) return [];
      return [...lowLine(timeText(dayMinutes(alarm - dawn + Math.round(demoDawn(v) * dawn)), config.hour24), colour)];
    }
    case "ring": {
      const hint = stopHint || Math.floor((since - at) / TURNS_MS) % 2 === 1 ? "OK: stop" : "Start: snooze";
      return [topLine(timeText(alarm, config.hour24), MORNING_WORDS), ...lowLine(hint, MORNING_WORDS)];
    }
    case "snooze":
      return [topLine("Snooze", MORNING_WORDS), countdown("s_count", barSeconds(v, state.demo.start + at + config.snooze), "Snooze", true, MORNING_WORDS), ...lowLine("OK: stop", MORNING_WORDS)];
    case "morning":
      if (config.child) return okFront();
      return [topLine("Good morning", MORNING_WORDS), ...lowLine(stopHint ? "OK: stop" : timeText(dayMinutes(alarm + wholeMinutes(config.snooze)), config.hour24), MORNING_WORDS)];
    default:
      return [];
  }
}

const MENU_LINES: Record<MenuItem, (v: View) => [string, string]> = {
  time: (v) => ["Alarm time", alarmText(v)],
  onoff: (v) => ["Alarm", v.alarm.on ? "On" : "Off"],
  wind: (v) => ["Wind down", `${wholeMinutes(v.config.wind)} min sunset`],
  demo: () => ["Demo", "a night in 1 min"],
};

export function menuLine(v: View): [string, string] {
  return MENU_LINES[MENU[v.state.menuItem]](v);
}

// ---------------------------------------------------------------- the front display

export function frontOf(v: View): Element[] {
  const { state, config, phase, now } = v;
  if (state.hint >= 0) return hintFront(state.hint, config.child);
  if (state.card !== null) return card(state.card.top, state.card.bottom);
  if (now < state.leaveUntil) return card("Alarm is on", "Back again: leave");
  if (now < state.notYetUntil && (phase.kind === "sleep" || phase.kind === "dawn")) {
    return notYetFront(Math.max(1, Math.min(MOST_STARS, Math.ceil((phase.ring - now) / HOUR))));
  }
  const stopHint = now < state.stopHintUntil;
  switch (state.mode) {
    case "menu": {
      const [title, value] = menuLine(v);
      // The value shows first after every turn, then which control opens the item, in turns.
      const showHint = Math.floor((now - state.lastInput) / EDITOR_TURNS_MS) % 2 === 1;
      const hint = MENU[state.menuItem] === "onoff" ? "Start: switch" : "Start: open";
      return menuFront({ item: state.menuItem, count: MENU.length, title, value, hint: showHint ? hint : null });
    }
    case "editor":
      return editorFront(state.editing, config.hour24, Math.floor(now / EDITOR_TURNS_MS) % 2 === 1);
    case "windPick":
      return windPickFront(wholeMinutes(state.windLength), Math.floor(now / EDITOR_TURNS_MS) % 2 === 1);
    case "demo":
      return demoFront(v);
    case "wind": {
      if (state.wind === null) return [];
      // Wind down fades in out of black: the words follow the light behind them as it comes up.
      const shown = Math.min(1, (now - state.wind.start) / (FADE_IN * FRAME_MS));
      const behind = DUSK_BEHIND_TEXT[stageAt(state.wind.start, state.wind.end, DUSK_STAGES, now)];
      const colour = wordsOver([behind[0] * shown, behind[1] * shown, behind[2] * shown]);
      if (stopHint) return [...lowLine("OK: stop", colour)];
      return [...lowLine("Bed in", colour), countdown("s_count", barSeconds(v, state.wind.end), "Bed in", false, colour)];
    }
    default:
      return homeFront(v);
  }
}

/** The clock, the dawn, the alarm and the morning. */
function homeFront(v: View): Element[] {
  const { state, config, phase, now } = v;
  const minutes = minutesOf(now);
  const peek = now < state.peekUntil;
  switch (phase.kind) {
    case "sleep":
      return [];
    case "dawn": {
      if (config.child) return [];
      const colour = wordsOver(DAWN_BEHIND_TEXT[Math.min(DAWN_STAGES - 1, Math.floor(phase.progress * DAWN_STAGES))]);
      return [...lowLine(peek ? `Alarm ${alarmText(v)}` : timeText(minutes, config.hour24), colour)];
    }
    case "ring":
      return [topLine(timeText(minutes, config.hour24), MORNING_WORDS), ...lowLine(Math.floor(now / TURNS_MS) % 2 === 0 ? "Start: snooze" : "OK: stop", MORNING_WORDS)];
    case "snooze":
      // A look at the time puts it on the top line; "Snooze" and the minutes left move down, so they keep their label.
      if (peek) return [topLine(timeText(minutes, config.hour24), MORNING_WORDS), ...lowLine("Snooze", MORNING_WORDS), countdown("s_count_low", barSeconds(v, phase.until), "Snooze", false, MORNING_WORDS)];
      return [topLine("Snooze", MORNING_WORDS), countdown("s_count", barSeconds(v, phase.until), "Snooze", true, MORNING_WORDS), ...lowLine("OK: stop", MORNING_WORDS)];
    case "morning":
      if (config.child) {
        if (!peek) return okFront();
        const { digits, half } = timeParts(minutes, config.hour24);
        return okFront().concat(okTime(digits, half, MORNING_WORDS));
      }
      return [topLine("Good morning", MORNING_WORDS), ...lowLine(phase.missed ? `Rang at ${timeOf(v, phase.ring)}` : timeText(minutes, config.hour24), MORNING_WORDS)];
    case "clock": {
      if (config.night === "off" && phase.night && !peek) return darkFront();
      const share = config.bright || peek || !phase.night ? 1 : NIGHT_SHARE[config.night];
      // The second half of a look tells the alarm in words; the bell says only that it is on.
      const alarmPage = peek && state.peekUntil - now <= ALARM_PAGE_MS;
      return clockFront({ now: minutes, hour24: config.hour24, alarmOn: v.alarm.on, alarm: v.alarm.minutes, share, alarmPage });
    }
  }
}

// ---------------------------------------------------------------- the picture and the brightness

export function pictureOf(v: View): Program | null {
  const { state, config, phase, now } = v;
  if (covered(state, now)) return null;
  if (state.mode === "demo" && state.demo !== null) {
    // The dawn sped up from the first moment (a grown-up's night clock sits on its dark start; a child's moon comes
    // first), then the full light, moving.
    const since = now - state.demo.start;
    const { dawnAt, dayAt } = demoTimes(config.child);
    if (since < dawnAt) return { kind: "moon" };
    return since < dayAt ? { kind: "preview", start: state.demo.start + dawnAt } : { kind: "day" };
  }
  if (state.mode === "wind" && state.wind !== null) return { kind: "dusk", start: state.wind.start, end: state.wind.end };
  if (state.mode !== "home") return null;
  if (phase.kind === "sleep") return { kind: "moon" };
  if (phase.kind === "clock") return null;
  // The dawn, the ringing, the snooze and the morning are one program, so the sun goes on climbing whatever is pressed.
  return { kind: "dawn", start: phase.ring - v.config.dawn, ring: phase.ring };
}

/** The level the display should be at. `own` is the bar's own brightness as a number (auto counts as mid-way). */
export function brightnessOf(v: View, own: number): Level {
  const { state, config, phase, now } = v;
  const night = NIGHT_LEVEL[config.night];
  const light = lightLevel(phase, night);
  if (inUse(state, now) || state.mode === "demo") {
    if (!isNight(phase)) return "own";
    const look = Math.max(night, Math.min(own, LOOK_LEVEL));
    // A look at the time over the light (the dawn, the snooze, a child's "OK to get up!") never darkens it.
    return light !== null && state.mode === "home" && !covered(state, now) ? Math.max(look, light) : look;
  }
  if (state.mode === "wind" && state.wind !== null) {
    const from = Math.min(own, WIND_FROM);
    const done = Math.min(1, Math.floor(((now - state.wind.start) / (state.wind.end - state.wind.start)) * WIND_STEPS) / WIND_STEPS);
    return Math.max(night, Math.round(from + (night - from) * done));
  }
  if (light !== null) return light;
  if (phase.kind === "clock") return phase.night ? night : "own";
  return night;
}

/** The light's own level: the dawn's ramp, then full from the alarm on; null for the clock and the night. */
function lightLevel(phase: Phase, night: number): number | null {
  switch (phase.kind) {
    case "dawn":
      return Math.max(night, RAMP[Math.min(RAMP.length - 1, Math.floor(phase.progress * RAMP.length))]);
    case "ring":
    case "snooze":
    case "morning":
      return FULL;
    default:
      return null;
  }
}

/** The veil that dims the light when the app may not set the display's brightness; null when none is needed. */
export function veilOf(v: View): Element | null {
  const { state, config, phase, now } = v;
  if (config.bright || covered(state, now)) return null;
  let darkness = 0;
  if (state.mode === "wind" && state.wind !== null) darkness = (now - state.wind.start) / (state.wind.end - state.wind.start);
  else if (state.mode === "home" && phase.kind === "dawn") darkness = 1 - phase.progress;
  else return null;
  const steps = Math.round(Math.min(1, Math.max(0, darkness)) ** 1.3 * VEIL_STEPS);
  return steps === 0 ? null : dimmer((VEIL_MOST * steps) / VEIL_STEPS);
}

// ---------------------------------------------------------------- the back display

export function backViewOf(v: View): Element[] {
  const { state, config, phase, now, alarm } = v;
  const headline = !alarm.on ? "Alarm off" : config.child ? `Wake up ${alarmText(v)}` : `Alarm ${alarmText(v)}`;
  return backOf({
    now: minutesOf(now),
    hour24: config.hour24,
    headline,
    detail: detailOf(v),
    controls: controlsOf(v),
    share: config.bright || inUse(state, now) || !isNight(phase) || phase.kind !== "clock" ? 1 : NIGHT_SHARE[config.night],
  });
}

function detailOf(v: View): string {
  const { state, config, phase, now, alarm } = v;
  if (state.mode === "demo") return "Demo: a night in a minute";
  if (alarm.on && v.volumeZero && config.sound !== "off" && !config.child) return "Bar volume is 0: light only";
  switch (phase.kind) {
    case "dawn":
      return `Sunrise until ${timeOf(v, phase.ring)}`;
    case "ring":
      return `Ringing since ${timeOf(v, phase.since)}`;
    case "snooze":
      return `Snoozed until ${timeOf(v, phase.until)}`;
    case "morning":
      return config.child ? "OK to get up" : phase.missed ? `Rang at ${timeOf(v, phase.ring)}, not stopped` : "Good morning";
    default: {
      // Start/Pause switches the alarm on from the clock only; elsewhere it does that screen's own thing.
      if (!alarm.on) return config.child ? "Hold OK: set it" : state.mode === "home" && state.hint < 0 ? "Press Start to switch it on" : "Switch it on in the menu";
      const next = nextRing(now, alarm.minutes, config.days);
      const day = config.days === "all" ? "" : ` ${weekdayOf(next)}`;
      // The dawn's start without AM or PM leaves room for how long there is to sleep.
      return `Sunrise${day} ${timeParts(minutesOf(next - config.dawn), config.hour24).digits}, in ${durationText(next - config.dawn - now)}`;
    }
  }
}

/**
 * The controls of the screen showing, as the back display lists them: Start/Pause first, then OK, the wheel, a hold,
 * and always Back. Each names what it does here; a control that does nothing here is left out.
 */
export function controlsOf(v: View): (readonly [string, string])[] {
  const { state, config, phase, alarm } = v;
  if (state.hint >= 0) return [["Start", "next tip"], ["OK", "next tip"], ["Turn", "next tip"], ["Back", "end tips"]];
  // Back one level up names where it goes, in the app's own word.
  if (state.mode === "menu") return [["Start", "open"], ["OK", "open"], ["Turn", "choose"], ["Back", "clock"]];
  if (state.mode === "editor") return [["Start", "save"], ["OK", "save"], ["Turn", `${config.step} min a click`], ["Back", "cancel"]];
  if (state.mode === "wind") return [["Start", "stop wind down"], ["OK", "stop wind down"], ["Back", "stop wind down"]];
  if (state.mode === "windPick") return [["Start", "begin"], ["OK", "begin"], ["Turn", "5 min a click"], ["Back", "menu"]];
  if (state.mode === "demo") return [["Start", "end demo"], ["OK", "end demo"], ["Back", "end demo"]];
  if (config.child) {
    const does = phase.kind === "sleep" || phase.kind === "dawn" ? "how long to sleep" : "see the time";
    // A child's Back does nothing; the bar takes a held Back itself and leaves the app, which is the grown-ups' way out.
    return [["Start", does], ["OK", does], ["Turn", does], ["Hold OK", "parents' menu"], ["Hold Back", "leave"]];
  }
  const snooze = `snooze ${wholeMinutes(config.snooze)} min`;
  if (phase.kind === "ring") return [["Start", snooze], ["OK", "stop"], ["Turn", snooze], ["Back", "stop"]];
  if (phase.kind === "snooze") return [["Start", "see the time"], ["OK", "stop"], ["Turn", "see the time"], ["Back", "stop"]];
  // "Good morning": any control puts it away and shows the clock.
  if (phase.kind === "morning") return [["Start", "clock"], ["OK", "clock"], ["Turn", "clock"], ["Back", "clock"]];
  return [["Start", alarm.on ? "alarm off" : "alarm on"], ["OK", "menu"], ["Turn", "see the time"], ["Back", "leave"]];
}
