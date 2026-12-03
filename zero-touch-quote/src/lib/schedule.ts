/**
 * Follow-up timing, in UK local time.
 *
 * Nudges are only sent inside a polite window (09:00–19:59 Europe/London,
 * Monday to Saturday). Anything due outside it is pushed to the next opening.
 * London's UTC offset is always a whole hour, so stepping by whole UTC hours
 * from the top of an hour lands exactly on local hour boundaries.
 */

export const FOLLOW_UP_DAYS = [2, 5, 10] as const;

const SEND_WINDOW_START_HOUR = 9;
const SEND_WINDOW_END_HOUR = 20; // exclusive
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const londonParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  hour: "numeric",
  weekday: "short",
  hourCycle: "h23",
});

function londonHourAndDay(date: Date): { hour: number; weekday: string } {
  let hour = 0;
  let weekday = "";
  for (const part of londonParts.formatToParts(date)) {
    if (part.type === "hour") hour = Number(part.value);
    if (part.type === "weekday") weekday = part.value;
  }
  return { hour, weekday };
}

export function isWithinSendWindow(date: Date): boolean {
  const { hour, weekday } = londonHourAndDay(date);
  return weekday !== "Sun" && hour >= SEND_WINDOW_START_HOUR && hour < SEND_WINDOW_END_HOUR;
}

/** Returns `date` itself if inside the window, otherwise the next window opening. */
export function nextSendWindow(date: Date): Date {
  if (isWithinSendWindow(date)) return date;
  const candidate = new Date(date.getTime());
  candidate.setUTCMinutes(0, 0, 0);
  // At most ~2 days of hourly steps (Saturday evening -> Monday morning).
  for (let i = 0; i < 72; i++) {
    candidate.setTime(candidate.getTime() + HOUR_MS);
    if (isWithinSendWindow(candidate)) return candidate;
  }
  return candidate;
}

/** Day-2, day-5 and day-10 slots, each moved into the send window. */
export function followUpSchedule(from: Date): Array<{ stepNumber: number; scheduledFor: Date }> {
  return FOLLOW_UP_DAYS.map((days, index) => ({
    stepNumber: index + 1,
    scheduledFor: nextSendWindow(new Date(from.getTime() + days * DAY_MS)),
  }));
}
