// What the app is doing besides keeping time: which screen is open, and the short-lived things on top of it (a
// card, a look at the time, a first-launch hint). One plain object, changed by src/input.ts and the tick in
// src/main.ts, read by src/frames.ts. No BUSY Bar imports: the tests (tests/) run it.
import type { Phase } from "./plan.ts";

/** "home" is the clock, the dawn and the alarm: which of them shows is the phase's business (src/plan.ts). */
export type Mode = "home" | "menu" | "editor" | "windPick" | "wind" | "demo";

export const MENU = ["time", "onoff", "wind", "demo"] as const;
export type MenuItem = (typeof MENU)[number];

export interface Card {
  top: string;
  bottom: string;
  until: number;
}

export interface State {
  mode: Mode;
  menuItem: number;
  /** The alarm time being set, in minutes past midnight. */
  editing: number;
  /** The alarm setting was opened by the first launch: Back goes to the clock, not the menu. */
  editFromStart: boolean;
  card: Card | null;
  /** The first-launch hint card showing, -1 for none, when it came up and when the next one is due. */
  hint: number;
  hintAt: number;
  hintUntil: number;
  /** The tips showing are the first ever: if they end by themselves, a grown-up goes on to set the alarm. */
  firstLaunch: boolean;
  /** Until when a look at the time, a child's "Not yet", the leave question and the "OK: stop" line show. */
  peekUntil: number;
  notYetUntil: number;
  leaveUntil: number;
  stopHintUntil: number;
  lastInput: number;
  /** The length chosen for Wind down as it starts, in ms (10 to 30 minutes). */
  windLength: number;
  wind: { start: number; end: number } | null;
  /** The demo in the menu: a night in a minute (src/demo.ts), and whether its sound has played. */
  demo: { start: number; sounded: boolean } | null;
}

export function freshState(now: number): State {
  return {
    mode: "home",
    menuItem: 0,
    editing: 0,
    editFromStart: false,
    card: null,
    hint: -1,
    hintAt: 0,
    hintUntil: 0,
    firstLaunch: false,
    peekUntil: 0,
    notYetUntil: 0,
    leaveUntil: 0,
    stopHintUntil: 0,
    lastInput: now,
    windLength: 0,
    wind: null,
    demo: null,
  };
}

/** A card, a hint, "Not yet" or the leave question covers the picture. */
export function covered(state: State, now: number): boolean {
  return state.card !== null || state.hint >= 0 || now < state.notYetUntil || now < state.leaveUntil;
}

/** Someone is using the bar: it may be lit for them. */
export function inUse(state: State, now: number): boolean {
  return state.mode === "menu" || state.mode === "editor" || state.mode === "windPick" || now < state.peekUntil || covered(state, now);
}

/** A first-launch hint card stays this long when nothing moves it on. */
export const HINT_MS = 2800;
/**
 * A wheel turn this soon after a hint card came up does not move it on: one turn sends several clicks, and the rest
 * of a turn that moved on one card must not skip the next.
 */
export const HINT_TURN_GUARD_MS = 600;

/** Shows the first-launch hint cards from the first. */
export function startHints(state: State, now: number, firstLaunch: boolean): void {
  state.hint = 0;
  state.hintAt = now;
  state.hintUntil = now + HINT_MS;
  state.firstLaunch = firstLaunch;
}

/** Moves on to the next hint card. False when the last one was showing: the tips are over. */
export function nextHint(state: State, now: number, count: number): boolean {
  if (state.hint + 1 >= count) return false;
  state.hint += 1;
  state.hintAt = now;
  state.hintUntil = now + HINT_MS;
  return true;
}

/** How long a card (a confirmation, "Lights out") stays. */
export const CARD_MS = 2600;
/** How long "OK: stop" shows when Wind down begins, and after a wheel turn in it or in the demo. */
export const STOP_HINT_MS = 4000;

export function showCard(state: State, top: string, bottom: string, now: number): void {
  state.card = { top, bottom, until: now + CARD_MS };
}

export function openMenu(state: State): void {
  state.mode = "menu";
  state.menuItem = 0;
}

export function openEditor(state: State, minutes: number, fromStart: boolean): void {
  state.mode = "editor";
  state.editing = minutes;
  state.editFromStart = fromStart;
}

/** Wind down is 10 to 30 minutes long, chosen in steps of 5 as it starts. */
const WIND_STEP = 5 * 60_000;
const WIND_SHORTEST = 10 * 60_000;
const WIND_LONGEST = 30 * 60_000;

/** Opens the choice of Wind down's length, at the length set in the settings. */
export function openWindPick(state: State, length: number): void {
  state.mode = "windPick";
  state.windLength = Math.max(WIND_SHORTEST, Math.min(WIND_LONGEST, length));
}

/** Wind down's length moved by wheel clicks, 5 minutes a click; past either end it comes round to the other. */
export function moveWind(length: number, clicks: number): number {
  const count = (WIND_LONGEST - WIND_SHORTEST) / WIND_STEP + 1;
  const index = Math.round((length - WIND_SHORTEST) / WIND_STEP) + clicks;
  return WIND_SHORTEST + (((index % count) + count) % count) * WIND_STEP;
}

export function goHome(state: State): void {
  state.mode = "home";
  state.wind = null;
  state.demo = null;
}

/**
 * The alarm comes before anything else, so nothing can keep it from ringing or from being answered: a ring closes
 * the menu, the alarm setting, Wind down and the demo; the dawn and a child's wake time close Wind down and the
 * demo as they begin (`entering`), and leave alone whatever is opened after that. True when it closed something.
 */
export function yieldToAlarm(state: State, phase: Phase, entering: boolean): boolean {
  const ringing = phase.kind === "ring" || phase.kind === "snooze";
  const waking = entering && (phase.kind === "dawn" || phase.kind === "morning");
  const closes = (ringing && state.mode !== "home") || (waking && (state.mode === "wind" || state.mode === "demo"));
  if (closes) goHome(state);
  if (ringing && state.hint >= 0) state.hint = -1;
  return closes;
}
