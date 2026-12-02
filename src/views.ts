// What the displays show. Every screen is a list of elements; src/screen.ts sends only the ones that changed.
//
// Front display: 72x16. Small capitals are 5 px tall and start 2 px below an element's y; extra_large digits are
// 10 px tall and start 2 px below y; a top-aligned countdown's digits start on the same row as small text. Words
// over the light (the dawn, the alarm, Wind down) take a colour that reads against the light behind them.
import { advance, buttonLine, buttonPicture, type Button } from "./buttons.ts";
import { timeParts, timeText } from "./clock.ts";
import { DIGIT_HEIGHT, GLYPHS } from "./digits.ts";
import type { Element } from "./screen.ts";

const WHITE = "#FFFFFFFF";
const DISPLAY_WIDTH = 72;
const DISPLAY_HEIGHT = 16;
/** The night clock's red, like a classic bedside clock and the kindest light to sleep by, and its quieter companion. */
const RED: Rgb = [255, 36, 20];
const RED_SOFT: Rgb = [186, 30, 18];
/** Over a dim light, words are a pale version of it; over a bright one, a deep brown that reads on warm white. */
const PALE: Rgb = [255, 230, 205];
const PALE_SHARE = 0.62;
const DEEP_SHARE = 0.2;
/** The light's brightness (0 to 255) above which words over it turn dark. */
const BRIGHT_LIGHT = 105;
const PLATE_GREEN = "#1A9A44FF";
/** The green "OK to get up!" plate fills the left of the display; the time can show in the rest. */
const PLATE_WIDTH = 42;
const SOFT = "#B8C4D8FF";
const ACCENT = "#FFC060FF";

type Rgb = readonly [number, number, number];

/** Two hex digits for a colour channel, 0 to 255. */
function hex2(value: number): string {
  const text = Math.round(Math.max(0, Math.min(255, value))).toString(16).toUpperCase();
  return text.length < 2 ? `0${text}` : text;
}

/** A colour at a share of its brightness: dims the night clock when the app may not set the display's brightness. */
function lit(rgb: Rgb, share: number): string {
  return `#${hex2(rgb[0] * share)}${hex2(rgb[1] * share)}${hex2(rgb[2] * share)}FF`;
}

type Align = "top_left" | "top_mid" | "top_right" | "bottom_left" | "bottom_right" | "center";

function text(id: string, value: string, font: "tiny" | "small" | "bold" | "extra_large", color: string, x: number, y: number, align: Align = "top_left"): Element {
  return { id, type: "text", text: value, font, color, x, y, align, z_index: 2 };
}

/** Small text on the top line (capitals on rows 1 to 5) and on the bottom line (rows 10 to 14): 1 px from the edges. */
const TOP = -1;
const BOTTOM = 8;
/** Lines start 1 px from the left edge. */
const LEFT = 1;

// ---------------------------------------------------------------- the clock

export interface ClockView {
  /** Minutes past midnight now. */
  now: number;
  hour24: boolean;
  alarmOn: boolean;
  alarm: number;
  /** How bright the clock is, 0 to 1 (1 while someone looks, or when the bar's brightness does the dimming). */
  share: number;
  /** Show the alarm in words instead of the time: the second half of a look. */
  alarmPage: boolean;
}

/** The gap between the big digits, and between them and AM or PM. */
const DIGIT_GAP = 1;
const HALF_GAP = 2;
/** AM and PM are this wide in the small font. */
const HALF_WIDTH = 10;
/** The bell that says the alarm is on: 5x5, top right. */
const BELL = ["..#..", ".###.", ".###.", "#####", "..#.."];
const BELL_X = 66;

function hex6(rgb: Rgb, share: number): string {
  return lit(rgb, share).slice(0, 7);
}

/** A picture element from rows of "." (nothing) and 1 to 3 (light), in one colour at three strengths. */
function picture(id: string, rows: readonly string[], rgb: Rgb, share: number, x: number, y: number): Element {
  const data = [
    "! XPM2",
    `${rows[0].length} ${rows.length} 4 1`,
    ". c none",
    `1 c ${hex6(rgb, share / 3)}`,
    `2 c ${hex6(rgb, (share * 2) / 3)}`,
    `3 c ${hex6(rgb, share)}`,
    ...rows,
  ].join("\n");
  return { id, type: "xpmbitmap", data, x, y, align: "top_left", z_index: 2 };
}

