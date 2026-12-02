// The demo in the menu: a whole night in about a minute, so anyone can see how Sunrise works. The night clock (a
// child's moon), the dawn sped up to 22 seconds with the time running through it, then the alarm ringing with one
// phrase of its sound, a snooze and "Good morning" (a child's green "OK to get up!"). Any press ends it. Like the rest of the app, where it stands is worked out from the time
// since it began, so a late tick or a slow request can never put it out of step.
//
// No BUSY Bar imports, so the tests (tests/) can run it.
import { PAD, PREVIEW, PREVIEW_SUN } from "./art.ts";
import { FRAME_MS } from "./scene.ts";

export type DemoStage = "night" | "dawn" | "ring" | "snooze" | "morning" | "end";

/**
 * The night: a grown-up's red clock, drawn at once over the dawn's first, still-dark seconds, so the demo shows its
 * first picture the moment it is chosen and the light is already on its way (an opening card and a separate night
 * before the dawn made a long wait in which nothing seemed to happen). A child's night is the moon, before the dawn.
 */
const NIGHT_MS = 5000;
const RING_MS = 9000;
const SNOOZE_MS = 7000;
const MORNING_MS = 6000;
const OK_MS = 8000;

export interface DemoTimes {
  /** The dawn (the preview animation) starts here, in ms from the demo's start. */
  dawnAt: number;
  /** The light is full and warm white: the alarm rings (a child's "OK to get up!"). */
  sunAt: number;
  /** The dawn's animation has played to its end; the full light goes on moving after it. */
  dayAt: number;
}

export function demoTimes(child: boolean): DemoTimes {
  const dawnAt = child ? NIGHT_MS : 0;
  return { dawnAt, sunAt: dawnAt + PREVIEW_SUN * FRAME_MS, dayAt: dawnAt + (PREVIEW + PAD) * FRAME_MS };
}

/** Each stage and when it begins, in ms from the demo's start; "end" is its length. */
function stagesOf(child: boolean): (readonly [DemoStage, number])[] {
  const { sunAt } = demoTimes(child);
  if (child) return [["night", 0], ["dawn", NIGHT_MS], ["morning", sunAt], ["end", sunAt + OK_MS]];
  return [
    ["night", 0],
    ["dawn", NIGHT_MS],
    ["ring", sunAt],
    ["snooze", sunAt + RING_MS],
    ["morning", sunAt + RING_MS + SNOOZE_MS],
    ["end", sunAt + RING_MS + SNOOZE_MS + MORNING_MS],
  ];
}

/** The stage `since` ms into the demo, and when that stage began. */
export function demoStage(child: boolean, since: number): { stage: DemoStage; at: number } {
  const stages = stagesOf(child);
  let found = stages[0];
  for (const entry of stages) if (since >= entry[1]) found = entry;
  return { stage: found[0], at: found[1] };
}

/** How long the demo lasts. */
export function demoLength(child: boolean): number {
  const stages = stagesOf(child);
  return stages[stages.length - 1][1];
}
