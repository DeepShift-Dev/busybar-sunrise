// What the app knows at any moment, shared by the tick, the controls and the displays: the settings, the alarm, what
// was done about the last ring, what is open on the displays, and two facts about the bar. Plain data and pure
// helpers, no BUSY Bar imports.
import { DEFAULTS, type Config } from "./config.ts";
import type { View } from "./frames.ts";
import { NO_ANSWER, phaseAt, type Alarm, type Answer, type Phase } from "./plan.ts";
import { freshState, type State } from "./state.ts";
import type { SavedAlarm } from "./store.ts";

export interface Model {
  config: Config;
  alarm: SavedAlarm;
  answer: Answer;
  state: State;
  /** How far the bar's clock is ahead of the app's, in ms: countdowns are counted on the bar's. */
  skew: number;
  /** The bar's volume is 0: the alarm will be light only. */
  volumeZero: boolean;
}

export function createModel(alarm: SavedAlarm, answer: Answer = NO_ANSWER, now = Date.now()): Model {
  return { config: DEFAULTS, alarm, answer, state: freshState(now), skew: 0, volumeZero: false };
}

/** The alarm as the rules in src/plan.ts see it: the saved time and switch with the settings that shape it. */
export function alarmRule(m: Model): Alarm {
  return { on: m.alarm.on, minutes: m.alarm.minutes, days: m.config.days, dawn: m.config.dawn, child: m.config.child };
}

export function phaseOf(m: Model, now: number): Phase {
  return phaseAt(now, alarmRule(m), m.answer);
}

/** One moment of the app, as src/frames.ts draws it. */
export function viewOf(m: Model, now: number): View {
  return { state: m.state, config: m.config, alarm: m.alarm, phase: phaseOf(m, now), now, volumeZero: m.volumeZero, skew: m.skew };
}

/** A moment rounded to a whole second of the bar's clock, told on the app's clock: countdowns end on it. */
export function onTheSecond(m: Model, at: number): number {
  return Math.floor((at + m.skew) / 1000) * 1000 - m.skew;
}
