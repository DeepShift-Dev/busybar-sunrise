// Times of day: the alarm's next ring, and the time in words. No BUSY Bar imports, so the tests run it.

export const MINUTE = 60000;
export const HOUR = 60 * MINUTE;
export const DAY_MINUTES = 24 * 60;

/** Which days the alarm rings: every day, Monday to Friday, or Saturday and Sunday. */
export type Days = "all" | "week" | "end";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Whether the alarm rings on a day of the week (0 is Sunday). */
export function ringsOn(days: Days, weekday: number): boolean {
  if (days === "week") return weekday >= 1 && weekday <= 5;
  if (days === "end") return weekday === 0 || weekday === 6;
  return true;
}

/** The minutes since midnight of a moment, in local time. */
export function minutesOf(ms: number): number {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
}

/** The moment at `minutes` past midnight, local time, on the day `dayOffset` days from the day of `ms`. */
function atMinutes(ms: number, dayOffset: number, minutes: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + dayOffset, Math.floor(minutes / 60), minutes % 60, 0, 0).getTime();
}

/**
 * The first ring of the alarm that is not over by `now`: the earliest one on an allowed day with `now < ring + hold`.
 * Yesterday's ring counts while its hold lasts, so a ring at 23:50 still rules at 00:10.
 */
export function ringAround(now: number, minutes: number, days: Days, hold: number): number {
  for (let offset = -1; offset <= 8; offset += 1) {
    const at = atMinutes(now, offset, minutes);
    if (now < at + hold && ringsOn(days, new Date(at).getDay())) return at;
  }
  return atMinutes(now, 1, minutes);
}

/** The next ring at or after `now`. */
export function nextRing(now: number, minutes: number, days: Days): number {
  return ringAround(now, minutes, days, 1);
}

const two = (n: number): string => (n < 10 ? `0${n}` : String(n));

/** A time of day as digits and, on a 12-hour clock, AM or PM: { digits: "6:30", half: "AM" }. */
export function timeParts(minutes: number, hour24: boolean): { digits: string; half: string } {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  if (hour24) return { digits: `${two(h)}:${two(m)}`, half: "" };
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return { digits: `${h12}:${two(m)}`, half: h < 12 ? "AM" : "PM" };
}

/** "6:30 AM", or "06:30" on a 24-hour clock. */
export function timeText(minutes: number, hour24: boolean): string {
  const { digits, half } = timeParts(minutes, hour24);
  return half === "" ? digits : `${digits} ${half}`;
}

/** The day of a ring in three letters: "Mon". */
export function weekdayOf(ms: number): string {
  return WEEKDAYS[new Date(ms).getDay()];
}

/** Minutes moved by `clicks` steps of `step` minutes, round the clock. Off a step, the first click lands on one. */
export function moveMinutes(minutes: number, clicks: number, step: number): number {
  let moved = minutes;
  let left = clicks;
  if (moved % step !== 0 && left !== 0) {
    moved = left > 0 ? Math.ceil(moved / step) * step : Math.floor(moved / step) * step;
    left -= Math.sign(left);
  }
  moved += left * step;
  return ((moved % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
}

/** How long until a moment, for the back display: "25 min", "8 h 30 min", "2 days". */
export function durationText(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / MINUTE));
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  const days = Math.round(minutes / (24 * 60));
  return days === 1 ? "1 day" : `${days} days`;
}
