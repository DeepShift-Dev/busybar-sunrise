// The app's one way to the displays. It keeps a single request in flight, sends only the elements that changed,
// and takes away the ones a new frame no longer has.
//
// A screen changes in one draw request: the new and changed elements, and every element the new frame no longer has
// moved off the display (x OFF_X) under its own id. The bar applies a request at once, so the next picture it shows
// is the new screen alone, never old and new words together. The moved elements are then cleared, which shows
// nothing. (The bar cannot remove an element inside a draw; changing its type under the same id is refused.)
//
// A request can be refused: firmware 1.5.1 answers 409 ("not drawn / not cleared due to low priority") to the
// app's draws and clears while a BUSY session or another screen of higher priority holds the displays. Nothing
// breaks then: the newest frame is kept and sent again, whole and after a clear, every RETRY_MS until the displays
// are the app's again, and `onHeld` says when they are taken and when they come back (the app gives the bar its own
// brightness back meanwhile).
import type { DisplayClearParams, DisplayDrawParams } from "@busy-app/busy-lib";
import { createTimer } from "./timer.ts";

export type Element = NonNullable<DisplayDrawParams["elements"]>[number];

/** The two calls the screen makes (the app's device client in shared/device.ts; a stand-in in the tests). */
export interface Displays {
  DisplayDraw(params: DisplayDrawParams): Promise<void>;
  DisplayClear(params?: DisplayClearParams): Promise<void>;
}

export interface Screen {
  /**
   * Shows this frame. Frames asked for while one is being sent are skipped, except the newest.
   * With `led`, the status lights blink in that color (#RRGGBBAA) as the frame goes out.
   */
  show(frame: Element[], led?: string): void;
  /** Forgets what is on the displays: the next frame clears them and is sent whole. */
  reset(): void;
  /** Stops sending. */
  close(): void;
}

/** The app's draws, at the ordinary priority for an app's screen (a BUSY session's is higher). */
const PRIORITY = 50;

/** How long to wait before sending a refused frame again. */
export const RETRY_MS = 2000;

/** Where an element that a new frame no longer has goes, in the same request as the new frame: off the display. */
export const OFF_X = -1000;
/** At most this many elements in one draw request: a big request can run a 128 KiB app out of memory. */
export const MAX_ELEMENTS = 20;

/** The bar's answer when a screen of higher priority holds the displays: expected, so not reported. */
const HELD_STATUS = 409;

function heldAnswer(err: unknown): boolean {
  return err !== null && typeof err === "object" && (err as { status?: unknown }).status === HELD_STATUS;
}

export function createScreen(
  app: string,
  displays: Displays,
  report: (err: unknown) => void,
  onHeld: (held: boolean) => void = () => undefined,
): Screen {
  /** What the displays show, as far as the app knows: element id to the JSON last sent. */
  let shown = new Map<string, string>();
  let wanted: Element[] | null = null;
  let busy = false;
  let closed = false;
  let clearFirst = false;
  let blink: string | undefined;
  /** Goes up with every reset(): a request that was on its way when the displays were cleared may well fail. */
  let resets = 0;
  /** True from a failed request until one goes through: only the first failure of a run is reported. */
  let failing = false;
  /** True while a screen of higher priority holds the displays. */
  let held = false;
  const retry = createTimer();

  function setHeld(next: boolean): void {
    if (held === next) return;
    held = next;
    onHeld(next);
  }

  async function send(frame: Element[]): Promise<void> {
    if (clearFirst) {
      shown = new Map();
      await displays.DisplayClear({ application_name: app });
      clearFirst = false;
    }
    const next = new Map<string, string>();
    const changed: Element[] = [];
    for (const element of frame) {
      const json = JSON.stringify(element);
      next.set(element.id, json);
      if (shown.get(element.id) !== json) changed.push(element);
    }
    const gone: string[] = [];
    shown.forEach((_json, id) => {
      if (!next.has(id)) gone.push(id);
    });
    // The swap: the gone elements, as last drawn, moved off the display in the same request as the new ones. They go
    // first, so if the frame needs more than one request the old screen is gone at once and the new one completes a
    // request later, which reads far better than old and new together.
    let elements: Element[] = [];
    for (const id of gone) elements.push({ ...(JSON.parse(shown.get(id) ?? "{}") as Element), x: OFF_X });
    elements = elements.concat(changed);
    const led = blink;
    blink = undefined;
    // The blink rides on a draw: send one even when no element changed.
    if (led !== undefined && elements.length === 0 && frame.length > 0) elements = [frame[0]];
    for (let at = 0; at < elements.length; at += MAX_ELEMENTS) {
      const part = elements.slice(at, at + MAX_ELEMENTS);
      if (at === 0 && led !== undefined) {
        await displays.DisplayDraw({ application_name: app, priority: PRIORITY, led_notification_color: led, elements: part });
      } else await displays.DisplayDraw({ application_name: app, priority: PRIORITY, elements: part });
    }
    // Off the display already, so clearing them shows nothing.
    if (gone.length > 0) await displays.DisplayClear({ application_name: app, element_ids: gone });
    shown = next;
  }

  async function pump(): Promise<void> {
    if (busy || retry.pending()) return;
    busy = true;
    while (wanted !== null && !closed) {
      const frame = wanted;
      wanted = null;
      const began = resets;
      try {
        await send(frame);
        failing = false;
        setHeld(false);
      } catch (err) {
        // The displays are in an unknown state now: start clean with the newest frame.
        clearFirst = true;
        if (wanted === null) wanted = frame;
        if (closed) break;
        // Overtaken by a reset: firmware 1.3.1 takes the app's elements away on Back, and removing one of them again
        // is refused. Not worth a word, and the next frame goes at once.
        if (began !== resets) continue;
        // Otherwise try again a little later. A refusal because the displays are held is expected: not reported.
        const refused = heldAnswer(err);
        if (!failing && !refused) report(err);
        failing = true;
        retry.start(RETRY_MS, () => void pump());
        setHeld(refused);
        break;
      }
    }
    busy = false;
  }

  return {
    show(frame: Element[], led?: string): void {
      if (led !== undefined) blink = led;
      wanted = frame;
      void pump();
    },
    reset(): void {
      clearFirst = true;
      resets += 1;
    },
    close(): void {
      closed = true;
      retry.cancel();
    },
  };
}
