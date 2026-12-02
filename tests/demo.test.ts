// The demo: a night in a minute.
import { test } from "node:test";
import { MINUTE } from "../src/clock.ts";
import { DEFAULTS } from "../src/config.ts";
import { demoLength, demoStage, demoTimes } from "../src/demo.ts";
import { backViewOf, brightnessOf, frontOf, pictureOf, type View } from "../src/frames.ts";
import { type State } from "../src/state.ts";
import { check, lineText, day, night, view } from "./fixtures.ts";

const { sunAt: DEMO_SUN_AT, dayAt: DEMO_DAY_AT } = demoTimes(false);

test("the demo: a night in a minute", () => {
  const demoAt = (ms: number, config = DEFAULTS): View => ({ ...view(day, (st) => { st.mode = "demo"; st.demo = { start: 0, sounded: false }; }, config), now: ms });
  const childConfig = { ...DEFAULTS, child: true };
  const stages = (child: boolean): string => {
    const seen: string[] = [];
    for (let ms = 0; ms <= demoLength(child); ms += 250) {
      const { stage } = demoStage(child, ms);
      if (seen[seen.length - 1] !== stage) seen.push(stage);
    }
    return seen.join(" ");
  };
  check("demo: a grown-up's night, in order", stages(false) === "night dawn ring snooze morning end", stages(false));
  check("demo: a child's night, in order", stages(true) === "night dawn morning end", stages(true));
  check("demo: under a minute", demoLength(false) >= 40_000 && demoLength(false) <= 60_000, String(demoLength(false)));
  check("demo: the alarm rings when the dawn's light is full", demoStage(false, DEMO_SUN_AT).stage === "ring" && demoStage(false, DEMO_SUN_AT - 1).stage === "dawn");
  // No wait after choosing it: the first frame is the night clock, over the dawn already playing.
  const first = frontOf(demoAt(0));
  check("demo: its first frame, at once, is the night clock", first.some((e) => e.id === "c_d0") && !first.some((e) => e.id.startsWith("k_")));
  check("demo: the dawn plays under it from the first moment", JSON.stringify(pictureOf(demoAt(0))) === JSON.stringify({ kind: "preview", start: 0 }));
  const nightFrame = frontOf(demoAt(4000));
  check("demo: the night clock with its bell", nightFrame.some((e) => e.id === "c_d0") && nightFrame.some((e) => e.id === "c_bell"));
  check("demo: the night clock reads the minute before the dawn", nightFrame.filter((e) => e.id === "c_half").length === 1);
  const dawnStart = lineText(frontOf(demoAt(5010)), "s_low");
  const dawnEnd = lineText(frontOf(demoAt(DEMO_SUN_AT - 10)), "s_low");
  check("demo: the dawn's time runs on with the light to the alarm", dawnStart === "6:07 AM" && dawnEnd === "6:30 AM", `${dawnStart} .. ${dawnEnd}`);
  check("demo: ringing shows the alarm time and Start/Pause snoozing", lineText(frontOf(demoAt(DEMO_SUN_AT + 100)), "s_top") === "6:30 AM" && lineText(frontOf(demoAt(DEMO_SUN_AT + 100)), "s_low") === "Start: snooze");
  check("demo: then OK stopping", lineText(frontOf(demoAt(DEMO_SUN_AT + 3100)), "s_low") === "OK: stop");
  const snoozeAt = demoStage(false, DEMO_SUN_AT + 9500).at;
  const snoozeFrame = frontOf(demoAt(snoozeAt + 100));
  check("demo: a snooze counting down", lineText(snoozeFrame, "s_top") === "Snooze" && snoozeFrame.some((e) => e.id === "s_count"));
  const morningAt = demoStage(false, snoozeAt + 7500).at;
  check("demo: Good morning", lineText(frontOf(demoAt(morningAt + 100)), "s_top") === "Good morning");
  check("demo, child: OK to get up", frontOf(demoAt(demoTimes(true).sunAt + 100, childConfig)).some((e) => e.id.startsWith("o_")));
  check("demo, child: no time over the dawn", frontOf(demoAt(10_000, childConfig)).length === 0);
  check("demo: a turn shows OK: stop over the dawn", lineText(frontOf({ ...demoAt(10_000), state: { ...demoAt(0).state, stopHintUntil: 14_000 } }), "s_low") === "OK: stop");
  check("demo: and over the night clock", lineText(frontOf({ ...demoAt(1000), state: { ...demoAt(0).state, stopHintUntil: 5000 } }), "s_low") === "OK: stop");
  const picture = (ms: number, config = DEFAULTS): string => JSON.stringify(pictureOf(demoAt(ms, config)));
  check("demo, child: the moon at once, at night", picture(0, childConfig) === JSON.stringify({ kind: "moon" }) && picture(4999, childConfig) === JSON.stringify({ kind: "moon" }));
  check("demo, child: then the dawn sped up, from its start", picture(5001, childConfig) === JSON.stringify({ kind: "preview", start: 5000 }));
  check("demo: the dawn keeps playing as the night clock gives way", picture(5001) === JSON.stringify({ kind: "preview", start: 0 }));
  check("demo: the full light, moving, once the dawn has played", picture(DEMO_DAY_AT) === JSON.stringify({ kind: "day" }));
  check("demo: never brighter than a look at night", brightnessOf({ ...demoAt(DEMO_SUN_AT + 100), phase: night }, 100) === 15);
  const backRows = backViewOf(demoAt(DEMO_SUN_AT + 100)).filter((e) => e.id.startsWith("b_c")).map((e) => (e as { text?: string }).text).join(" | ");
  check("demo: the back display says any press ends it", backRows === "START: END DEMO | OK: END DEMO | BACK: END DEMO", backRows);
  const detail = (v: View): string | undefined => (backViewOf(v).find((e) => e.id === "b_detail") as { text?: string } | undefined)?.text;
  check("demo: the back display's line says it is the demo", detail(demoAt(DEMO_SUN_AT + 100)) === "Demo: a night in a minute");
  const off = (change: (st: State) => void): string | undefined => detail({ ...view(day, change), alarm: { on: false, minutes: 390 } });
  check("alarm off: \"Press Start\" only on the clock, where Start/Pause switches it on", off(() => undefined) === "Press Start to switch it on" && off((st) => (st.mode = "menu")) === "Switch it on in the menu" && off((st) => { st.mode = "windPick"; st.windLength = 20 * MINUTE; }) === "Switch it on in the menu");
});
