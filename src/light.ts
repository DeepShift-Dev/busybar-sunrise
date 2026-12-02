// The display's brightness. The firmware lets an app set it (one value for both displays and the status lights,
// 0 to 100 or "auto"; 0 is the dimmest, not off) and saves every change to flash. So the app changes it only when
// the level it wants changes, keeps the bar's own value in storage before its first change, and puts it back when
// it ends: on the next launch if it ended without doing so.
import { device } from "@shared/device";
import { keepBrightness, keptBrightness } from "./store.ts";

export type Level = number | "own";

export interface Light {
  /** Reads the bar's own brightness; until then nothing is changed. */
  begin(): Promise<void>;
  /** The level the app wants now: a number from 0 to 100, or the bar's own. */
  want(level: Level): void;
  /** Gives the bar its own brightness back. */
  restore(): Promise<void>;
  /** The bar's own brightness as a number (auto counts as 60), for ramps that start or end there. */
  ownLevel(): number;
}

const AUTO_AS = 60;

export function createLight(allowed: () => boolean, report: (err: unknown) => void): Light {
  let own: number | "auto" | null = null;
  /** The value last sent, or null while the bar has its own. */
  let sent: number | "auto" | null = null;
  let wanted: Level = "own";
  /** The run of brightness requests on its way, if any: one at a time. */
  let inFlight: Promise<void> | null = null;
  let closed = false;
  /** The bar's own value is in storage. */
  let kept = false;

  const parse = (value: unknown): number | "auto" | null => {
    if (value === "auto") return "auto";
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n) : null;
  };

  /** Sends the level wanted, and again while it changes; joins the run already on its way. */
  function pump(): Promise<void> {
    if (own === null) return Promise.resolve();
    inFlight ??= send().finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  async function send(): Promise<void> {
    const barOwn = own;
    if (barOwn === null) return;
    try {
      for (;;) {
        const target = closed || !allowed() || wanted === "own" ? null : wanted;
        if (target === sent) break;
        // The bar's own value is kept once, before the first change, and let go only when the app ends.
        if (target !== null && !kept) {
          keepBrightness(barOwn);
          kept = true;
        }
        await device.DisplayBrightnessSet({ value: target === null ? barOwn : target });
        sent = target;
      }
    } catch (err) {
      report(err);
    }
  }

  return {
    async begin(): Promise<void> {
      const saved = keptBrightness();
      try {
        const now = parse((await device.DisplayBrightnessGet()).value);
        // A value still kept means the last launch ended without giving it back (a force-quit): that value is the
        // bar's own, and what the bar shows now is the app's leftover.
        own = saved ?? now ?? "auto";
        if (saved !== null) {
          if (now !== saved) sent = now;
          kept = true;
        }
      } catch (err) {
        report(err);
        own = saved ?? "auto";
        kept = saved !== null;
      }
      await pump();
    },
    want(level: Level): void {
      wanted = typeof level === "number" ? Math.max(0, Math.min(100, Math.round(level))) : level;
      void pump();
    },
    async restore(): Promise<void> {
      closed = true;
      wanted = "own";
      // A change already on its way finishes first; then the bar's own value goes out.
      await inFlight;
      await pump();
      // Given back (now, or already while a card asked "Back: leave"): nothing needs keeping for the next launch.
      if (sent === null && kept) {
        keepBrightness(null);
        kept = false;
      }
    },
    ownLevel(): number {
      return own === null || own === "auto" ? AUTO_AS : own;
    },
  };
}
