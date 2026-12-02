// What the displays show: brightness, words over the light, the back display's rows, tips, button words, the clock.
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { HOUR, MINUTE, minutesOf, timeParts, timeText } from "../src/clock.ts";
import { DEFAULTS } from "../src/config.ts";
import { demoTimes } from "../src/demo.ts";
import { GLYPHS } from "../src/digits.ts";
import { backViewOf, brightnessOf, frontOf, veilOf, type View } from "../src/frames.ts";
import { BUTTON_BLUE, BUTTON_BLUE_DEEP, advance, buttonPicture, type Button } from "../src/buttons.ts";
import { TIP_TEXT_X, hintFront, tipsOf, wordsOver } from "../src/views.ts";
import { type Phase } from "../src/plan.ts";
import { type Element } from "../src/screen.ts";
import { startHints, type State } from "../src/state.ts";
import { check, lineText, day, night, ring, view } from "./fixtures.ts";

const { sunAt: DEMO_SUN_AT } = demoTimes(false);

test("brightness and the night display", () => {
  check("night clock: the night level", brightnessOf(view(night), 100) === 4);
  check("a look at night: gentle, not the bar's own", brightnessOf(view(night, (s) => (s.peekUntil = 5000)), 100) === 15);
  check("a look at night never brighter than the bar's own", brightnessOf(view(night, (s) => (s.peekUntil = 5000)), 8) === 8);
  check("daytime clock: the bar's own", brightnessOf(view(day), 100) === "own");
  check("half way through the dawn", brightnessOf(view({ kind: "dawn", ring, start: ring - 30 * MINUTE, progress: 0.5 }), 100) === 20);
  check("the dawn starts at the night level", brightnessOf(view({ kind: "dawn", ring, start: ring - 30 * MINUTE, progress: 0 }), 100) === 4);
  check("ringing: full", brightnessOf(view({ kind: "ring", ring, since: ring }), 100) === 100);
  check("wind down starts no brighter than 60", brightnessOf(view(day, (s) => { s.mode = "wind"; s.wind = { start: 1000, end: 61000 }; }), 100) === 60);
  const offConfig = { ...DEFAULTS, night: "off" as const };
  const dark = frontOf(view(night, () => undefined, offConfig));
  check("night display off: one black pixel, never an empty display", dark.length === 1 && dark[0].type === "rectangle");
  check("night display off: the clock in the day", frontOf(view(day, () => undefined, offConfig)).length > 1);
});

test("words over the light, and the veil without brightness control", () => {
  const dimWords = wordsOver([120, 10, 2]);
  const brightWords = wordsOver([252, 237, 211]);
  const level = (hex: string): number => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16);
  check("words over a dim glow are paler than it", level(dimWords) > 120 + 10 + 2);
  check("words over warm white are dark", level(brightWords) < 200);
  const colourOnly = { ...DEFAULTS, bright: false };
  const dawnBegins: Phase = { kind: "dawn", ring, start: ring - 30 * MINUTE, progress: 0 };
  const veilStart = veilOf(view(dawnBegins, () => undefined, colourOnly));
  check("colour only: the dawn starts veiled", veilStart !== null && veilStart.type === "rectangle");
  check("colour only: no veil at the alarm", veilOf(view({ kind: "ring", ring, since: ring }, () => undefined, colourOnly)) === null);
  check("brightness control: no veil", veilOf(view(dawnBegins)) === null);
});

