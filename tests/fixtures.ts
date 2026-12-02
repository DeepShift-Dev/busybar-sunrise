// What the tests share: one expectation helper, dates, and the night and the views most tests start from.
import assert from "node:assert/strict";
import { MINUTE } from "../src/clock.ts";
import { DEFAULTS } from "../src/config.ts";
import { type View } from "../src/frames.ts";
import { advance } from "../src/buttons.ts";
import { type Alarm, type Phase } from "../src/plan.ts";
import { type Element } from "../src/screen.ts";
import { freshState, type State } from "../src/state.ts";

export const MORNING_MS = 10 * MINUTE;

/** One expectation: fails the test with its name, and what was found when that helps. */
export function check(what: string, ok: boolean, detail = ""): void {
  assert.ok(ok, detail === "" ? what : `${what}: ${detail}`);
}

/** What is open, read afresh after a control changed it (TypeScript would keep the mode it saw assigned last). */
export const modeOf = (s: State): State["mode"] => s.mode;

export const at = (y: number, mo: number, d: number, h: number, mi: number, s = 0): number => new Date(y, mo - 1, d, h, mi, s).getTime();

/**
 * A line of words as it reads on the display, put back together from its parts (a control's name in blue and the
 * words beside it are separate elements, `id`, `id_1`...): a gap of a space's width between parts is a space.
 */
export function lineText(frame: Element[], id: string): string | undefined {
  const parts = frame
    .filter((e) => e.id === id || e.id.startsWith(`${id}_`))
    .map((e) => e as { x: number; text: string })
    .sort((a, b) => a.x - b.x);
  if (parts.length === 0) return undefined;
  let line = parts[0].text;
  for (let i = 1; i < parts.length; i += 1) {
    const end = parts[i - 1].x + advance(parts[i - 1].text);
    line += (parts[i].x - end >= 2 ? " " : "") + parts[i].text;
  }
  return line;
}


export const alarm: Alarm = { on: true, minutes: 390, days: "all", dawn: 30 * MINUTE, child: false };
export const ring = at(2026, 11, 26, 6, 30);
export const child: Alarm = { ...alarm, child: true, minutes: 420 };
export function view(phase: Phase, change: (s: State) => void = () => undefined, config = DEFAULTS): View {
  const state = freshState(0);
  change(state);
  return { state, config, alarm: { on: true, minutes: 390 }, phase, now: 1000, volumeZero: false, skew: 0 };
}
export const night: Phase = { kind: "clock", night: true };
export const day: Phase = { kind: "clock", night: false };
