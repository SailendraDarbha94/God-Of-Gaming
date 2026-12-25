import type { HHMM, OpeningHours, Weekday } from '@gog/domain';
import { formatHHMM, formatWallClockTime, parseHHMM } from '@gog/domain';

/** One row of the week. The times stay while a day is closed, so opening it again brings them back. */
export interface DayDraft {
  weekday: Weekday;
  name: string;
  isOpen: boolean;
  opensAt: HHMM;
  closesAt: HHMM;
}

/** In the order of `Weekday`. */
const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;
const USUAL = { opensAt: '11:00', closesAt: '23:00' } as const;
const STEP_MINUTES = 30;
const DAY_MINUTES = 24 * 60;

/** Closing at or before opening means the next day, as the listing rules have it. */
export function closesNextDay({ opensAt, closesAt }: Pick<DayDraft, 'opensAt' | 'closesAt'>) {
  return parseHHMM(closesAt) <= parseHHMM(opensAt);
}

export function toWeek(hours: readonly OpeningHours[]): DayDraft[] {
  return WEEKDAY_NAMES.map((name, weekday) => {
    const row = hours.find((candidate) => candidate.weekday === weekday);
    return row === undefined
      ? { weekday, name, isOpen: false, ...USUAL }
      : { weekday, name, isOpen: true, opensAt: row.opensAt, closesAt: row.closesAt };
  });
}

export function toHours(week: readonly DayDraft[]): OpeningHours[] {
  return week
    .filter((day) => day.isOpen)
    .map(({ weekday, opensAt, closesAt }) => ({
      weekday,
      opensAt,
      closesAt,
      isOvernight: closesNextDay({ opensAt, closesAt }),
    }));
}

/** "Copy to all days": the same times, or closed, all week. */
export function copyToAllDays(week: readonly DayDraft[], from: DayDraft): DayDraft[] {
  return week.map(({ weekday, name }) => ({ ...from, weekday, name }));
}

/** Every half hour, and the time the cafe has now if it is off that grid. */
export function timeOptions(current: HHMM): { value: HHMM; label: string }[] {
  const grid = Array.from({ length: DAY_MINUTES / STEP_MINUTES }, (_, step) => step * STEP_MINUTES);
  return [...new Set([...grid, parseHHMM(current)])]
    .sort((a, b) => a - b)
    .map((minutes) => ({ value: formatHHMM(minutes), label: formatWallClockTime(minutes) }));
}
