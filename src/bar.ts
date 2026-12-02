// What the app reads from the bar while it runs: its settings (changed in the bar's web page reach the app this
// way) and whether its volume is 0. A failure is reported once, then again only after a read has worked.
import { device } from "@shared/device";
import { loadValues } from "@shared/settings";
import { toConfig, type Config } from "./config.ts";

export interface BarReader {
  /** The settings, or null when the bar did not answer (keep the ones in use). */
  settings(): Promise<Config | null>;
  /** Whether the volume is 0, or null when the bar did not answer. */
  volumeIsZero(): Promise<boolean | null>;
}

export function createBarReader(report: (err: unknown) => void): BarReader {
  const failing = { settings: false, volume: false };
  const failed = (what: keyof typeof failing, err: unknown): null => {
    if (!failing[what]) report(err);
    failing[what] = true;
    return null;
  };
  return {
    async settings(): Promise<Config | null> {
      const values = await loadValues();
      if (values === null) return failed("settings", new Error("the settings could not be read; keeping the ones in use"));
      failing.settings = false;
      return toConfig(values);
    },
    async volumeIsZero(): Promise<boolean | null> {
      try {
        const answer = await device.AudioVolumeGet();
        failing.volume = false;
        return answer.volume === 0;
      } catch (err) {
        return failed("volume", err);
      }
    },
  };
}
