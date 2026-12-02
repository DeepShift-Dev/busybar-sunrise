// Times of day: 12 and 24 hours, the wheel's steps, alarm days and daylight saving time.
import { test } from "node:test";
import { HOUR, moveMinutes, nextRing, ringAround, timeParts, timeText } from "../src/clock.ts";
import { HOLD } from "../src/plan.ts";
import { check, at } from "./fixtures.ts";

test("clock", () => {
  check("12-hour 6:30", timeText(390, false) === "6:30 AM");
  check("12-hour midnight", timeText(0, false) === "12:00 AM");
  check("12-hour noon", timeParts(720, false).half === "PM" && timeParts(720, false).digits === "12:00");
  check("24-hour", timeText(390, true) === "06:30");
  check("wheel +1 on a step", moveMinutes(390, 1, 5) === 395);
  check("wheel -2 on a step", moveMinutes(390, -2, 5) === 380);
  check("wheel +1 off a step lands on it", moveMinutes(392, 1, 5) === 395);
  check("wheel -1 off a step lands on it", moveMinutes(392, -1, 5) === 390);
  check("wheel round midnight", moveMinutes(1435, 2, 5) === 5 && moveMinutes(0, -1, 15) === 1425);

  // Wed Nov 25 2026. Monday to Friday: from Friday evening the next ring is Monday.
  const fri = at(2026, 11, 27, 21, 0);
  check("weekdays skip the weekend", new Date(nextRing(fri, 390, "week")).getDay() === 1);
  check("weekends only", new Date(nextRing(at(2026, 11, 25, 12, 0), 390, "end")).getDay() === 6);
  check("yesterday's late ring still rules after midnight", ringAround(at(2026, 11, 26, 0, 10), 23 * 60 + 50, "all", HOLD) === at(2026, 11, 25, 23, 50));
});

test("daylight saving time (New York): rings land on the right local time", () => {
  const zone = process.env.TZ;
  process.env.TZ = "America/New_York";
  const springRing = ringAround(new Date(2027, 2, 13, 22, 0).getTime(), 7 * 60, "all", HOLD);
  check("spring forward: 7:00 the next morning", new Date(springRing).getHours() === 7 && new Date(springRing).getDate() === 14);
  const fallRing = ringAround(new Date(2026, 9, 31, 22, 0).getTime(), 7 * 60, "all", HOLD);
  check("fall back: 7:00 the next morning, 10 hours on", new Date(fallRing).getHours() === 7 && fallRing - new Date(2026, 9, 31, 22, 0).getTime() === 10 * HOUR);
  const gap = ringAround(new Date(2027, 2, 13, 22, 0).getTime(), 2 * 60 + 30, "all", HOLD);
  check("an alarm in the skipped hour still rings that night", new Date(gap).getDate() === 14 && gap > new Date(2027, 2, 13, 22, 0).getTime());
  process.env.TZ = zone;
});
