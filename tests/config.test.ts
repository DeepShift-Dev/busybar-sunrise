// The settings.
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { MINUTE } from "../src/clock.ts";
import { DEFAULTS, toConfig } from "../src/config.ts";
import { check } from "./fixtures.ts";

test("settings", () => {
  check("settings: nothing read, the defaults", JSON.stringify(toConfig(null)) === JSON.stringify(DEFAULTS));
  const parsed = toConfig({ dawn: "45", days: "week", snooze: 0, sound: "birds", who: "child", night: "bright", bright: false, wind: "10", step: "15", hour24: true });
  check("settings: parsed", parsed.dawn === 45 * MINUTE && parsed.days === "week" && parsed.sound === "birds" && parsed.child && !parsed.bright && parsed.wind === 10 * MINUTE && parsed.step === 15 && parsed.hour24);
  check("settings: bad values fall back", parsed.snooze === DEFAULTS.snooze && parsed.night === DEFAULTS.night);
  check("settings: Show tips Once unless Always", !toConfig({ show_tips: "once" }).tipsAlways && toConfig({ show_tips: "always" }).tipsAlways && !DEFAULTS.tipsAlways);
});

test("Adult is the default", () => {
  const settings = JSON.parse(readFileSync(new URL("../src/appmeta/settings.json", import.meta.url), "utf8"));
  const who = settings.fields.who;
  check("Who sleeps: Adult in the settings file", who.default === "adult" && who.options[0].value === "adult");
  check("Who sleeps: Adult when nothing is read or the value is missing", !DEFAULTS.child && !toConfig(null).child && !toConfig({}).child);
  check("Who sleeps: Adult for any value but Child", !toConfig({ who: "adult" }).child && !toConfig({ who: "kid" }).child && toConfig({ who: "child" }).child);
});
