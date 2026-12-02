// The controls: one handler for each screen. A handler changes the State and asks the app (Actions) for whatever
// reaches beyond it: sounds, saved data, answers to a ring, leaving.
import { moveMinutes } from "./clock.ts";
import type { Config } from "./config.ts";
import type { Phase } from "./plan.ts";
import { HINT_TURN_GUARD_MS, MENU, STOP_HINT_MS, goHome, moveWind, openEditor, openMenu, openWindPick, type State } from "./state.ts";

/** A look at the time lasts this long; a child's "Not yet" half as long. */
const PEEK_MS = 8000;
const NOT_YET_MS = 4000;
/** A second Back within this time leaves while the alarm is on. */
export const LEAVE_MS = 4000;

/**
 * One control, as the app uses it: a wheel click, or a short or long press of a button. A press held past 0.3 s
 * comes as `long` instead of `short`; it counts as the same press wherever the screen has no hold action (only a
 * child's clock has one: holding OK opens the parents' menu), so a slow press is never lost. Repeats count for nothing.
 */
export interface Control {
  turn: number;
  key: "ok" | "start" | "back" | null;
  long: boolean;
}

/** The control in an input event; null for the parts of a press that are not a control (down, up, repeat). */
export function controlOf(event: BusyInputEvent): Control | null {
  if (event.key === "encoder") return { turn: event.delta, key: null, long: false };
  if (event.action === "short") return { turn: 0, key: event.key, long: false };
  if (event.action === "long") return { turn: 0, key: event.key, long: true };
  return null;
}

/** What a control can ask of the app beyond the State. */
export interface Actions {
  snooze(): void;
  stop(): void;
  switchAlarm(on: boolean): void;
  saveAlarm(minutes: number): void;
  dismissMorning(): void;
  /** Starts Wind down, this long (ms). */
  startWind(length: number): void;
  startDemo(): void;
  /** The next hint card, or the end of the tips after the last; `byItself` when no control moved it on. */
  nextHint(byItself: boolean): void;
  /** Puts the hint cards away (Back). */
  endHints(): void;
  leave(): void;
  blip(): void;
}

export interface Context {
  state: State;
  phase: Phase;
  config: Config;
  alarmOn: boolean;
  alarmMinutes: number;
  now: number;
  act: Actions;
}

/** A press of the button, short or held. */
const press = (c: Control, key: Control["key"]): boolean => c.key === key;

export function handle(c: Control, ctx: Context): void {
  const { state, phase, config } = ctx;
  ctx.state.lastInput = ctx.now;
  if (state.hint >= 0) onHints(c, ctx);
  else if (state.mode === "wind" || state.mode === "demo") onActivity(c, ctx);
  else if (state.mode === "menu") onMenu(c, ctx);
  else if (state.mode === "editor") onEditor(c, ctx);
  else if (state.mode === "windPick") onWindPick(c, ctx);
  else if (!config.child && (phase.kind === "ring" || phase.kind === "snooze" || phase.kind === "morning")) onAlarm(c, ctx);
  else if (config.child) onChild(c, ctx);
  else if (press(c, "back")) onLeave(ctx);
  else onClock(c, ctx);
}

/**
 * The first-launch tips: each control moves on one card and does nothing else, so no card is skipped and no press is
 * used up. A turn too soon after a card came up is the rest of the turn that brought it. Back puts them away.
 */
function onHints(c: Control, ctx: Context): void {
  const { state, now } = ctx;
  if (press(c, "back")) ctx.act.endHints();
  else if (c.turn === 0 || now - state.hintAt >= HINT_TURN_GUARD_MS) ctx.act.nextHint(false);
}

/** Wind down and the demo: a press stops them; a turn says so. */
function onActivity(c: Control, ctx: Context): void {
  if (c.turn !== 0) ctx.state.stopHintUntil = ctx.now + STOP_HINT_MS;
  else goHome(ctx.state);
}

function onMenu(c: Control, ctx: Context): void {
  const { state } = ctx;
  if (c.turn !== 0) {
    state.menuItem = (state.menuItem + c.turn + MENU.length) % MENU.length;
    ctx.act.blip();
  } else if (press(c, "start") || press(c, "ok")) {
    // Start/Pause and OK both open the item chosen, as in every menu of the BUSY Bar apps.
    const item = MENU[state.menuItem];
    if (item === "time") openEditor(state, ctx.alarmMinutes, false);
    else if (item === "onoff") ctx.act.switchAlarm(!ctx.alarmOn);
    else if (item === "wind") openWindPick(state, ctx.config.wind);
    else ctx.act.startDemo();
  } else if (press(c, "back")) state.mode = "home";
}

function onEditor(c: Control, ctx: Context): void {
  const { state } = ctx;
  if (c.turn !== 0) state.editing = moveMinutes(state.editing, c.turn, ctx.config.step);
  // Saving is this screen's main thing: Start/Pause does it, and OK too.
  else if (press(c, "start") || press(c, "ok")) ctx.act.saveAlarm(state.editing);
  else if (press(c, "back")) state.mode = state.editFromStart ? "home" : "menu";
}

/** Wind down's length, chosen as it starts: the wheel, 5 minutes a click; Start/Pause or OK begins. */
function onWindPick(c: Control, ctx: Context): void {
  const { state } = ctx;
  if (c.turn !== 0) state.windLength = moveWind(state.windLength, c.turn);
  else if (press(c, "start") || press(c, "ok")) ctx.act.startWind(state.windLength);
  else if (press(c, "back")) state.mode = "menu";
}

/**
 * Ringing: Start/Pause or the wheel snoozes, OK or Back stops, so a fumble or a knock on the nightstand never
 * silences it for good. Snoozed: OK or Back stops, Start/Pause or the wheel shows the time.
 * The morning: anything puts it away.
 */
function onAlarm(c: Control, ctx: Context): void {
  const { phase } = ctx;
  const stops = press(c, "ok") || press(c, "back");
  if (phase.kind === "ring") {
    if (stops) ctx.act.stop();
    else if (c.turn !== 0 || press(c, "start")) ctx.act.snooze();
  } else if (phase.kind === "snooze") {
    if (stops) ctx.act.stop();
    else ctx.state.peekUntil = ctx.now + PEEK_MS;
  } else ctx.act.dismissMorning();
}

/** Back leaves, but with the alarm on only when pressed again: a closed app cannot wake anyone. */
function onLeave(ctx: Context): void {
  const { state, now } = ctx;
  if (!ctx.alarmOn || now < state.leaveUntil) ctx.act.leave();
  else state.leaveUntil = now + LEAVE_MS;
}

/**
 * A child: holding OK opens the parents' menu; Back does nothing, so a child cannot leave (a grown-up holds Back: the
 * bar itself takes a held Back and leaves the app); anything else shows how long there is still to sleep, or the time
 * (by day, and beside "OK to get up!").
 */
function onChild(c: Control, ctx: Context): void {
  const { state, phase, now } = ctx;
  state.leaveUntil = 0;
  if (press(c, "back")) return;
  if (c.key === "ok" && c.long) openMenu(state);
  else if (phase.kind === "sleep" || phase.kind === "dawn") state.notYetUntil = now + NOT_YET_MS;
  else state.peekUntil = now + PEEK_MS;
}

function onClock(c: Control, ctx: Context): void {
  const { state, now } = ctx;
  state.leaveUntil = 0;
  if (c.turn !== 0) state.peekUntil = now + PEEK_MS;
  else if (press(c, "ok")) openMenu(state);
  else if (press(c, "start")) ctx.act.switchAlarm(!ctx.alarmOn);
}
