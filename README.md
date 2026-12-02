# Sunrise

A sunrise alarm clock for the BUSY Bar.

![The dawn sped up to 30 seconds: the light spreads up from the bottom edge and fills the display](media/dawn-preview.gif)

*The dawn sped up to 30 seconds (on the bar it takes 30 minutes), drawn from the app's own animation frames.*

![The dawn, the alarm and snooze, the night clock, Wind down, the children's mode and the back display](docs/screens.png)

Overnight Sunrise is a calm, very dim clock. In the last half hour before your alarm the whole display becomes a
wake-up light: a small deep red glow appears at its bottom edge, spreads up and out until it fills the display, and
warms through orange and gold to warm white, while the bar's own brightness climbs to full at the alarm time. Then a soft sound starts and grows if nobody
stops it. No lights to pair, no phone, no network.

## How it works

- **The night**: in the 12 hours before your alarm time, the time in large, crisp red digits drawn for this app, like
  a classic bedside clock, centred and very dim, with a small bell when the alarm is on. Turn the wheel to see it better for eight seconds:
  first the time, then the alarm in words ("Alarm 7:00 AM"). In the day the bar keeps its own brightness.
- **The dawn** (10 to 45 minutes, 30 by default): the display is the light, coming from a sun just below its bottom
  edge. A small deep red glow spreads up and out as a widening dome until it fills the display (about two thirds of
  the way to the alarm), then warms through orange, amber and gold to warm white; 24 stages joined by 8-second
  cross-fades, placed where the light changes so each step changes it about equally (measured by the art tool). Soft ripples of light flow out from the sun every four seconds and faint rays fan slowly across, so
  the light can be seen pouring in; they calm as it comes to full. It never flickers. The bar's own
  brightness rises with it in 26 even steps, from the night level to full. The time sits small in the bottom left,
  in a colour that reads against the light.
- **The alarm**: at the alarm time the light is full and warm white, and a swell of light passes up the display.
  A short phrase of soft chimes (or
  bird calls) plays every 5 seconds, a step louder every 45 seconds. Press Start/Pause or turn the wheel to snooze
  (9 minutes unless set otherwise), so a fumble never silences it for good; press OK or Back to stop. While it is
  snoozed, Start/Pause or a turn of the wheel shows the time for a few seconds, and OK or Back stops it. Unanswered,
  it stops by itself after 30 minutes, and however often it is snoozed, two hours after its time. The alarm comes
  before anything else: it closes the menu, Wind down or the demo if one is open.
- **Wind down**: the light in reverse, from warm white down through orange, drawing back into the bottom edge as a
  dim deep red ember with its ripples flowing inward, with "Bed in" and the minutes left and the brightness falling
  with it; then a low chime and the night clock. As it starts, turn the wheel to choose 10 to 30 minutes (the
  setting's length to begin with) and press Start/Pause.
- **Demo**: a whole night in about a minute, to see how Sunrise works: the night clock, the dawn sped up with the
  time running through it, the alarm ringing with one phrase of its sound, a snooze and "Good morning" (in children's
  mode, the moon and "OK to get up!"). Any press ends it.
- **Children's mode** ("OK to get up"): a moon and stars instead of digits at night; a touch shows "Not yet" and a
  star for every hour still to sleep; the same light at dawn; at the wake time a green "OK to get up!" with one soft phrase,
  no ringing, and a touch shows the time beside it. The menu opens only when OK is held, and Back does nothing, so a
  child cannot leave; a grown-up holds Back, which the bar itself takes to leave any app.

## Controls

| Control | On the clock | While it rings |
|---|---|---|
| Turn the wheel | Light up and show the time | Snooze |
| OK (press the wheel) | The menu: Alarm time, Alarm on/off, Wind down, Demo | Stop |
| Start/Pause | Alarm on or off | Snooze |
| Back | Leave (with the alarm on, a card asks for a second Back: a closed app cannot wake you) | Stop |

In the menu, Start/Pause or OK opens the item chosen and Back goes back to the clock. On the alarm setting, turn the
wheel to change the time; Start/Pause or OK saves it and switches the alarm on, and Back cancels. Wind down works the
same way: turn for its length, Start/Pause or OK begins it. A press held a moment longer counts as a press; the one
hold is a child's: hold OK for the parents' menu. On the front display a control's name is drawn in blue ("Start:
save", "OK: stop"); the back display lists what each control does on the screen showing ("START: ALARM ON", "BACK:
LEAVE").

The first time Sunrise opens, three short cards each show one control, with a picture of its button beside the words
(a child's Sunrise has two: hold OK for the parents' menu, then what the child will see). Each press moves on to the
next card and does nothing else; Back puts them away. With Show tips on Always they come back at every launch.

## Good to know

- **Keep the app open overnight.** Apps on the BUSY Bar run only in the foreground; the alarm rings only while
  Sunrise is on the display.
- **Brightness.** With "Dawn brightness" on (the default), the app holds the display low in the night
  hours (a look at the time lifts it gently, never to full), raises it through the dawn, and gives the bar its own
  brightness back when you leave with Back. With it off, a dark veil over the light thins out through the dawn
  instead, so the light still grows, within the bar's own brightness. If the app is
  ever closed another way (a long press of Back, or a BUSY session on firmware 1.4.1 and earlier, which closes the
  app), the bar stays at the app's level until Sunrise is opened again, and it gives the bar's own level back first
  thing; switch the setting off to leave brightness alone, and only the colours change.
- **A BUSY session.** Firmware 1.5.1 keeps the app open during a BUSY session but gives the display to the session
  and refuses the app's drawing. Sunrise then hands the bar its own brightness back, keeps time and rings as usual
  (by sound), and shows its screen again when the session ends. The tests check this against a stand-in that refuses
  the app's drawing as firmware 1.5.1 does.
- **Volume.** The wake sound plays at the bar's volume. If the volume is 0, the back display says the alarm will be
  light only.
- Sunrise works offline, needs no account and sends nothing anywhere.

## Settings

Who sleeps (adult, the default, or child), Dawn length (10 to 45 minutes), Alarm days (daily, weekdays, weekends), Snooze
minutes, Wake sound (chimes, birdsong, silent: light only), Night display (off until you turn the wheel or press a
button, lowest, low, medium), Dawn brightness, Wind down (its usual length, 10 to 30 minutes), Wheel step (the minutes one click moves
the alarm time), 24-hour clock, Show tips (once or always). All can be changed on the bar or in its web page; a running Sunrise picks changes up
within five seconds.

## Building and testing

Made with the BUSY Bar app template (`busy-cli`, `@busy-app/busy-lib`) and Node 24. Emulator-tested on firmware 1.5.1
and 1.4.1 (BUSY Bar Emulator); not tested on a physical BUSY Bar.

```sh
npm install
npm run typecheck
npm test               # the app's rules, with no bar: tests/*.test.ts on node:test
npm run build          # dist/io.github.deepshift-dev.sunrise.tgz
```

## How it is built

The app works out where the night stands from the time alone, every second and on every control, so a restart, a
clock that jumps or an app opened in the middle of the dawn all land on the right screen. The rules are pure
functions with no BUSY Bar imports, which is what lets the tests in `tests/` run them under plain Node.

```
src/main.ts      wiring only: the tick, the controls and drawing, each handed to the modules below
src/model.ts     what the app knows: the settings, the alarm, the last answer to a ring, what is open
src/course.ts    what happens by itself each second: the alarm ringing, growing and stopping, cards closing
src/actions.ts   what a control asks for: snooze, stop, set the alarm, start Wind down or the demo
src/demo.ts      the demo: a whole night in about a minute, stage by stage from the time since it began
src/plan.ts      the rules: which phase the night is in (clock, child's night, dawn, ringing, snooze, morning),
                 night hours, how loud the alarm is, how a ring is snoozed, stopped or set aside
src/state.ts     what is open (menu, alarm setting, Wind down, the demo) and what sits on top (cards, a look, hints);
                 the alarm taking over open screens
src/input.ts     the controls: one handler for each screen
src/frames.ts    what each display shows, which picture plays and how bright: pure functions of one moment
src/views.ts     the elements themselves: text, countdowns, the back display's layout
src/buttons.ts   the pictures of the bar's buttons on the tip cards, and a control's name in blue, as in every app
src/scene.ts     which animation section plays and when the next is named (await_previous_end), so the
                 firmware joins them on the frame
src/light.ts     the display's brightness: kept before the first change, changed rarely, always given back
src/screen.ts    one draw request in flight, only changed elements sent; a screen changes in one request (what is gone
                 is moved off the display in it, then cleared), so old and new never show together; a refused
                 frame is sent again every 2 s
src/clock.ts     alarm times, days, 12/24-hour text;   src/config.ts  the settings;   src/store.ts  saved data
src/bar.ts       reads the settings and the volume while the app runs, reporting a failure once
src/sound.ts     the sounds;   src/skew.ts  the bar's clock against the app's;   src/timer.ts  a self-forgetting timer
src/art.ts, src/clips.ts, src/digits.ts   written by the tools below: animation sections, sound lengths, digits
shared/device.ts the app's own small client for the bar's API (see Memory);   shared/settings.ts  reads the settings
```

### Memory

The device library's client (`new BusyBar()` from `@busy-app/busy-lib`) loads all of the bar's API calls and a
general request layer, about 27 KiB of code held for the whole run. `shared/device.ts` makes only the nine calls
Sunrise uses (draw, clear, settings, play and stop a sound, volume, brightness read and set, the bar's time) under the
library's method names, so the rest of the app reads the same; the library is kept for its types. The highest heap
use fell from 122 KiB to 75 KiB, and with everything added since (the demo, the blue button words, the screen swap) it
peaks at about 88 KiB (firmware 1.5.1 and 1.4.1, across a first launch, every screen, a ring, snooze and stop, the
demo and Wind down), so the app asks for the bar's default heap of 128 KiB (`heap_size_kib` in its manifest).

## How the art and sounds are made

Everything is drawn and computed by the app's own tools, from code, with nothing borrowed:

- `tools/make_art.py`: the light at every moment of the dawn and of Wind down (its colour, how far it has spread,
  its ripples and rays) and a child's night with a moon, packed into `src/animations/*.anim` with the BUSY Bar
  firmware's own encoder; it also writes `src/art.ts`, including the light behind the time at each stage. It
  measures how much the light changes along the dawn and places the 24 stages so each step changes it about
  equally; the slow motion is drawn at 6.25 pictures a second and opaque frames are stored as 3-byte colour, which
  keeps all the animations under 5 MB. Deterministic. Needs Python 3 with Pillow (`pip install pillow`) and
  `scripts/seq2anim.py` from the firmware repository (github.com/busy-app/busybar-firmware): point
  `BUSY_FIRMWARE_SCRIPTS` at that folder. `--sheets <folder>` writes contact sheets to look at without a bar.
- `tools/make_digits.py`: the night clock's digits, 14 pixels tall, drawn as strokes and kept crisp (each pixel lit
  fully or not at all), into `src/digits.ts`; the app colours them red and sends each digit as a small picture
  (`xpmbitmap`).
- `tools/make_sounds.py`: every `.snd` in `src/sounds`, computed from sine waves, and `src/clips.ts`.
- `tools/make_icon.py`: the menu icons, the sun rising over the sea (8x8 in colour, 11x11 in one grey), written to
  `src/appmeta`.
- `tools/text_width.py`: the width in pixels of a text in any of the bar's fonts, used to lay out every screen.

Letter widths are measured from the BUSY Bar's built-in fonts (SIL Open Font License 1.1, based on Ark Pixel Font,
© 2021 TakWolf, © 2024-2026 Flipper FZCO).

## Support

Questions, bugs and ideas are welcome: open an issue in this repository on GitHub.

## Licence

MIT.