test("the back display's control rows: the shared help-line words, Start first, Back always, every row fits", () => {
  const font = JSON.parse(readFileSync(new URL("../node_modules/@busy-app/busy-lib/dist/Utils/font/maps/small.json", import.meta.url), "utf8")).fonts.small;
  const fontAdvance = new Map<string, number>();
  let prev: number = font.firstCode;
  for (let i = 0; i < font.runs.length; i += 5) {
    const first = prev + font.runs[i];
    const last = first + font.runs[i + 1];
    for (let c = first; c <= last; c += 1) fontAdvance.set(String.fromCharCode(c), font.runs[i + 2]);
    prev = last;
  }
  const widthOf = (text: string): number => [...text].reduce((sum, ch) => sum + (fontAdvance.get(ch) ?? font.fallback[0]), 0) - 1;

  // ---- button words (Nov 29): a control's name on the front display in button blue, the rest in the line's colour
  {
    let same = true;
    for (let code = 32; code < 127; code += 1) {
      const ch = String.fromCharCode(code);
      if (advance(ch) !== (fontAdvance.get(ch) ?? font.fallback[0])) same = false;
    }
    check("button words: the app's width table matches the bar's small font", same);
    const CONTROL_WORD = /^(Hold Start|Hold OK|Start\/Pause|Start|OK|Back|Turn)$/;
    const NAMES = /\b(Hold Start|Hold OK|Start|OK|Back|Turn)\b/;
    const ringAt = (now: number): View => ({ ...view({ kind: "ring", ring, since: ring }), now });
    const demoAt = (ms: number, config = DEFAULTS): View => ({ ...view(day, (st) => { st.mode = "demo"; st.demo = { start: 0, sounded: false }; }, config), now: ms });
    const lines: [string, Element[], string[]][] = [
      ["alarm setting", frontOf({ ...view(day, (st) => (st.mode = "editor")), now: 2600 }), ["e_top"]],
      ["wind down's length", frontOf({ ...view(day, (st) => { st.mode = "windPick"; st.windLength = 20 * MINUTE; }), now: 2600 }), ["w_top"]],
      ["the leave card", frontOf(view(day, (st) => (st.leaveUntil = 5000))), ["k_top", "k_bottom"]],
      ["alarm off card", frontOf(view(day, (st) => (st.card = { top: "Alarm off", bottom: "Start: on", until: 5000 }))), ["k_top", "k_bottom"]],
      ["ringing, snooze", frontOf(ringAt(0)), ["s_low"]],
      ["ringing, stop", frontOf(ringAt(3000)), ["s_low"]],
      ["snoozed", frontOf(view({ kind: "snooze", ring, until: ring + 9 * MINUTE })), ["s_low"]],
      ["wind down, OK: stop", frontOf(view(day, (st) => { st.mode = "wind"; st.wind = { start: 0, end: 600_000 }; st.stopHintUntil = 5000; })), ["s_low"]],
      ["demo, ringing", frontOf(demoAt(DEMO_SUN_AT + 100)), ["s_low"]],
    ];
    tipsOf(false).concat(tipsOf(true).filter((t) => t.button !== null)).forEach((tip) => {
      const child = tipsOf(true).includes(tip);
      lines.push([`tip "${tip.control}"`, hintFront(tipsOf(child).indexOf(tip), child), ["k_top", "k_bottom"]]);
    });
    for (const [name, frame, ids] of lines) {
      const texts = frame.filter((e) => e.type === "text" && ids.some((id) => e.id === id || e.id.startsWith(`${id}_`))) as unknown as { id: string; text: string; color: string; x: number }[];
      const named = texts.filter((e) => CONTROL_WORD.test(e.text));
      check(`button words (${name}): the line names a control`, named.length > 0, texts.map((e) => e.text).join("|"));
      check(`button words (${name}): each control's name in button blue`, named.every((e) => e.color === BUTTON_BLUE || e.color === BUTTON_BLUE_DEEP), named.map((e) => e.color).join());
      check(`button words (${name}): no other word in blue, no control's name left inside other words`, texts.every((e) => CONTROL_WORD.test(e.text) || (e.color !== BUTTON_BLUE && e.color !== BUTTON_BLUE_DEEP && !NAMES.test(e.text))), texts.map((e) => `${e.text}:${e.color}`).join("|"));
      for (const id of ids) {
        const parts = texts.filter((e) => e.id === id || e.id.startsWith(`${id}_`)).sort((a, b) => a.x - b.x);
        let fits = true;
        for (let i = 1; i < parts.length; i += 1) if (parts[i].x < parts[i - 1].x + advance(parts[i - 1].text)) fits = false;
        const last = parts[parts.length - 1];
        check(`button words (${name}, ${id}): the parts follow each other with no overlap`, fits);
        if (last !== undefined) check(`button words (${name}, ${id}): the line ends inside the 1 px margin`, last.x + widthOf(last.text) <= 71, `${last.x + widthOf(last.text)}`);
      }
    }
    const deep = frontOf(ringAt(0)).find((e) => (e as { text?: string }).text === "Start") as { color?: string } | undefined;
    check("button words: over the full warm light, a control's name is deep blue, as the words beside it are deep", deep?.color === BUTTON_BLUE_DEEP, String(deep?.color));
    const pale = frontOf(view(day, (st) => (st.leaveUntil = 5000))).find((e) => (e as { text?: string }).text === "Back") as { color?: string } | undefined;
    check("button words: on a card, a control's name is button blue", pale?.color === BUTTON_BLUE);
    const note = hintFront(1, true).map((e) => (e as { color?: string }).color);
    check("button words: a child's \"OK at wake time\" names the screen, not the button: no blue", note.every((c) => c !== BUTTON_BLUE));
  }

  // The tip cards: each card that teaches a control shows that button, its words fit the 56 px beside the picture
  // (x 15 to x 70), and a card that only tells keeps the whole width with no picture.
  const pictureFor = (control: string): Button | null =>
    control.startsWith("Hold OK") ? "hold" : control.startsWith("Press OK") ? "ok" : control.startsWith("Press Start") ? "start" : control.startsWith("Turn") ? "turn" : null;
  for (const child of [false, true]) {
    tipsOf(child).forEach((tip, n) => {
      const name = `tip ${n + 1} (${child ? "child" : "grown-up"}, "${tip.control}")`;
      const frame = hintFront(n, child);
      const picture = frame.find((e) => e.id === "h_btn");
      const words = frame.filter((e) => e.type === "text");
      check(`${name}: the picture matches the control named`, tip.button === pictureFor(tip.control), String(tip.button));
      if (tip.button === null) {
        check(`${name}: no picture, words from x 1`, picture === undefined && words.every((e) => e.x === 1));
        check(`${name}: both lines fit the display`, Math.max(widthOf(tip.control), widthOf(tip.effect)) <= 70);
        return;
      }
      check(`${name}: the button's picture`, JSON.stringify(picture) === JSON.stringify(buttonPicture(tip.button)));
      check(`${name}: words beside the picture, from x 15`, ["k_top", "k_bottom"].every((id) => words.find((e) => e.id === id)?.x === TIP_TEXT_X) && words.every((e) => (e.x ?? 0) >= TIP_TEXT_X));
      check(`${name}: the words read as written`, lineText(frame, "k_top") === tip.control && lineText(frame, "k_bottom") === tip.effect, `${lineText(frame, "k_top")} / ${lineText(frame, "k_bottom")}`);
      check(`${name}: both lines fit in 56 px`, widthOf(tip.control) <= 56 && widthOf(tip.effect) <= 56, `${widthOf(tip.control)} / ${widthOf(tip.effect)} px`);
    });
  }
  // Every picture sits in the 12x16 corner, clear of the words, centred on the same row; the held Start/Pause is the
  // plate in the held OK's amber.
  for (const button of ["turn", "start", "holdStart", "ok", "hold", "back"] as const) {
    const e = buttonPicture(button) as { data: string; x: number; y: number };
    const [w, h] = e.data.split("\n")[1].split(" ").map(Number);
    check(`button picture (${button}): in the corner, clear of the words`, e.x >= 1 && e.x + w <= TIP_TEXT_X - 2 && e.y >= 0 && e.y + h <= 16, `${e.x},${e.y} ${w}x${h}`);
    check(`button picture (${button}): centred on row 7`, e.y + (h - 1) / 2 === 7);
  }
  const plate = (buttonPicture("start") as { data: string }).data.split("\n");
  const heldPlate = (buttonPicture("holdStart") as { data: string }).data.split("\n");
  check("button picture: a held Start/Pause is the same plate, amber", heldPlate.slice(4).join() === plate.slice(4).join() && heldPlate[3] === "# c #FFB020", heldPlate[3]);
  check("tips: the first card shows OK's picture", frontOf(view(day, (st) => startHints(st, 0, true))).some((e) => e.id === "h_btn"));
  const ringNow: Phase = { kind: "ring", ring, since: ring };
  const snoozing: Phase = { kind: "snooze", ring, until: ring + 9 * MINUTE };
  const morning: Phase = { kind: "morning", ring, until: ring + HOUR, missed: false };
  const childConfig = { ...DEFAULTS, child: true };
  const screens: [string, View][] = [
    ["clock", view(day)],
    ["clock, alarm off", { ...view(night), alarm: { on: false, minutes: 390 } }],
    ["tips", view(day, (st) => startHints(st, 0, true))],
    ["menu", view(day, (st) => (st.mode = "menu"))],
    ["alarm setting", view(day, (st) => (st.mode = "editor"), { ...DEFAULTS, step: 15 })],
    ["wind down", view(day, (st) => { st.mode = "wind"; st.wind = { start: 0, end: 600_000 }; })],
    ["demo", view(day, (st) => { st.mode = "demo"; st.demo = { start: 0, sounded: false }; })],
    ["wind down's length", view(day, (st) => { st.mode = "windPick"; st.windLength = 20 * MINUTE; })],
    ["ringing", view(ringNow, () => undefined, { ...DEFAULTS, snooze: 30 * MINUTE })],
    ["snoozed", view(snoozing)],
    ["good morning", view(morning)],
    ["child, OK to get up", view(morning, () => undefined, childConfig)],
    ["child asleep", view({ kind: "sleep", ring }, () => undefined, childConfig)],
    ["child by day", view(day, () => undefined, childConfig)],
  ];
  for (const [name, v] of screens) {
    const rows = backViewOf(v).filter((e) => e.id.startsWith("b_c")).map((e) => String((e as { text?: unknown }).text));
    const widest = Math.max(...rows.map(widthOf));
    check(`back rows (${name}): every row fits in 140 px`, widest <= 140, `${widest} px`);
    check(`back rows (${name}): CONTROL: ACTION in capitals`, rows.every((r) => /^(START|OK|TURN|HOLD OK|BACK|HOLD BACK): [A-Z0-9' ]+$/.test(r)), rows.join(" | "));
    // A child's Back does nothing: the grown-ups' way out, a held Back (the bar's own), is named last instead.
    const last = childConfig === v.config ? "HOLD BACK: " : "BACK: ";
    check(`back rows (${name}): Back is named, last`, rows.length > 0 && rows[rows.length - 1].startsWith(last), rows.join(" | "));
    const start = rows.findIndex((r) => r.startsWith("START: "));
    check(`back rows (${name}): Start/Pause first when it does something`, start <= 0, rows.join(" | "));
  }
  const clockRows = backViewOf(view(day)).filter((e) => e.id.startsWith("b_c")).map((e) => (e as { text?: unknown }).text);
  const menuRows = backViewOf(view(day, (st) => (st.mode = "menu"))).filter((e) => e.id.startsWith("b_c")).map((e) => (e as { text?: unknown }).text);
  check("back rows: the menu's Back names the clock", menuRows.join(" | ") === "START: OPEN | OK: OPEN | TURN: CHOOSE | BACK: CLOCK", menuRows.join(" | "));
  check("back rows: the grown-up's clock", clockRows.join(" | ") === "START: ALARM OFF | OK: MENU | TURN: SEE THE TIME | BACK: LEAVE", clockRows.join(" | "));
  const lowest = Math.max(...backViewOf(view({ kind: "sleep", ring }, () => undefined, childConfig)).map((e) => (e.y ?? 0) + (e.id.startsWith("b_c") ? 7 : 0)));
  check("back rows: five rows stay clear of the bottom edge", lowest <= 79, String(lowest));
  const rowsOf = (v: View): string => backViewOf(v).filter((e) => e.id.startsWith("b_c")).map((e) => (e as { text?: unknown }).text).join(" | ");
  const editorRows = rowsOf(view(day, (st) => (st.mode = "editor"), { ...DEFAULTS, step: 5 }));
  check("back rows: the alarm setting names Start/Pause first", editorRows === "START: SAVE | OK: SAVE | TURN: 5 MIN A CLICK | BACK: CANCEL", editorRows);
  const snoozeRows = rowsOf(view(snoozing));
  check("back rows: snoozed, OK stops, Start/Pause and the wheel show the time", snoozeRows === "START: SEE THE TIME | OK: STOP | TURN: SEE THE TIME | BACK: STOP", snoozeRows);
  const ringRows = rowsOf(view({ kind: "ring", ring, since: ring }));
  check("back rows: ringing, Start/Pause and the wheel snooze, OK stops", ringRows === "START: SNOOZE 9 MIN | OK: STOP | TURN: SNOOZE 9 MIN | BACK: STOP", ringRows);
  const childRows = rowsOf(view({ kind: "sleep", ring }, () => undefined, childConfig));
  check("back rows: a child's Back is not offered; a held Back leaves", !/(^|\| )BACK: /.test(childRows) && childRows.endsWith("HOLD BACK: LEAVE"), childRows);

  // ---- the fronts these answers changed: words that fit, the time where it was asked for
  const textOf = (frame: Element[], id: string): string | undefined => (frame.find((e) => e.id === id) as { text?: string } | undefined)?.text;
  const editorFrame = frontOf({ ...view(day, (st) => (st.mode = "editor")), now: 2600 });
  check("alarm setting: the hint names Start/Pause", lineText(editorFrame, "e_top") === "Start: save", String(lineText(editorFrame, "e_top")));
  const peeking = (st: State): void => void (st.peekUntil = 5000);
  for (const hour24 of [false, true]) {
    const cfg = { ...DEFAULTS, hour24 };
    const snoozeLook = frontOf(view(snoozing, peeking, cfg));
    const nowText = timeText(minutesOf(1000), hour24);
    check(`snoozed, a look (${hour24 ? "24" : "12"}-hour): the time on top`, textOf(snoozeLook, "s_top") === nowText, String(textOf(snoozeLook, "s_top")));
    check(`snoozed, a look (${hour24 ? "24" : "12"}-hour): "Snooze" and the minutes left below`, textOf(snoozeLook, "s_low") === "Snooze" && snoozeLook.some((e) => e.id === "s_count_low") && !snoozeLook.some((e) => e.id === "s_count"));
    check(`snoozed, a look (${hour24 ? "24" : "12"}-hour): the time stays clear of the right edge`, widthOf(nowText) + 1 <= 70, `${widthOf(nowText)} px`);
    const childLook = frontOf(view(morning, peeking, { ...cfg, child: true }));
    const time = textOf(childLook, "o_time");
    check(`child, OK to get up, a look (${hour24 ? "24" : "12"}-hour): the plate stays and the time shows beside it`, childLook.some((e) => e.id === "o_plate") && time === timeParts(minutesOf(1000), hour24).digits, String(time));
    // The widest digits ("12:45", "23:59") in the 30 px beside the plate, with a pixel to spare on each side.
    const widest = Math.max(widthOf("12:45"), widthOf("23:59"), widthOf("AM"), widthOf("PM"));
    check(`child, OK to get up: the time fits beside the plate`, widest <= 28, `${widest} px`);
  }
  check("snoozed, no look: the usual lines", textOf(frontOf(view(snoozing)), "s_top") === "Snooze" && lineText(frontOf(view(snoozing)), "s_low") === "OK: stop");
  check("child, OK to get up, no look: the plate alone", !frontOf(view(morning, () => undefined, childConfig)).some((e) => e.id === "o_time"));

  // ---- a look over the light never darkens it
  check("snoozed, a look: the light stays full", brightnessOf(view(snoozing, peeking), 100) === 100);
  check("child, OK to get up, a look: the light stays full", brightnessOf(view(morning, peeking, childConfig), 100) === 100);
  const lateDawn: Phase = { kind: "dawn", ring, start: ring - 30 * MINUTE, progress: 0.9 };
  const lateLevel = brightnessOf(view(lateDawn), 100);
  check("late in the dawn, a look keeps the dawn's level", typeof lateLevel === "number" && lateLevel > 15 && brightnessOf(view(lateDawn, peeking), 100) === lateLevel, String(lateLevel));
  check("early in the dawn, a look still lifts it to 15", brightnessOf(view({ ...lateDawn, progress: 0 }, peeking), 100) === 15);
  check("a card over the morning light: the gentle look level", brightnessOf(view(morning, (st) => (st.leaveUntil = 5000), childConfig), 100) === 15);
});

test("the night clock: rounded shapes, crisp and red", () => {
  check("digits: crisp, every pixel lit fully or not at all", Object.values(GLYPHS).every((rows) => rows.every((row) => /^[.3]+$/.test(row))));
  const digit = frontOf(view(night)).find((e) => e.id === "c_d0") as { data?: string } | undefined;
  check("digits: red", digit?.data?.includes("3 c #FF2414") === true, String(digit?.data?.split("\n")[5]));
});

test("the menu: which control opens the item, in turns with its value", () => {
  const menuAt = (item: number, now: number): Element[] =>
    frontOf({ ...view(day, (st) => { st.mode = "menu"; st.menuItem = item; st.lastInput = 0; }), now });
  check("after a turn, the item's value first", lineText(menuAt(0, 1000), "m_value") === "6:30 AM", String(lineText(menuAt(0, 1000), "m_value")));
  check("then Start/Pause, which opens it", lineText(menuAt(0, 3000), "m_value") === "Start: open", String(lineText(menuAt(0, 3000), "m_value")));
  check("on Alarm on/off, Start/Pause switches it", lineText(menuAt(1, 3000), "m_value") === "Start: switch");
  const blue = menuAt(2, 3000).find((e) => (e as { text?: string }).text === "Start") as { color?: string } | undefined;
  check("the control's name in button blue", blue?.color === BUTTON_BLUE);
  check("then the value again", lineText(menuAt(0, 5500), "m_value") === "6:30 AM");
});

test("countdowns follow their word by one space, worked out from its width", () => {
  const snoozing = frontOf(view({ kind: "snooze", ring, until: ring + 9 * MINUTE }));
  const count = snoozing.find((e) => e.id === "s_count") as { x?: number } | undefined;
  check("after \"Snooze\"", count?.x === 1 + advance("Snooze "), String(count?.x));
  const winding = frontOf(view(day, (st) => { st.mode = "wind"; st.wind = { start: 0, end: 600_000 }; }));
  const bed = winding.find((e) => e.id === "s_count") as { x?: number } | undefined;
  check("after \"Bed in\"", bed?.x === 1 + advance("Bed in "), String(bed?.x));
});
