// The app's sounds (made by tools/make_sounds.py), and the bar's own blip for the wheel.
import { device } from "@shared/device";
import { CLIP_MS, type Clip } from "./clips.ts";

export type Cue = "set" | "off" | "night" | "okay";
export type WakeSound = "chimes" | "birds";

/** The bar's own short blip, and how long it lasts. */
const BLIP = "shared/sounds/volume_change.snd";
const BLIP_MS = 500;
/** A sound this close to its end is left to end: a stop that comes too late is refused. */
const NEARLY_OVER_MS = 80;

export interface Player {
  play(cue: Cue): void;
  /** A wake phrase, level 1 to 4. */
  wake(sound: WakeSound, level: number): void;
  blip(): void;
  stop(): void;
}

export function createPlayer(app: string, report: (err: unknown) => void): Player {
  /** When the sound playing now ends, in ms since 1970. */
  let until = 0;
  const start = (lasts: number, path: { path: string } | { stock_path: string }): void => {
    until = Date.now() + lasts;
    void device.AudioPlay({ application_name: app, ...path }).catch(report);
  };
  const clip = (name: Clip): void => start(CLIP_MS[name], { path: `sounds/${name}.snd` });
  return {
    play: clip,
    wake(sound: WakeSound, level: number): void {
      clip(`${sound}${Math.max(1, Math.min(4, level))}` as Clip);
    },
    blip(): void {
      start(BLIP_MS, { stock_path: BLIP });
    },
    stop(): void {
      // The bar refuses a stop when no sound plays: ask only while one does.
      if (Date.now() >= until - NEARLY_OVER_MS) return;
      until = 0;
      void device.AudioStop().catch(() => undefined);
    },
  };
}