function glyphOf(char: string): readonly string[] {
  return GLYPHS[char] ?? GLYPHS["0"];
}

/** How wide a time is in the big digits. */
function bigWidth(digits: string): number {
  let width = 0;
  for (const char of digits) width += glyphOf(char)[0].length + DIGIT_GAP;
  return width - DIGIT_GAP;
}

/** The time in the app's own big, soft digits (tools/make_digits.py), centred with AM or PM beside it. */
export function clockFront(v: ClockView): Element[] {
  if (v.alarmPage) {
    return [
      text("c_label", "Alarm", "small", lit(RED_SOFT, v.share), 36, TOP, "top_mid"),
      text("c_alarm", v.alarmOn ? timeText(v.alarm, v.hour24) : "off", "bold", lit(RED, v.share), 36, 6, "top_mid"),
    ];
  }
  const { digits, half } = timeParts(v.now, v.hour24);
  const width = bigWidth(digits) + (half === "" ? 0 : HALF_GAP + HALF_WIDTH);
  let x = Math.round((DISPLAY_WIDTH - width) / 2);
  const frame: Element[] = [];
  // One picture per place, so a minute that changes one digit sends one small picture.
  for (let i = 0; i < digits.length; i += 1) {
    const rows = glyphOf(digits[i]);
    frame.push(picture(`c_d${i}`, rows, RED, v.share, x, (DISPLAY_HEIGHT - DIGIT_HEIGHT) / 2));
    x += rows[0].length + DIGIT_GAP;
  }
  if (half !== "") frame.push(text("c_half", half, "small", lit(RED_SOFT, v.share), x - DIGIT_GAP + HALF_GAP, TOP));
  if (v.alarmOn) frame.push(picture("c_bell", BELL.map((row) => row.replace(/#/g, "3")), RED_SOFT, v.share, BELL_X, 1));
  return frame;
}

/**
 * A dark display (Night display "Off"). Not an empty one: a display with no element at all can show the bar's own
 * bright "Loading..." screen, so it gets one black pixel.
 */
export function darkFront(): Element[] {
  return [{ id: "c_dark", type: "rectangle", x: 0, y: 0, width: 1, height: 1, fill: "solid", fill_colors: ["#000000FF"], border_width: 0, align: "top_left" }];
}

// ---------------------------------------------------------------- cards and the menu

/** Wind down's length, chosen as it starts: "Wind down" and "Start: begin" take turns above the minutes. */
export function windPickFront(minutes: number, hint: boolean): Element[] {
  return [
    ...(hint ? buttonLine("w_top", "Start: begin", ACCENT, 1, TOP) : [text("w_top", "Wind down", "small", SOFT, 1, TOP)]),
    text("w_len", `${minutes} min`, "bold", WHITE, 1, 6),
  ];
}

/** A card: two lines, every control's name on them in button blue ("Back again: leave"). */
export function card(top: string, bottom: string, bottomColor = ACCENT): Element[] {
  const frame = buttonLine("k_top", top, WHITE, 1, TOP);
  return bottom === "" ? frame : frame.concat(buttonLine("k_bottom", bottom, bottomColor, 1, BOTTOM));
}

/** A card whose words name no control even where they say "OK" (a child's "OK at wake time" is the screen's name). */
function noteCard(top: string, bottom: string): Element[] {
  return [text("k_top", top, "small", WHITE, 1, TOP), text("k_bottom", bottom, "small", ACCENT, 1, BOTTOM)];
}

export interface MenuView {
  item: number;
  count: number;
  title: string;
  value: string;
  /** Which control opens the item ("Start: open"), shown in turns with the value; null while the value shows. */
  hint: string | null;
}

export function menuFront(v: MenuView): Element[] {
  return [
    text("m_title", v.title, "small", WHITE, 1, TOP),
    text("m_count", `${v.item + 1}/${v.count}`, "tiny", "#7080A0FF", 71, 0, "top_right"),
    ...(v.hint === null ? [text("m_value", v.value, "small", ACCENT, LEFT, BOTTOM)] : buttonLine("m_value", v.hint, ACCENT, LEFT, BOTTOM)),
  ];
}

/** Setting the alarm: the time in bold, and what the press does. */
export function editorFront(minutes: number, hour24: boolean, hint: boolean): Element[] {
  return [
    ...(hint ? buttonLine("e_top", "Start: save", ACCENT, 1, TOP) : [text("e_top", "Set alarm", "small", SOFT, 1, TOP)]),
    text("e_time", timeText(minutes, hour24), "bold", WHITE, 1, 6),
  ];
}

/** "Not yet", and a star for every hour still to sleep. */
export function notYetFront(stars: number): Element[] {
  return [
    text("n_top", "Not yet", "small", SOFT, 36, TOP, "top_mid"),
    { id: "n_stars", type: "animation", path: "animations/stars.anim", section: `n${stars}`, loop: true, x: 0, y: 10, align: "top_left", z_index: 2 },
  ];
}

// ---------------------------------------------------------------- over the light

/** A colour for words that reads over light of this colour: pale over a dim glow, deep brown over a bright one. */
export function wordsOver(light: Rgb): string {
  const brightness = 0.3 * light[0] + 0.59 * light[1] + 0.11 * light[2];
  if (brightness > BRIGHT_LIGHT) return lit(light, DEEP_SHARE);
  return lit([light[0] + (PALE[0] - light[0]) * PALE_SHARE, light[1] + (PALE[1] - light[1]) * PALE_SHARE, light[2] + (PALE[2] - light[2]) * PALE_SHARE], 1);
}

/** Words at the bottom left, over the light; a control's name on them in button blue ("OK: stop"). */
export function lowLine(value: string, color: string): Element[] {
  return buttonLine("s_low", value, color, LEFT, BOTTOM);
}

/** Words at the top left, over the light. */
export function topLine(value: string, color: string): Element {
  return text("s_top", value, "small", color, LEFT, TOP);
}

/**
 * A clock the bar counts down by itself (in seconds since 1970), one space after a word on the top or bottom line
 * ("Snooze 08:58", "Bed in 19:53"): placed from the word's own width, so it follows the word whatever its letters.
 */
export function countdown(id: string, untilSeconds: number, after: string, top: boolean, color: string): Element {
  const x = LEFT + advance(`${after} `);
  return {
    id,
    type: "countdown",
    timestamp: String(untilSeconds),
    direction: "time_left",
    show_hours: "when_non_zero",
    color,
    x,
    y: top ? TOP : BOTTOM,
    align: "top_left",
    z_index: 2,
  };
}

/**
 * Black over everything at `alpha` (0 to 1): how the dawn and Wind down dim when the app may not set the display's
 * brightness. Changing it does not restart the animation under it.
 */
export function dimmer(alpha: number): Element {
  return { id: "dim", type: "rectangle", x: 0, y: 0, width: DISPLAY_WIDTH, height: DISPLAY_HEIGHT, fill: "solid", fill_colors: [`#000000${hex2(alpha * 255)}`], border_width: 0, align: "top_left", z_index: 5 };
}

/** A child's wake time: a green plate on the left with "OK to" in bold (rows 1 to 7) over "get up!". */
export function okFront(): Element[] {
  return [
    { id: "o_plate", type: "rectangle", x: 0, y: 0, width: PLATE_WIDTH, height: DISPLAY_HEIGHT, fill: "solid", fill_colors: [PLATE_GREEN], border_width: 0, align: "top_left", z_index: 1 },
    text("o_top", "OK to", "bold", WHITE, PLATE_WIDTH / 2, TOP, "top_mid"),
    text("o_bottom", "get up!", "small", WHITE, PLATE_WIDTH / 2, BOTTOM, "top_mid"),
  ];
}

/** The middle of the 30 px beside the green plate, where the time shows when touched. */
const BESIDE_PLATE_MID = (PLATE_WIDTH + DISPLAY_WIDTH) / 2;
/** One line of small capitals in the middle of the display (rows 5 to 9). */
const MIDDLE = 3;

/** The time beside the green plate, over the morning light: the digits, and AM or PM under them. */
export function okTime(digits: string, half: string, color: string): Element[] {
  if (half === "") return [text("o_time", digits, "small", color, BESIDE_PLATE_MID, MIDDLE, "top_mid")];
  return [text("o_time", digits, "small", color, BESIDE_PLATE_MID, TOP, "top_mid"), text("o_half", half, "small", color, BESIDE_PLATE_MID, BOTTOM, "top_mid")];
}

// ---------------------------------------------------------------- the first launch

/** A first-launch tip: the button it teaches (null for a card that only tells), the control, and what it does. */
export interface Tip {
  readonly button: Button | null;
  readonly control: string;
  readonly effect: string;
}

const TIPS: readonly Tip[] = [
  { button: "ok", control: "Press OK", effect: "for the menu" },
  { button: "start", control: "Press Start", effect: "alarm on or off" },
  { button: "turn", control: "Turn the wheel", effect: "to see the time" },
];
const CHILD_TIPS: readonly Tip[] = [
  { button: "hold", control: "Hold OK", effect: "parents' menu" },
  // What the child will see: it teaches no control, so it has no picture and uses the whole width.
  { button: null, control: "At night: stars", effect: "OK at wake time" },
];

/** The words of a card with a button picture start here, right of the picture's 12x16 corner. */
export const TIP_TEXT_X = 15;

export function tipsOf(child: boolean): readonly Tip[] {
  return child ? CHILD_TIPS : TIPS;
}

export function hintCount(child: boolean): number {
  return tipsOf(child).length;
}

/**
 * A tip card: the button's picture in the corner and the words beside it, in the same colours as every other card.
 * The words are never dimmed by colour (the bar's brightness does that at night), so the picture is not either.
 */
export function hintFront(n: number, child: boolean): Element[] {
  const tip = tipsOf(child)[n] ?? TIPS[0];
  if (tip.button === null) return noteCard(tip.control, tip.effect);
  return [buttonPicture(tip.button), ...buttonLine("k_top", tip.control, WHITE, TIP_TEXT_X, TOP), ...buttonLine("k_bottom", tip.effect, ACCENT, TIP_TEXT_X, BOTTOM)];
}

// ---------------------------------------------------------------- the back display

/** The back display's fonts: never tiny, which reads poorly there (BUSY's design guidelines). */
type BackFont = "small" | "bold" | "large";

function back(id: string, value: string, font: BackFont, color: string, x: number, y: number, align: Align = "top_left"): Element {
  return { id, type: "text", display: "back", text: value, font, color, x, y, align };
}

export interface BackView {
  now: number;
  hour24: boolean;
  /** "Alarm 6:30 AM", "Alarm off", "OK to get up at 7:00 AM". */
  headline: string;
  /** "Sunrise from 6:00 AM", "Snoozed until 6:48 AM", ... */
  detail: string;
  /** The controls of the screen showing, [control, what it does]: up to five rows, "START: ALARM ON". */
  controls: readonly (readonly [string, string])[];
  /** 0 to 1: grey levels are lower at night. */
  share: number;
}

/** The rule under the alarm's lines, and the control rows under it: small capitals sit 2 px below a row's y. */
const RULE_Y = 38;
const ROWS_Y = 40;
const MAX_ROWS = 5;

/** One row of the controls, in the help-line words every BUSY Bar app uses: "START: ALARM ON". */
export function controlRow(control: string, does: string): string {
  return `${control}: ${does}`.toUpperCase();
}

/** The back display's grey levels never fall below this, so its words stay readable at night. */
const BACK_FLOOR = 0x30;
/** At night the greys come down to this share of their daytime level (and no lower than the floor). */
const BACK_NIGHT = 0.35;

export function backOf(v: BackView): Element[] {
  const grey = (level: number): string => `#FFFFFF${hex2(Math.max(BACK_FLOOR, level * (BACK_NIGHT + (1 - BACK_NIGHT) * v.share)))}`;
  const frame: Element[] = [
    back("b_title", "SUNRISE", "small", grey(0x70), 4, 2),
    // The time sits right-aligned against the status bar.
    back("b_time", timeText(v.now, v.hour24), "small", grey(0xB0), 146, 2, "top_right"),
    back("b_head", v.headline, "bold", grey(0xFF), 4, 12),
    back("b_detail", v.detail, "small", grey(0xB0), 4, 27),
    { id: "b_rule", type: "rectangle", display: "back", x: 4, y: RULE_Y, width: 140, height: 1, fill: "solid", fill_colors: [grey(0x50)], border_width: 0, align: "top_left" },
  ];
  // Four rows sit 9 px apart; a fifth (a child's screen) brings them to 8, still clear of the bottom edge.
  const rows = v.controls.slice(0, MAX_ROWS);
  const gap = rows.length > 4 ? 8 : 9;
  rows.forEach(([control, does], i) => {
    frame.push(back(`b_c${i}`, controlRow(control, does), "small", grey(0xD0), 4, ROWS_Y + i * gap));
  });
  return frame;
}
