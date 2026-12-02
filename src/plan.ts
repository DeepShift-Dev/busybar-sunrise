// Where the night stands, and the rules for answering a ring: pure functions of the time, the alarm and what was
// done about the last ring. The app asks every second and on every control, so a clock that jumps, an app opened
// mid-dawn or a restart during a snooze all land on the right screen. No BUSY Bar imports: the tests (tests/) run it.
import { HOUR, MINUTE, nextRing, ringAround, type Days } from "./clock.ts";

/** A ring stays the one that rules for this long after its time: snoozes and the morning fit in it. */
export const HOLD = 3 * HOUR;
/** The alarm stops by itself this long after it began ringing (or rang again after a snooze)... */
export const RING_LIMIT = 30 * MINUTE;
/** ...and, however often it is snoozed, this long after its time, well inside HOLD. */
export const LAST_CALL = 2 * HOUR;
/** "Good morning" shows this long after the alarm was stopped. */
export const MORNING = 10 * MINUTE;
/** A child's "OK to get up" shows this long after the wake time. */
export const CHILD_MORNING = HOUR;
/** Night hours: this long before the alarm's time of day. The clock is dim in them, and a child sees the moon. */
export const NIGHT_HOURS = 12 * HOUR;
/** The wake phrase steps up a level this often while it rings, up to the loudest. */
export const LOUDER_EVERY = 45 * 1000;
export const LOUDEST = 4;
/** While it rings, a wake phrase starts this often; the longest phrase (3.9 s) is over well before the next. */
export const PHRASE_EVERY = 5 * 1000;
/** The app asks once a second: the next phrase is due half a tick early, so a tick a few ms late never adds a second. */
const HALF_TICK = 500;

export interface Alarm {
  on: boolean;
  /** Minutes past midnight. */
  minutes: number;
  days: Days;
  /** How long the dawn takes, in ms. */
  dawn: number;
  child: boolean;
}

/** What was done about a ring, kept in storage. */
export interface Answer {
  /** The ring (its time, ms since 1970) that was stopped or does not count; 0 when none. */
  ring: number;
  /** When it was stopped. */
  at: number;
  /** True when nobody stopped it: it stopped by itself. */
  missed: boolean;
  /** The ring a snooze is about, and when the snooze ends; 0 when none. */
  snoozeRing: number;
  snoozeUntil: number;
}

export const NO_ANSWER: Answer = { ring: 0, at: 0, missed: false, snoozeRing: 0, snoozeUntil: 0 };

export type Phase =
  /** The plain clock. `night`: in the night hours, so dim. */
  | { kind: "clock"; night: boolean }
  /** A child's night: the moon, until the dawn. `ring` is the wake time. */
  | { kind: "sleep"; ring: number }
  /** The dawn: from `start` to the ring, `progress` from 0 to 1. */
  | { kind: "dawn"; ring: number; start: number; progress: number }
  /** Ringing since `since` (the ring's time, or the end of a snooze). */
  | { kind: "ring"; ring: number; since: number }
  | { kind: "snooze"; ring: number; until: number }
  /** After the ring: "Good morning" (or a child's "OK to get up") until `until`. */
  | { kind: "morning"; ring: number; until: number; missed: boolean };

/** Whether `now` is in the night hours before the alarm's time of day, whatever the days and the switch say. */
export function inNightHours(now: number, minutes: number): boolean {
  return nextRing(now, minutes, "all") - now <= NIGHT_HOURS;
}

export function phaseAt(now: number, alarm: Alarm, answer: Answer): Phase {
  const clock: Phase = { kind: "clock", night: inNightHours(now, alarm.minutes) };
  if (!alarm.on) return clock;
  const ring = ringAround(now, alarm.minutes, alarm.days, HOLD);
  const start = ring - alarm.dawn;
  if (now < start) return alarm.child && now >= ring - NIGHT_HOURS ? { kind: "sleep", ring } : clock;
  if (now < ring) return { kind: "dawn", ring, start, progress: (now - start) / alarm.dawn };
  if (answer.ring === ring) {
    if (alarm.child) return clock;
    return now < answer.at + MORNING ? { kind: "morning", ring, until: answer.at + MORNING, missed: answer.missed } : clock;
  }
  if (alarm.child) {
    return now < ring + CHILD_MORNING ? { kind: "morning", ring, until: ring + CHILD_MORNING, missed: false } : clock;
  }
  if (answer.snoozeRing === ring && now < answer.snoozeUntil) return { kind: "snooze", ring, until: answer.snoozeUntil };
  const since = answer.snoozeRing === ring ? answer.snoozeUntil : ring;
  return { kind: "ring", ring, since };
}

/** True when a ring has gone on so long that it stops by itself. */
export function ringOver(phase: Phase, now: number): boolean {
  return phase.kind === "ring" && (now >= phase.since + RING_LIMIT || now >= phase.ring + LAST_CALL);
}

/**
 * When a ring that nobody answered stopped by itself: 30 minutes after it began, or at the last call. The app may
 * notice later (it was closed); the morning is counted from this moment, not from when it noticed.
 */
export function ringEnded(phase: { ring: number; since: number }): number {
  return Math.min(phase.since + RING_LIMIT, phase.ring + LAST_CALL);
}

/** How loud the wake phrase is, 1 to LOUDEST, this long into a ring. */
export function wakeLevel(since: number, now: number): number {
  return Math.min(LOUDEST, 1 + Math.floor((now - since) / LOUDER_EVERY));
}

/** When the next wake phrase is due, after one that starts now. */
export function nextPhraseAt(now: number): number {
  return now + PHRASE_EVERY - HALF_TICK;
}

/**
 * When the alarm is set or switched on, a ring whose time has already come must not ring at once (or show a child
 * "OK to get up"): it counts as answered, with no morning to show. Null when there is no such ring.
 */
export function answerPastRing(now: number, alarm: Alarm): Answer | null {
  const ring = ringAround(now, alarm.minutes, alarm.days, HOLD);
  return ring <= now ? { ...NO_ANSWER, ring, at: now - MORNING } : null;
}

/** A snooze until `until`, but never past the last call: a ring cannot be put off for ever. */
export function snoozed(answer: Answer, ring: number, until: number): Answer {
  return { ...answer, snoozeRing: ring, snoozeUntil: Math.min(until, ring + LAST_CALL) };
}

export function stoppedAt(ring: number, at: number, missed: boolean): Answer {
  return { ring, at, missed, snoozeRing: 0, snoozeUntil: 0 };
}

/** The morning put away early: the ring stays answered, the clock comes back. */
export function morningDismissed(answer: Answer, now: number): Answer {
  return { ...answer, at: now - MORNING };
}
