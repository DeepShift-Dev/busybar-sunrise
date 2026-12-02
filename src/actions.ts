// What the controls ask for beyond what is open on the displays: answering the alarm, setting it, starting Wind
// down or the demo, ending the first-launch hints. Each changes the Model, saves what must outlive the app, and
// sounds a confirmation.
import { minutesOf, nextRing, timeParts, timeText } from "./clock.ts";
import type { Actions } from "./input.ts";
import { alarmRule, onTheSecond, phaseOf, type Model } from "./model.ts";
import { answerPastRing, morningDismissed, snoozed, stoppedAt, type Answer } from "./plan.ts";
import type { Player } from "./sound.ts";
import { STOP_HINT_MS, nextHint, openEditor, showCard } from "./state.ts";
import { markHintSeen, saveAlarm, saveAnswer } from "./store.ts";
import { hintCount } from "./views.ts";

/** Records what was done about a ring, in the Model and in storage. */
export function recordAnswer(m: Model, next: Answer): void {
  m.answer = next;
  saveAnswer(next);
}

export function createActions(m: Model, player: Player, leave: () => void): Actions {
  const { state } = m;

  /**
   * The tips are over: they are marked seen. Only the first tips ever, ending by themselves, go on to setting the
   * alarm (a grown-up's; a child's is set from the parents' menu); a press or Back leaves the clock showing.
   */
  const finishHints = (byThemselves: boolean): void => {
    state.hint = -1;
    markHintSeen();
    if (byThemselves && state.firstLaunch && !m.config.child) openEditor(state, m.alarm.minutes, true);
    state.firstLaunch = false;
  };

  /** A ring whose time has come when the alarm is set or switched on must not ring at once. */
  const answerPast = (now: number): void => {
    const past = answerPastRing(now, alarmRule(m));
    if (past !== null) recordAnswer(m, past);
  };

  return {
    snooze(): void {
      const now = Date.now();
      const phase = phaseOf(m, now);
      if (phase.kind !== "ring") return;
      player.stop();
      recordAnswer(m, snoozed(m.answer, phase.ring, onTheSecond(m, now + m.config.snooze)));
    },
    stop(): void {
      const now = Date.now();
      const phase = phaseOf(m, now);
      if (phase.kind !== "ring" && phase.kind !== "snooze") return;
      player.stop();
      recordAnswer(m, stoppedAt(phase.ring, now, false));
    },
    switchAlarm(on: boolean): void {
      const now = Date.now();
      m.alarm = { ...m.alarm, on };
      saveAlarm(m.alarm);
      if (on) answerPast(now);
      player.stop();
      // The confirmations sound even with the wake sound off: they answer a control and wake nobody.
      player.play(on ? "set" : "off");
      showCard(state, on ? "Alarm on" : "Alarm off", on ? timeText(m.alarm.minutes, m.config.hour24) : "Start: on", now);
    },
    saveAlarm(minutes: number): void {
      const now = Date.now();
      m.alarm = { on: true, minutes };
      saveAlarm(m.alarm);
      answerPast(now);
      player.play("set");
      state.mode = "home";
      const dawnStarts = nextRing(now, minutes, m.config.days) - m.config.dawn;
      // The dawn's start without AM or PM: "Sunrise from 12:45 PM" would not fit, and the line above says which.
      showCard(state, `Alarm ${timeText(minutes, m.config.hour24)}`, `Sunrise from ${timeParts(minutesOf(dawnStarts), m.config.hour24).digits}`, now);
    },
    dismissMorning(): void {
      recordAnswer(m, morningDismissed(m.answer, Date.now()));
    },
    startWind(length: number): void {
      const now = Date.now();
      state.mode = "wind";
      state.wind = { start: now, end: onTheSecond(m, now + length) };
      state.stopHintUntil = now + STOP_HINT_MS;
    },
    startDemo(): void {
      // It begins with the night clock, so no "OK: stop" line covers it; a turn shows that line, and any press ends it.
      state.mode = "demo";
      state.demo = { start: Date.now(), sounded: false };
    },
    nextHint(byItself: boolean): void {
      if (state.hint < 0) return;
      if (!nextHint(state, Date.now(), hintCount(m.config.child))) finishHints(byItself);
    },
    endHints(): void {
      if (state.hint >= 0) finishHints(false);
    },
    leave,
    blip: () => player.blip(),
  };
}
