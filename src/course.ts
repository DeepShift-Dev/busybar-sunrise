// What happens by itself as time passes: the alarm taking over open screens, stopping on its own, its wake phrases
// growing louder, a child's good-morning phrase, and the cards, hints and screens that close themselves.
// src/main.ts runs step() every second; it returns a status-light colour when one should blink.
import { timeText } from "./clock.ts";
import { recordAnswer } from "./actions.ts";
import type { Actions } from "./input.ts";
import { phaseOf, type Model } from "./model.ts";
import { nextPhraseAt, ringEnded, ringOver, stoppedAt, wakeLevel, type Phase } from "./plan.ts";
import { demoLength, demoTimes } from "./demo.ts";
import type { Player, WakeSound } from "./sound.ts";
import { goHome, showCard, yieldToAlarm } from "./state.ts";

/** The menu, the alarm setting and the choice of Wind down's length close by themselves after this long untouched. */
const IDLE_MS = 30000;
/** The status lights blink this warm amber with each wake phrase. */
const LED_WAKE = "#FFA040FF";

export interface Course {
  /** Takes note of where the night stands when the app starts, so nothing that was already so is announced. */
  begin(now: number): void;
  step(now: number): string | undefined;
}

export function createCourse(m: Model, player: Player, actions: Actions): Course {
  const { state } = m;
  let lastKind: Phase["kind"] | null = null;
  let nextPhrase = 0;
  /** The wake sound chosen, or null for light only: the one place that asks. */
  const wakeSound = (): WakeSound | null => (m.config.sound === "off" ? null : m.config.sound);
  const sounds = (): boolean => wakeSound() !== null;

  /** The alarm's own course: stopping by itself, the wake phrases, a child's good-morning phrase. */
  const alarm = (phase: Phase, now: number): string | undefined => {
    if (phase.kind === "ring" && ringOver(phase, now)) {
      player.stop();
      recordAnswer(m, stoppedAt(phase.ring, ringEnded(phase), true));
      return undefined;
    }
    if (phase.kind !== "ring" && lastKind === "ring") player.stop();
    if (m.config.child && phase.kind === "morning" && lastKind === "dawn" && sounds()) player.play("okay");
    if (phase.kind !== "ring") return undefined;
    if (lastKind !== "ring") nextPhrase = now;
    if (now < nextPhrase) return undefined;
    nextPhrase = nextPhraseAt(now);
    const sound = wakeSound();
    if (sound !== null) player.wake(sound, wakeLevel(phase.since, now));
    return LED_WAKE;
  };

  /** Cards, hints and screens that end by themselves; the demo's sound. The status lights' blink, when one is due. */
  const timeouts = (now: number): string | undefined => {
    if (state.card !== null && now >= state.card.until) state.card = null;
    if (state.hint >= 0 && now >= state.hintUntil) actions.nextHint(true);
    if ((state.mode === "menu" || state.mode === "editor" || state.mode === "windPick") && now - state.lastInput > IDLE_MS) {
      if (state.mode === "editor" && state.editing !== m.alarm.minutes) showCard(state, "Alarm not changed", `Still ${timeText(m.alarm.minutes, m.config.hour24)}`, now);
      state.mode = "home";
    }
    if (state.mode === "wind" && state.wind !== null && now >= state.wind.end) {
      goHome(state);
      if (sounds()) player.play("night");
      showCard(state, "Lights out", "Good night", now);
    }
    if (state.mode === "demo" && state.demo !== null) {
      if (now >= state.demo.start + demoLength(m.config.child)) {
        goHome(state);
        return undefined;
      }
      // The light is full: the alarm's first phrase and blink, or a child's good-morning phrase.
      if (!state.demo.sounded && now >= state.demo.start + demoTimes(m.config.child).sunAt) {
        state.demo.sounded = true;
        if (m.config.child) {
          if (sounds()) player.play("okay");
          return undefined;
        }
        const sound = wakeSound();
        if (sound === null) return undefined;
        player.wake(sound, 2);
        return LED_WAKE;
      }
    }
    return undefined;
  };

  return {
    begin(now: number): void {
      lastKind = phaseOf(m, now).kind;
    },
    step(now: number): string | undefined {
      const phase = phaseOf(m, now);
      yieldToAlarm(state, phase, phase.kind !== lastKind);
      const led = alarm(phase, now);
      lastKind = phaseOf(m, now).kind;
      return timeouts(now) ?? led;
    },
  };
}
