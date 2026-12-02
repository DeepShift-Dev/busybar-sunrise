// The controls, and the first-launch tips.
import { test } from "node:test";
import { createActions } from "../src/actions.ts";
import { HOUR, MINUTE } from "../src/clock.ts";
import { DEFAULTS } from "../src/config.ts";
import { frontOf } from "../src/frames.ts";
import { LEAVE_MS, handle, type Actions, type Context, type Control } from "../src/input.ts";
import { createModel } from "../src/model.ts";
import { hintCount } from "../src/views.ts";
import { NO_ANSWER, type Phase } from "../src/plan.ts";
import { HINT_TURN_GUARD_MS, freshState, nextHint, startHints, type State } from "../src/state.ts";
import { check, lineText, day, modeOf, ring, view } from "./fixtures.ts";

test("the controls: a held press is never lost, the tips take one press a card, Start opens a menu item", () => {
  const calls: string[] = [];
  const act: Actions = {
    snooze: () => void calls.push("snooze"),
    stop: () => void calls.push("stop"),
    switchAlarm: (on) => void calls.push(`switch ${on}`),
    saveAlarm: (minutes) => void calls.push(`save ${minutes}`),
    dismissMorning: () => void calls.push("dismiss"),
    startWind: (length) => void calls.push(`wind ${length / MINUTE}`),
    startDemo: () => void calls.push("demo"),
    nextHint: (byItself) => void calls.push(`next ${byItself}`),
    endHints: () => void calls.push("end"),
    leave: () => void calls.push("leave"),
    blip: () => void calls.push("blip"),
  };
  const T = 100_000;
  const press = (state: State, c: Control, now = T, phase: Phase = day, config = DEFAULTS): string => {
    calls.length = 0;
    const ctx: Context = { state, phase, config, alarmOn: true, alarmMinutes: 390, now, act };
    handle(c, ctx);
    return calls.join(", ");
  };
  const button = (key: "ok" | "start" | "back", long = false): Control => ({ turn: 0, key, long });
  const wheel: Control = { turn: 1, key: null, long: false };
  const childConfig = { ...DEFAULTS, child: true };
  const asleep: Phase = { kind: "sleep", ring };
  const ringNow: Phase = { kind: "ring", ring, since: ring };
  let s = freshState(0);

  check("held Start on the clock: alarm on or off", press(s, button("start", true)) === "switch false");
  s = freshState(0);
  press(s, button("ok", true));
  check("held OK on the clock: the menu", s.mode === "menu");
  s = freshState(0);
  s.mode = "editor";
  s.editing = 400;
  check("held OK on the alarm setting: saves", press(s, button("ok", true)) === "save 400");
  s = freshState(0);
  s.mode = "wind";
  s.wind = { start: 0, end: 600_000 };
  press(s, button("start", true));
  check("held Start in Wind down: stops it", modeOf(s) === "home" && s.wind === null);
  // While it rings: Start/Pause or the wheel snoozes, OK or Back stops; held presses count the same.
  check("ringing: Start/Pause snoozes", press(freshState(0), button("start"), T, ringNow) === "snooze");
  check("ringing: a turn snoozes", press(freshState(0), wheel, T, ringNow) === "snooze");
  check("ringing: OK stops", press(freshState(0), button("ok"), T, ringNow) === "stop");
  check("ringing: Back stops", press(freshState(0), button("back"), T, ringNow) === "stop");
  check("held Start while ringing: snoozes", press(freshState(0), button("start", true), T, ringNow) === "snooze");
  check("held OK while ringing: stops", press(freshState(0), button("ok", true), T, ringNow) === "stop");
  s = freshState(0);
  press(s, button("ok", true), T, asleep, childConfig);
  check("child: holding OK opens the parents' menu", s.mode === "menu");
  s = freshState(0);
  press(s, button("ok"), T, asleep, childConfig);
  check("child: a short OK shows how long to sleep", s.mode === "home" && s.notYetUntil > T);
  // A child's Back does nothing, asleep, by day or at wake time: no leave card, no "Not yet", no time.
  for (const [name, phase] of [["asleep", asleep], ["by day", day], ["OK to get up", { kind: "morning", ring, until: ring + HOUR, missed: false } as Phase]] as const) {
    s = freshState(0);
    const did = press(s, button("back"), T, phase, childConfig);
    check(`child (${name}): Back does nothing`, did === "" && s.leaveUntil === 0 && s.notYetUntil === 0 && s.peekUntil === 0 && s.mode === "home", did);
  }

  s = freshState(0);
  s.mode = "editor";
  s.editing = 420;
  check("alarm setting: Start/Pause saves, as OK does", press(s, button("start")) === "save 420");
  check("alarm setting: a held Start/Pause saves too", press(s, button("start", true)) === "save 420");
  const snoozing: Phase = { kind: "snooze", ring, until: ring + 9 * MINUTE };
  s = freshState(0);
  check("snoozed: Start/Pause shows the time and changes nothing else", press(s, button("start"), T, snoozing) === "" && s.peekUntil > T);
  s = freshState(0);
  check("snoozed: a turn shows the time too", press(s, wheel, T, snoozing) === "" && s.peekUntil > T);
  check("snoozed: OK stops", press(freshState(0), button("ok"), T, snoozing) === "stop");
  check("snoozed: Back stops", press(freshState(0), button("back"), T, snoozing) === "stop");
  const okToGetUp: Phase = { kind: "morning", ring, until: ring + HOUR, missed: false };
  s = freshState(0);
  check("child, OK to get up: a press shows the time", press(s, button("ok"), T, okToGetUp, childConfig) === "" && s.peekUntil > T && s.mode === "home");
  s = freshState(0);
  check("child, OK to get up: a turn shows the time", press(s, wheel, T, okToGetUp, childConfig) === "" && s.peekUntil > T);

  s = freshState(0);
  s.mode = "menu";
  s.menuItem = 3;
  check("menu: Start opens the item chosen, as OK does", press(s, button("start")) === "demo");
  s.menuItem = 1;
  check("menu: Start on Alarm on/off switches it", press(s, button("start")) === "switch false");
  // Wind down's length, chosen as it starts: from the setting, 5 minutes a click, round from 30 to 10.
  s = freshState(0);
  s.mode = "menu";
  s.menuItem = 2;
  press(s, button("ok"));
  check("menu: Wind down opens the choice of its length, at the setting's", modeOf(s) === "windPick" && s.windLength === DEFAULTS.wind);
  press(s, wheel);
  check("wind down's length: a click adds 5 minutes", s.windLength === 25 * MINUTE);
  press(s, { turn: 2, key: null, long: false });
  check("wind down's length: past 30 it comes round to 10", s.windLength === 10 * MINUTE, String(s.windLength / MINUTE));
  press(s, { turn: -1, key: null, long: false });
  check("wind down's length: and back round to 30", s.windLength === 30 * MINUTE, String(s.windLength / MINUTE));
  check("wind down's length: Start/Pause begins it", press(s, button("start")) === "wind 30");
  check("wind down's length: OK begins it too", press(s, button("ok")) === "wind 30");
  press(s, button("back"));
  check("wind down's length: Back goes to the menu", s.mode === "menu");

  s = freshState(0);
  check("Back with the alarm on: asks first", press(s, button("back")) === "" && s.leaveUntil === T + LEAVE_MS && LEAVE_MS === 4000);
  check("a second Back within 4 s: leaves", press(s, button("back"), T + LEAVE_MS - 100) === "leave");
  check("the leave card: Back again", lineText(frontOf(view(day, (st) => (st.leaveUntil = 5000))), "k_bottom") === "Back again: leave");

  s = freshState(0);
  startHints(s, T, true);
  check("tips: a press moves on one card and does nothing else", press(s, button("ok"), T + 100) === "next false" && s.mode === "home");
  check("tips: Start moves on too, without switching the alarm", press(s, button("start"), T + 100) === "next false");
  check("tips: a held press moves on too", press(s, button("start", true), T + 100) === "next false");
  check("tips: the rest of a turn counts for nothing", press(s, wheel, T + HINT_TURN_GUARD_MS - 1) === "");
  check("tips: a turn after 0.6 s moves on", press(s, wheel, T + HINT_TURN_GUARD_MS) === "next false");
  check("tips: Back puts them away and stays", press(s, button("back")) === "end");
  s = freshState(0);
  startHints(s, 0, true);
  check("tips: one card at a time, over after the last", nextHint(s, 1, 3) && nextHint(s, 2, 3) && !nextHint(s, 3, 3) && s.hint === 2);
});

