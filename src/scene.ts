// The picture behind everything: which section of which animation plays, and when the next one is named.
//
// The firmware plays every frame itself, 25 a second. The app only names sections (tools/make_art.py cuts the files):
// a stage of the dawn loops; a little before the dawn moves on, the app names the cross-fade to the next stage with
// `await_previous_end`, so it starts where the loop's pass ends; halfway through the cross-fade it names the next
// loop the same way. The firmware joins them on the frame, so the dawn never stops moving and never jumps. If the
// app were ever late, a loop would simply play once more.
//
// No BUSY Bar imports, so the tests (tests/) can run it.
import { DAWN_STAGES, DUSK_STAGES, FADE_IN, LOOP, PAD, PREVIEW, RISE, TRANS, UP } from "./art.ts";
import type { Element } from "./screen.ts";

export const FRAME_MS = 40;
const LOOP_MS = LOOP * FRAME_MS;
const TRANS_MS = TRANS * FRAME_MS;
const IN_MS = FADE_IN * FRAME_MS;
export const RISE_MS = RISE * FRAME_MS;
const UP_MS = (UP + PAD) * FRAME_MS;
export const PREVIEW_MS = (PREVIEW + PAD) * FRAME_MS;
/** A new section is asked for only this far into a loop's pass, so the request is never caught at its end. */
const SAFE_FROM = 0.15 * LOOP_MS;
const SAFE_TO = 0.7 * LOOP_MS;
/** A fresh dawn this close to its start fades in out of black. */
const FADE_IF_WITHIN_MS = 15000;

/** What the picture should be showing. */
export type Program =
  | { kind: "dawn"; start: number; ring: number }
  | { kind: "dusk"; start: number; end: number }
  | { kind: "moon" }
  | { kind: "preview"; start: number }
  /** The full warm light after the dawn, moving gently: the demo's alarm and morning. */
  | { kind: "day" };

type Step = "in" | "loop" | "trans" | "rise" | "up" | "day" | "still";

export interface Scene {
  /** The picture's element for this moment, naming the next section when it is due; null for no picture. */
  at(program: Program | null, now: number): Element | null;
  /** Starts the picture again from scratch with the next frame (the displays were cleared). */
  restart(): void;
}

const same = (a: Program | null, b: Program | null): boolean => JSON.stringify(a) === JSON.stringify(b);

export function createScene(): Scene {
  let program: Program | null = null;
  /** Goes up with every fresh start: a new element id makes the firmware start the animation anew. */
  let take = 0;
  let file = "";
  let section = "";
  let loop = false;
  let awaited = false;
  let step: Step = "still";
  let stage = 0;
  /** When the loop playing now began a pass; when the cross-fade or the sun's sections began. */
  let loopStart = 0;
  let stepStart = 0;

  const name = (next: string, loops: boolean, waits: boolean): void => {
    section = next;
    loop = loops;
    awaited = waits;
  };

  const fresh = (path: string, next: string, loops: boolean, now: number, nextStep: Step): void => {
    take += 1;
    file = path;
    name(next, loops, false);
    step = nextStep;
    loopStart = now;
    stepStart = now;
  };

  const element = (): Element => ({
    id: `scene${take % 2}`,
    type: "animation",
    path: `animations/${file}.anim`,
    section,
    loop,
    await_previous_end: awaited,
    x: 0,
    y: 0,
    align: "top_left",
    z_index: 0,
  });

  /** A staged program (dawn or dusk) from scratch, at the stage for `now`. */
  const begin = (p: Program, now: number): void => {
    if (p.kind === "moon") fresh("moon", "night", true, now, "still");
    else if (p.kind === "preview") fresh("dawn", "preview", false, now, "still");
    else if (p.kind === "day") fresh("dawn", "day", true, now, "day");
    else if (p.kind === "dawn" && now >= p.ring - RISE_MS) {
      // Too late for the sun's edge: it climbs from where it is.
      if (now >= p.ring + UP_MS) fresh("dawn", "day", true, now, "day");
      else fresh("dawn", "up", false, now, "up");
    } else {
      const staged = p.kind === "dawn" ? { path: "dawn", count: DAWN_STAGES, end: p.ring } : { path: "dusk", count: DUSK_STAGES, end: p.end };
      stage = stageAt(p.start, staged.end, staged.count, now);
      if (stage === 0 && now - p.start < FADE_IF_WITHIN_MS) fresh(staged.path, "in", false, now, "in");
      else fresh(staged.path, `s${stage}`, true, now, "loop");
    }
  };

  /** Moves a staged program on: names the next section when it is due. */
  const advance = (p: Program, now: number): void => {
    if (p.kind !== "dawn" && p.kind !== "dusk") return;
    const count = p.kind === "dawn" ? DAWN_STAGES : DUSK_STAGES;
    const end = p.kind === "dawn" ? p.ring : p.end;
    const stageMs = (end - p.start) / count;
    if (step === "in") {
      if (now >= stepStart + IN_MS / 2) {
        name("s0", true, true);
        loopStart = stepStart + IN_MS;
        step = "loop";
      }
      return;
    }
    if (step === "trans") {
      if (now >= stepStart + TRANS_MS / 2) {
        stage += 1;
        name(`s${stage}`, true, true);
        loopStart = stepStart + TRANS_MS;
        step = "loop";
      }
      return;
    }
    if (step === "rise") {
      if (now >= stepStart + RISE_MS / 2) {
        name("up", false, true);
        stepStart += (RISE + PAD) * FRAME_MS;
        step = "up";
      }
      return;
    }
    if (step === "up") {
      if (now >= stepStart + UP_MS / 2) {
        name("day", true, true);
        step = "day";
      }
      return;
    }
    if (step !== "loop") return;
    if (p.kind === "dawn" && now >= p.ring - RISE_MS) {
      // The last of the dawn starts at once, wherever the loop is: by then only the lake shimmers.
      name("rise", false, false);
      stepStart = now;
      step = "rise";
      return;
    }
    const wanted = stageAt(p.start, end, count, now);
    // A cross-fade ends a little before its stage begins, so the stage playing may be one ahead of the clock.
    if (wanted >= stage + 2 || wanted < stage - 1) {
      // Far behind, or the clock went back: start again at the right stage.
      begin(p, now);
      return;
    }
    if (stage >= count - 1) return;
    const nextAt = p.start + (stage + 1) * stageMs;
    const into = (((now - loopStart) % LOOP_MS) + LOOP_MS) % LOOP_MS;
    if (now >= nextAt - TRANS_MS - LOOP_MS && into >= SAFE_FROM && into <= SAFE_TO) {
      name(`t${stage}`, false, true);
      stepStart = now - into + LOOP_MS;
      step = "trans";
    }
  };

  return {
    at(next: Program | null, now: number): Element | null {
      if (next === null) {
        program = null;
        return null;
      }
      if (!same(next, program)) {
        program = next;
        begin(next, now);
      } else advance(next, now);
      return element();
    },
    restart(): void {
      program = null;
    },
  };
}

/** The stage of a dawn or dusk of `count` stages from `start` to `end` that rules at `now`. */
export function stageAt(start: number, end: number, count: number, now: number): number {
  const k = Math.floor(((now - start) / (end - start)) * count);
  return Math.max(0, Math.min(count - 1, k));
}
