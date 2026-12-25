import { validateHours, type OpeningHours } from '@gog/domain';
import { describe, expect, it } from 'vitest';

import { closesNextDay, copyToAllDays, timeOptions, toHours, toWeek } from './hours';

const FRIDAY: OpeningHours = {
  weekday: 5,
  opensAt: '10:00',
  closesAt: '02:00',
  isOvernight: true,
};

describe('the week as a form', () => {
  it('has a row for every day, closed where the cafe has none', () => {
    const week = toWeek([FRIDAY]);
    expect(week.map((day) => day.isOpen)).toEqual([false, false, false, false, false, true, false]);
    expect(toHours(week)).toEqual([FRIDAY]);
  });

  it('works out by itself which days run into the next', () => {
    expect(closesNextDay({ opensAt: '10:00', closesAt: '23:30' })).toBe(false);
    expect(closesNextDay({ opensAt: '10:00', closesAt: '00:00' })).toBe(true);
    // Open round the clock.
    expect(closesNextDay({ opensAt: '10:00', closesAt: '10:00' })).toBe(true);
  });

  it('copies one day to all of them, and what it makes is allowed', () => {
    const week = toWeek([FRIDAY]);
    const friday = week[5];
    if (friday === undefined) {
      throw new Error('The week has no Friday');
    }
    const hours = toHours(copyToAllDays(week, friday));
    expect(hours.map((row) => row.weekday)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(hours.every((row) => row.opensAt === '10:00' && row.isOvernight)).toBe(true);
    expect(validateHours(hours).ok).toBe(true);
    expect(toHours(copyToAllDays(week, { ...friday, isOpen: false }))).toEqual([]);
  });

  it('offers every half hour, and keeps a time that is off the grid', () => {
    expect(timeOptions('10:00')).toHaveLength(48);
    expect(timeOptions('10:00')[1]).toEqual({ value: '00:30', label: '12:30 am' });
    expect(timeOptions('10:15').map((option) => option.value)).toContain('10:15');
  });
});