test("the tips' end: marked seen; only the first tips ever, ending by themselves, open the alarm setting", () => {
  const kept = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  };
  const player = { play: () => undefined, wake: () => undefined, blip: () => undefined, stop: () => undefined };
  const run = (first: boolean, ending: (a: Actions) => void, child = false): State => {
    kept.clear();
    const m = createModel({ on: false, minutes: 420 }, NO_ANSWER, 0);
    m.config = { ...DEFAULTS, child };
    const a = createActions(m, player, () => undefined);
    startHints(m.state, Date.now(), first);
    ending(a);
    return m.state;
  };
  const byThemselves = (a: Actions): void => {
    for (let i = 0; i < 5; i += 1) a.nextHint(true);
  };
  const byPresses = (a: Actions): void => {
    for (let i = 0; i < 5; i += 1) a.nextHint(false);
  };
  const first = run(true, byThemselves);
  check("tips ending by themselves at the first launch: the alarm setting", first.hint === -1 && first.mode === "editor" && kept.get("hint") === "true");
  const pressed = run(true, byPresses);
  check("tips pressed through: the clock, marked seen", pressed.hint === -1 && pressed.mode === "home" && kept.get("hint") === "true");
  const backed = run(true, (a) => a.endHints());
  check("tips put away with Back: the clock, marked seen", backed.hint === -1 && backed.mode === "home" && kept.get("hint") === "true");
  const always = run(false, byThemselves);
  check("tips again (Show tips: Always): the clock, not the alarm setting", always.hint === -1 && always.mode === "home");
  const childTips = run(true, byThemselves, true);
  check("a child's tips: the clock", childTips.mode === "home");
  const midway = run(true, (a) => a.nextHint(false));
  check("tips not seen until they end", midway.hint === 1 && !kept.has("hint"));
  check("tips: three cards for a grown-up, two for a child", hintCount(false) === 3 && hintCount(true) === 2);
});
