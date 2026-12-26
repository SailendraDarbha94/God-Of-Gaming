import { describe, expect, it } from 'vitest';

import { at, HOURS, idOf, NOW } from '@/features/board/test-booking';

import { NEW_CLOSURE, toClosure, type ClosureDraft } from './closures';
import { copy } from './copy';

const CAFE = { id: idOf(301), hours: HOURS };

function issuesOf(draft: Partial<ClosureDraft>, cafe = CAFE) {
  const closure = toClosure({ ...NEW_CLOSURE, ...draft }, cafe, NOW);
  return closure.ok ? [] : closure.error.map(({ path, message }) => [path, message]);
}

describe('a closure for all day', () => {
  it('is the opening window of that day, past midnight with it', () => {
    expect(toClosure({ ...NEW_CLOSURE, day: '2026-12-27', note: ' Repairs ' }, CAFE, NOW)).toEqual({
      ok: true,
      value: {
        cafeId: idOf(301),
        startsAt: at(24 + 10),
        endsAt: at(48 + 2),
        note: 'Repairs',
      },
    });
  });

  it('can still be today, when the rest of the evening is off', () => {
    expect(issuesOf({ day: '2026-12-26' })).toEqual([]);
  });

  it('needs a day the cafe is open and that is not over', () => {
    const noSundays = { ...CAFE, hours: HOURS.filter(({ weekday }) => weekday !== 0) };
    expect(issuesOf({})).toEqual([['day', copy.chooseDay]]);
    expect(issuesOf({ day: '2026-12-27' }, noSundays)).toEqual([['day', copy.closedAnyway]]);
    expect(issuesOf({ day: '2026-12-25' })).toEqual([['day', 'This is already over']]);
  });
});

describe('a closure for some hours', () => {
  it('is read as the time in Bengaluru', () => {
    const draft = {
      ...NEW_CLOSURE,
      length: 'hours' as const,
      startsAt: '2026-12-28T15:00',
      endsAt: '2026-12-28T17:30',
    };
    expect(toClosure(draft, CAFE, NOW)).toMatchObject({
      ok: true,
      value: { startsAt: at(48 + 15), endsAt: at(48 + 17, 30), note: null },
    });
  });

  it('says which of its times is missing or wrong', () => {
    expect(issuesOf({ length: 'hours', startsAt: '2026-12-28T15:00' })).toEqual([
      ['endsAt', 'Choose a day and time'],
    ]);
    expect(
      issuesOf({ length: 'hours', startsAt: '2026-12-28T15:00', endsAt: '2026-12-28T15:00' }),
    ).toEqual([['endsAt', 'End after it starts']]);
  });
});
