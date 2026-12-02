// The dawn's animation timetable.
import { test } from "node:test";
import { DAWN_STAGES } from "../src/art.ts";
import { MINUTE } from "../src/clock.ts";
import { RISE_MS, createScene, stageAt } from "../src/scene.ts";
import { check, ring } from "./fixtures.ts";

test("the dawn's timetable: every section named in order, the sun's edge at the ring", () => {
  function runDawn(dawnMinutes: number): void {
    const scene = createScene();
    const start = ring - dawnMinutes * MINUTE;
    const program = { kind: "dawn" as const, start, ring };
    const named: string[] = [];
    const ids = new Set<string>();
    let riseAt = 0;
    let last = "";
    for (let now = start; now <= ring + 70000; now += 1000 + ((now / 1000) % 7) * 13) {
      const el = scene.at(program, now) as { id: string; section: string; await_previous_end: boolean };
      ids.add(el.id);
      const key = `${el.section}${el.await_previous_end ? "~" : ""}`;
      if (key !== last) {
        named.push(key);
        if (el.section === "rise") riseAt = now;
        last = key;
      }
    }
    const expected = ["in", "s0~"];
    for (let k = 0; k < DAWN_STAGES - 1; k += 1) expected.push(`t${k}~`, `s${k + 1}~`);
    expected.push("rise", "up~", "day~");
    check(`dawn of ${dawnMinutes} min: sections in order`, JSON.stringify(named) === JSON.stringify(expected), JSON.stringify(named.slice(0, 8)));
    check(`dawn of ${dawnMinutes} min: never restarted`, ids.size === 1, [...ids].join(","));
    check(`dawn of ${dawnMinutes} min: the sun's edge at the ring`, Math.abs(riseAt + RISE_MS - ring) <= 1100, `${(ring - riseAt - RISE_MS) / 1000} s`);
  }
  runDawn(30);
  runDawn(10);
  runDawn(45);

  // Opened in the middle of the dawn: straight to the right stage.
  {
    const scene = createScene();
    const start = ring - 30 * MINUTE;
    const el = scene.at({ kind: "dawn", start, ring }, start + 15 * MINUTE) as { section: string };
    check("opened half way: the middle stage", el.section === `s${stageAt(start, ring, DAWN_STAGES, start + 15 * MINUTE)}` && el.section === `s${DAWN_STAGES / 2}`);
  }
});
