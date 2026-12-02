// The settings (src/appmeta/settings.json) in a shape the app can use, whatever the bar answers. Pure: src/main.ts
// reads the values, tests/config.test.ts checks the parsing.
import { MINUTE, type Days } from "./clock.ts";

/** The values as the bar sends them: field id to value. */
export type SettingsValues = Record<string, unknown>;

export type Night = "off" | "lowest" | "low" | "medium";
export type WakeChoice = "chimes" | "birds" | "off";

export interface Config {
  /** The dawn's length, in ms. */
  dawn: number;
  days: Days;
  /** The snooze, in ms. */
  snooze: number;
  sound: WakeChoice;
  child: boolean;
  night: Night;
  /** The app may set the display's brightness. */
  bright: boolean;
  /** Wind down's length, in ms. */
  wind: number;
  /** Minutes per wheel click when setting the alarm. */
  step: number;
  hour24: boolean;
  /** The first-launch tips show at every launch, not only the first. */
  tipsAlways: boolean;
}

export const DEFAULTS: Config = {
  dawn: 30 * MINUTE,
  days: "all",
  snooze: 9 * MINUTE,
  sound: "chimes",
  child: false,
  night: "low",
  bright: true,
  wind: 20 * MINUTE,
  step: 5,
  hour24: false,
  tipsAlways: false,
};

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function minutes(value: unknown, allowed: readonly number[], fallback: number): number {
  const n = Number(value);
  return allowed.includes(n) ? n * MINUTE : fallback;
}

export function toConfig(values: SettingsValues | null): Config {
  if (values === null) return DEFAULTS;
  const snooze = Math.round(Number(values.snooze));
  const step = Number(values.step);
  return {
    dawn: minutes(values.dawn, [10, 20, 30, 45], DEFAULTS.dawn),
    days: pick(values.days, ["all", "week", "end"], DEFAULTS.days),
    snooze: Number.isFinite(snooze) && snooze >= 1 && snooze <= 30 ? snooze * MINUTE : DEFAULTS.snooze,
    sound: pick(values.sound, ["chimes", "birds", "off"], DEFAULTS.sound),
    child: values.who === "child",
    night: pick(values.night, ["off", "lowest", "low", "medium"], DEFAULTS.night),
    bright: values.bright !== false,
    wind: minutes(values.wind, [10, 20, 30], DEFAULTS.wind),
    step: [1, 5, 10, 15].includes(step) ? step : DEFAULTS.step,
    hour24: values.hour24 === true,
    tipsAlways: values.show_tips === "always",
  };
}

export function sameConfig(a: Config, b: Config): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
