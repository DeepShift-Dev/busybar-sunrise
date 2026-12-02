// The screen helper: one request in flight, the screen swap, firmware 1.5.1's refusals.
import { mock, test } from "node:test";
import { MAX_ELEMENTS, OFF_X, RETRY_MS, createScreen, type Displays, type Element } from "../src/screen.ts";
import { check } from "./fixtures.ts";

test("the screen helper: firmware 1.5.1 refuses draws and clears (409) while a BUSY session holds the displays", async () => {
  /** Lets the screen's pending promises run. */
  const settle = async (): Promise<void> => {
    for (let i = 0; i < 5; i += 1) await new Promise<void>((done) => setImmediate(done));
  };
  const refusal = (words: string, status: number): Error => Object.assign(new Error(words), { status });
  /** A stand-in for the bar: what it shows, every call, and switches that make it refuse like 1.5.1 or fail. */
  const fakeBar = () => {
    const bar = {
      held: false,
      broken: false,
      calls: [] as string[],
      showing: new Map<string, string>(),
      displays: {
        async DisplayDraw(params) {
          bar.calls.push(`draw ${(params.elements ?? []).map((e) => e.id).join(",")}`);
          if (bar.held) throw refusal("POST /display/draw: Not drawn due to low priority", 409);
          if (bar.broken) throw refusal("POST /display/draw: Unspecified request error", 400);
          for (const e of params.elements ?? []) bar.showing.set(e.id, JSON.stringify(e));
        },
        async DisplayClear(params = {}) {
          bar.calls.push(params.element_ids ? `clear ${params.element_ids.join(",")}` : "clear all");
          if (bar.held) throw refusal("DELETE /display/draw: not cleared due to low priority", 409);
          if (params.element_ids) for (const id of params.element_ids) bar.showing.delete(id);
          else bar.showing.clear();
        },
      } satisfies Displays,
    };
    return bar;
  };
  const words = (id: string, value: string): Element =>
    ({ id, type: "text", text: value, font: "small", color: "#FFFFFFFF", x: 1, y: -1, align: "top_left" }) as Element;

  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    {
      const bar = fakeBar();
      const reports: unknown[] = [];
      const screen = createScreen("app", bar.displays, (err) => reports.push(err));
      screen.show([words("a", "one"), words("b", "two")]);
      await settle();
      screen.show([words("a", "one"), words("c", "three")]);
      await settle();
      check("screen: only changed elements are sent, gone ones moved off in the same request, then cleared", bar.calls.join(" | ") === "draw a,b | draw b,c | clear b", bar.calls.join(" | "));
      check("screen: nothing reported when all goes through", reports.length === 0);
      screen.close();
    }
    // ---- the screen swap: old and new never show together
    {
      const bar = fakeBar();
      const requests: { kind: string; elements: Element[] }[] = [];
      const displays: Displays = {
        async DisplayDraw(params) {
          requests.push({ kind: "draw", elements: [...(params.elements ?? [])] });
          await bar.displays.DisplayDraw(params);
        },
        async DisplayClear(params) {
          requests.push({ kind: params?.element_ids ? `clear ${params.element_ids.join(",")}` : "clear all", elements: [] });
          await bar.displays.DisplayClear(params);
        },
      };
      const screen = createScreen("app", displays, () => undefined);
      const picture = { id: "pic", type: "xpmbitmap", data: "! XPM2\n1 1 1 1\n# c #FFFFFF\n#", x: 1, y: 2, align: "top_left" } as Element;
      screen.show([words("top", "Press OK"), picture]);
      await settle();
      requests.length = 0;
      screen.show([words("clock", "7:00")]);
      await settle();
      const first = requests[0];
      const offIds = first?.elements.filter((e) => e.x === OFF_X).map((e) => e.id).sort().join(",");
      check("swap: the first request after a change is a draw, not a clear", first?.kind === "draw", requests.map((r) => r.kind).join(" | "));
      check("swap: it carries every gone element moved off the display, text and picture", offIds === "pic,top", String(offIds));
      check("swap: the gone elements keep their type", first?.elements.find((e) => e.id === "pic")?.type === "xpmbitmap");
      check("swap: and the new element at its own place", first?.elements.some((e) => e.id === "clock" && e.x === 1) === true);
      check("swap: the clear of those ids comes after", requests.length === 2 && requests[1].kind === "clear top,pic", requests.map((r) => r.kind).join(" | "));
      check("swap: the bar shows the new screen alone", [...bar.showing.keys()].join() === "clock", [...bar.showing.keys()].join());
      // A big change: every gone element goes in the first request, and no request passes the limit.
      const many = (prefix: string, n: number): Element[] => Array.from({ length: n }, (_, i) => words(`${prefix}${i}`, `${prefix}${i}`));
      screen.show(many("a", 15));
      await settle();
      requests.length = 0;
      screen.show(many("b", 15));
      await settle();
      const draws = requests.filter((r) => r.kind === "draw");
      check("swap, big: no draw request passes the limit", draws.every((r) => r.elements.length <= MAX_ELEMENTS), draws.map((r) => r.elements.length).join());
      check("swap, big: every gone element is moved off in the first request", draws[0]?.elements.filter((e) => e.x === OFF_X).length === 15);
      check("swap, big: then the rest of the new screen, then the clear", draws.length === 2 && requests[requests.length - 1].kind.startsWith("clear a0"), requests.map((r) => `${r.kind} ${r.elements.length}`).join(" | "));
      screen.close();
    }
    {
      const bar = fakeBar();
      const reports: unknown[] = [];
      const held: boolean[] = [];
      const screen = createScreen("app", bar.displays, (err) => reports.push(err), (now) => held.push(now));
      screen.show([words("a", "before")]);
      await settle();
      bar.held = true;
      screen.show([words("a", "during 1")]);
      await settle();
      check("held: the app is told the displays are taken", held.join() === "true", held.join());
      screen.show([words("a", "during 2"), words("b", "new")]);
      await settle();
      const callsWhileWaiting = bar.calls.length;
      mock.timers.tick(RETRY_MS);
      await settle();
      check("held: a refused frame is sent again after RETRY_MS, starting with a clear", bar.calls[callsWhileWaiting] === "clear all", bar.calls.join(" | "));
      mock.timers.tick(RETRY_MS * 5);
      await settle();
      check("held: refusals are never reported", reports.length === 0, String(reports[0]));
      check("held: told once, not on every refusal", held.join() === "true", held.join());
      bar.held = false;
      mock.timers.tick(RETRY_MS);
      await settle();
      check("held: when the session ends, the newest frame is shown whole", bar.showing.get("a")?.includes("during 2") === true && bar.showing.has("b"), [...bar.showing.values()].join());
      check("held: the app is told the displays are back", held.join() === "true,false", held.join());
      const settled = bar.calls.length;
      mock.timers.tick(RETRY_MS * 3);
      await settle();
      check("held: no more retries once a frame went through", bar.calls.length === settled);
      screen.close();
    }
    {
      const bar = fakeBar();
      const reports: unknown[] = [];
      const held: boolean[] = [];
      const screen = createScreen("app", bar.displays, (err) => reports.push(err), (now) => held.push(now));
      bar.broken = true;
      screen.show([words("a", "x")]);
      await settle();
      mock.timers.tick(RETRY_MS * 4);
      await settle();
      check("failing: any other failure is reported once per run", reports.length === 1, String(reports.length));
      check("failing: and is not taken for a BUSY session", held.length === 0);
      bar.broken = false;
      mock.timers.tick(RETRY_MS);
      await settle();
      check("failing: the frame goes through once the bar takes it", bar.showing.has("a"));
      screen.close();
    }
    {
      const bar = fakeBar();
      const reports: unknown[] = [];
      const screen = createScreen("app", bar.displays, (err) => reports.push(err));
      screen.show([words("a", "x")]);
      await settle();
      bar.held = true;
      screen.show([words("a", "y")]);
      await settle();
      screen.close();
      const atClose = bar.calls.length;
      mock.timers.tick(RETRY_MS * 3);
      await settle();
      check("close: no request after the screen is closed, even while held", bar.calls.length === atClose);
    }
  } finally {
    mock.timers.reset();
  }
});
