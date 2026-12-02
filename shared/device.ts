// The app's client for the BUSY Bar it runs on: only the calls Sunrise makes, under the device library's names, so
// the rest of the app reads as if it used the library.
//
// Why: the library's client (`new BusyBar()` from @busy-app/busy-lib) loads every one of the bar's API calls and a
// general request layer, about 27 KiB of code held in memory the whole time the app runs. Without it Sunrise fits
// the bar's default 128 KiB heap with room to spare (README, "Memory").
//
// The requests are the ones the library sends. The library also asks the bar for its API version first and sends it
// back in an X-API-Sem-Ver header; the bar takes requests without it (checked on firmware 1.4.1 and 1.3.1). The
// library's types still describe the requests and answers, so they are checked as before. No timeout is set: the
// runtime's fetch gives up by itself after 5 seconds without an answer.
import type {
  AppSettingsDocument,
  AppsSettingsGetParams,
  AudioPlayParams,
  AudioVolumeInfo,
  DisplayBrightnessInfo,
  DisplayBrightnessParams,
  DisplayClearParams,
  DisplayDrawParams,
  TimestampInfo,
} from "@busy-app/busy-lib";

/** The bar's HTTP API: the bar the app runs on, unless the app was built for another (`busy-cli build --addr`). */
const API = `${/^https?:\/\//i.test(__BUSY_ADDR__) ? "" : "http://"}${__BUSY_ADDR__.trim().replace(/\/+$/, "")}/api`;

/** What the bar said was wrong, from an answer like {"error":"..."}; null when it said nothing readable. */
function complaint(text: string): string | null {
  try {
    const said: unknown = JSON.parse(text);
    if (said !== null && typeof said === "object") {
      const { error, message } = said as { error?: unknown; message?: unknown };
      if (typeof error === "string") return error;
      if (typeof message === "string") return message;
    }
    return null;
  } catch {
    return text === "" ? null : text;
  }
}

/** A request the bar answered with other than 2xx: its words, and the status (409: the displays are held). */
export class BarError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** Sends one request and gives the answer's text; an answer other than 2xx is thrown as a BarError. */
async function send(method: "GET" | "POST" | "DELETE", path: string, body?: object): Promise<string> {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(body);
  }
  const res = await fetch(`${API}${path}`, init);
  const text = await res.text();
  if (!res.ok) throw new BarError(`${method} ${path}: ${complaint(text) ?? `HTTP ${res.status}`}`, res.status);
  return text;
}

export const device = {
  /** Draws elements (an element drawn again under its id replaces it). Priority 50 unless given, as in the library. */
  async DisplayDraw(params: DisplayDrawParams): Promise<void> {
    await send("POST", "/display/draw", { ...params, priority: params.priority ?? 50 });
  },

  /** Takes away the app's elements: the ones named, or all of them. */
  async DisplayClear(params: DisplayClearParams = {}): Promise<void> {
    await send("DELETE", "/display/draw", params);
  },

  /** The app's settings: every field's saved value, or its default while nothing is saved. */
  async AppsSettingsGet(params: AppsSettingsGetParams): Promise<AppSettingsDocument> {
    return JSON.parse(await send("GET", `/apps/settings?app_id=${encodeURIComponent(params.app_id)}`)) as AppSettingsDocument;
  },

  /** Plays a sound: one of the app's own (`path`) or one of the bar's (`stock_path`). */
  async AudioPlay(params: AudioPlayParams): Promise<void> {
    const sound = "path" in params ? { path: params.path } : { stock_path: params.stock_path };
    await send("POST", "/audio/play", { application_name: params.application_name, ...sound });
  },

  /** Stops the sound that plays. The bar refuses this when none does. */
  async AudioStop(): Promise<void> {
    await send("DELETE", "/audio/play");
  },

  /** The bar's volume, 0 to 100. */
  async AudioVolumeGet(): Promise<AudioVolumeInfo> {
    return JSON.parse(await send("GET", "/audio/volume")) as AudioVolumeInfo;
  },

  /** The display's brightness: a number from 0 to 100 as text, or "auto". */
  async DisplayBrightnessGet(): Promise<DisplayBrightnessInfo> {
    return JSON.parse(await send("GET", "/display/brightness")) as DisplayBrightnessInfo;
  },

  /** Sets the display's brightness (both displays and the status lights): 0 to 100, or "auto". */
  async DisplayBrightnessSet(params: DisplayBrightnessParams): Promise<void> {
    const value = params.value === "auto" ? "auto" : String(Math.max(0, Math.min(100, Math.round(params.value))));
    await send("POST", `/display/brightness?value=${value}`);
  },

  /** The bar's clock: an ISO time with its offset, to the second. */
  async TimeGet(): Promise<TimestampInfo> {
    return JSON.parse(await send("GET", "/time")) as TimestampInfo;
  },
};
