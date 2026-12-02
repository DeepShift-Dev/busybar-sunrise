// What the app remembers between launches. Written only when something is decided (the alarm set or switched,
// a ring snoozed or stopped, the hint seen, the bar's brightness borrowed or given back), never while time passes.
import { NO_ANSWER, type Answer } from "./plan.ts";

const ALARM = "alarm";
const ANSWER = "answer";
const HINT = "hint";
const OWN = "own";

export interface SavedAlarm {
  on: boolean;
  minutes: number;
}

/** The first launch: 7:00 AM, off until it is set. */
const FIRST: SavedAlarm = { on: false, minutes: 7 * 60 };

function read(key: string): unknown {
  try {
    const text = localStorage.getItem(key);
    return text === null ? null : (JSON.parse(text) as unknown);
  } catch {
    return null;
  }
}

/** Where a failed write is reported: the app's own report(), with the app's name, once it is set. */
let report = (err: unknown): void => console.error(err instanceof Error ? err.message : String(err));

export function reportStorageTo(to: (err: unknown) => void): void {
  report = to;
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    report(err);
  }
}

const num = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

export function loadAlarm(): SavedAlarm {
  const saved = read(ALARM) as { on?: unknown; m?: unknown } | null;
  if (saved === null || typeof saved !== "object") return FIRST;
  const minutes = Math.round(num(saved.m));
  return { on: saved.on === true, minutes: minutes >= 0 && minutes < 1440 ? minutes : FIRST.minutes };
}

export function saveAlarm(alarm: SavedAlarm): void {
  write(ALARM, { on: alarm.on, m: alarm.minutes });
}

export function loadAnswer(): Answer {
  const saved = read(ANSWER) as Record<string, unknown> | null;
  if (saved === null || typeof saved !== "object") return NO_ANSWER;
  return { ring: num(saved.r), at: num(saved.a), missed: saved.x === true, snoozeRing: num(saved.sr), snoozeUntil: num(saved.su) };
}

export function saveAnswer(answer: Answer): void {
  write(ANSWER, { r: answer.ring, a: answer.at, x: answer.missed, sr: answer.snoozeRing, su: answer.snoozeUntil });
}

export function hintSeen(): boolean {
  return read(HINT) === true;
}

export function markHintSeen(): void {
  write(HINT, true);
}

/**
 * The bar's own brightness, kept while the app has changed it: if the app ends without putting it back (a crash,
 * a long press of Back), the next launch still knows what it was. Null when nothing is kept.
 */
export function keptBrightness(): number | "auto" | null {
  const saved = read(OWN);
  if (saved === "auto") return "auto";
  return typeof saved === "number" && saved >= 0 && saved <= 100 ? saved : null;
}

export function keepBrightness(value: number | "auto" | null): void {
  if (value === null) {
    try {
      localStorage.removeItem(OWN);
    } catch {
      // Nothing kept, nothing lost.
    }
  } else write(OWN, value);
}
