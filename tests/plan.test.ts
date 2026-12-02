// Where the night stands: a grown-up's and a child's night, answers to a ring, the alarm taking over screens.
import { test } from "node:test";
import { HOUR, MINUTE, durationText } from "../src/clock.ts";
import { LAST_CALL, NO_ANSWER, PHRASE_EVERY, answerPastRing, nextPhraseAt, phaseAt, ringEnded, ringOver, snoozed, stoppedAt, wakeLevel, type Answer } from "../src/plan.ts";
import { CLIP_MS } from "../src/clips.ts";
import { freshState, yieldToAlarm } from "../src/state.ts";
import { check, at, MORNING_MS, alarm, child, modeOf, ring } from "./fixtures.ts";

const mid = phaseAt(at(2026, 11, 26, 6, 15), alarm, NO_ANSWER);
const wake = at(2026, 11, 26, 7, 0);

test("a grown-up's night", () => {
  check("evening: the clock", phaseAt(at(2026, 11, 25, 22, 0), alarm, NO_ANSWER).kind === "clock");
  const dawnStart = phaseAt(at(2026, 11, 26, 6, 0), alarm, NO_ANSWER);
  check("6:00: the dawn begins", dawnStart.kind === "dawn" && dawnStart.progress === 0);
  check("6:15: half way", mid.kind === "dawn" && Math.abs(mid.progress - 0.5) < 1e-9);
  const ringing = phaseAt(ring, alarm, NO_ANSWER);
  check("6:30: it rings", ringing.kind === "ring" && ringing.since === ring);
  const snoozedOnce = { ...NO_ANSWER, snoozeRing: ring, snoozeUntil: ring + 9 * MINUTE };
  check("snoozed", phaseAt(ring + 5 * MINUTE, alarm, snoozedOnce).kind === "snooze");
  const again = phaseAt(ring + 9 * MINUTE, alarm, snoozedOnce);
  check("rings again after the snooze", again.kind === "ring" && again.since === ring + 9 * MINUTE);
  check("stops by itself after 30 minutes", ringOver(phaseAt(ring + 39 * MINUTE, alarm, snoozedOnce), ring + 39 * MINUTE));
  const stoppedAnswer = { ...NO_ANSWER, ring, at: ring + 2 * MINUTE };
  check("stopped: good morning", phaseAt(ring + 5 * MINUTE, alarm, stoppedAnswer).kind === "morning");
  check("then the clock", phaseAt(ring + 13 * MINUTE, alarm, stoppedAnswer).kind === "clock");
  check("next evening: the clock", phaseAt(at(2026, 11, 26, 21, 0), alarm, stoppedAnswer).kind === "clock");
  check("alarm off: the clock", phaseAt(ring, { ...alarm, on: false }, NO_ANSWER).kind === "clock");
});

test("a child's night", () => {
  check("child, 17:00: the clock", phaseAt(at(2026, 11, 25, 17, 0), child, NO_ANSWER).kind === "clock");
  check("child, 19:00: the moon", phaseAt(at(2026, 11, 25, 19, 0), child, NO_ANSWER).kind === "sleep");
  check("child, 6:40: the dawn", phaseAt(at(2026, 11, 26, 6, 40), child, NO_ANSWER).kind === "dawn");
  check("child, 7:00: OK to get up", phaseAt(wake, child, NO_ANSWER).kind === "morning");
  check("child, 8:01: the clock", phaseAt(wake + 61 * MINUTE, child, NO_ANSWER).kind === "clock");
});

test("answering", () => {
  check("wake level steps up every 45 s, to 4", wakeLevel(0, 0) === 1 && wakeLevel(0, 46000) === 2 && wakeLevel(0, 10 * MINUTE) === 4);
  {
    // Snoozed again and again: it still stops by itself two hours after its time.
    let a: Answer = NO_ANSWER;
    for (let k = 1; k <= 5; k += 1) a = snoozed(a, ring, ring + k * 25 * MINUTE);
    const late = ring + LAST_CALL + MINUTE;
    check("endless snoozing stops by itself", ringOver(phaseAt(late, alarm, a), late));
  }
  {
    // A child's wake time set after it has come: no "OK to get up" at once.
    const now = wake + 20 * MINUTE;
    const past = answerPastRing(now, child);
    check("child alarm set late: the clock, not OK", past !== null && phaseAt(now, child, past).kind === "clock");
    const grownUp = answerPastRing(ring + 5 * MINUTE, alarm);
    check("alarm set late: no ring at once", grownUp !== null && phaseAt(ring + 5 * MINUTE, alarm, grownUp).kind === "clock");
  }
  {
    // Opened long after an unanswered ring: it stopped by itself at 7:00, no "Good morning" now at 8:37.
    const late = ring + 2 * HOUR + 7 * MINUTE;
    const ringing = phaseAt(late, alarm, NO_ANSWER);
    const ended = ringing.kind === "ring" ? stoppedAt(ringing.ring, ringEnded(ringing), true) : NO_ANSWER;
    check("an old unanswered ring: the clock, not good morning", ringOver(ringing, late) && phaseAt(late, alarm, ended).kind === "clock");
    const soon = ring + 31 * MINUTE;
    const justOver = phaseAt(soon, alarm, NO_ANSWER);
    const endedSoon = justOver.kind === "ring" ? stoppedAt(justOver.ring, ringEnded(justOver), true) : NO_ANSWER;
    check("a ring that just stopped by itself: good morning, rang at", phaseAt(soon, alarm, endedSoon).kind === "morning");
  }
  check("durations", durationText(25 * MINUTE) === "25 min" && durationText(8.5 * HOUR) === "8 h 30 min" && durationText(50 * HOUR) === "2 days");
});

test("the alarm takes over open screens", () => {
  const s = freshState(0);
  s.mode = "menu";
  check("a ring closes the menu", yieldToAlarm(s, { kind: "ring", ring, since: ring }, false) && modeOf(s) === "home");
  s.mode = "wind";
  s.wind = { start: 0, end: 1 };
  check("the dawn ends Wind down as it begins", yieldToAlarm(s, mid, true) && modeOf(s) === "home" && s.wind === null);
  s.mode = "demo";
  s.demo = { start: 0, sounded: false };
  check("a demo opened in the morning stays", !yieldToAlarm(s, { kind: "morning", ring, until: ring + MORNING_MS, missed: false }, false) && modeOf(s) === "demo");
  s.mode = "windPick";
  check("a ring closes the choice of Wind down's length", yieldToAlarm(s, { kind: "ring", ring, since: ring }, false) && modeOf(s) === "home");
});

test("the wake phrase repeats every 5 seconds, each one over before the next", () => {
  // Ticks come once a second, a few ms either side of the whole second: count when phrases start over two minutes.
  const starts: number[] = [];
  let next = 0;
  for (let s = 0; s < 120; s += 1) {
    const now = s * 1000 + ((s * 7) % 11) - 5;
    if (now < next) continue;
    starts.push(now);
    next = nextPhraseAt(now);
  }
  const gaps = starts.slice(1).map((t, i) => Math.round((t - starts[i]) / 1000));
  check("a phrase every 5 ticks, never 6", starts.length === 24 && gaps.every((g) => g === 5));
  const longest = Math.max(...(["chimes1", "chimes2", "chimes3", "chimes4", "birds1", "birds2", "birds3", "birds4"] as const).map((c) => CLIP_MS[c]));
  check("the longest phrase ends a second before the next starts", longest + 1000 <= PHRASE_EVERY);
});
