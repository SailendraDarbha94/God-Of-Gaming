import { boardRange } from '@gog/domain';
import { describe, expect, it } from 'vitest';

import { earlierRange, needingAttention } from './attention';
import { at, booking, HOURS } from './test-booking';

const CAFE = { noShowGraceMinutes: 15 };

describe('needingAttention', () => {
  const LATE = booking(1);
  const ENDED = booking(2, { startsAt: at(16), endsAt: at(18) });

  it('has a squad from the end of its grace period, and one whose time is over', () => {
    expect(needingAttention([LATE], at(19, 14), CAFE)).toEqual([]);
    expect(needingAttention([LATE, ENDED], at(19, 15), CAFE)).toEqual([ENDED, LATE]);
  });

  it('leaves out who was checked in, what is settled and what the counter blocked', () => {
    const others = [
      booking(3, { checkedInAt: at(19) }),
      booking(4, { status: 'no_show' }),
      booking(5, { status: 'cancelled' }),
      booking(6, { source: 'counter', blockKind: 'walk_in', noShowGraceMinutes: null }),
    ];
    expect(needingAttention(others, at(20), CAFE)).toEqual([]);
  });

  it('has a booking once that two reads returned', () => {
    expect(needingAttention([ENDED, ENDED], at(19), CAFE)).toEqual([ENDED]);
  });

  it('lets go of a visit nobody noted a day after its end', () => {
    expect(needingAttention([ENDED], at(41, 59), CAFE)).toEqual([ENDED]);
    expect(needingAttention([ENDED], at(42), CAFE)).toEqual([]);
  });
});

describe('earlierRange', () => {
  it("is the last day up to where the board's own read begins", () => {
    const morning = at(35);
    const range = earlierRange(HOURS, morning);
    expect(range).toEqual({ from: at(11), to: at(34) });
    expect(range.to).toBe(boardRange(HOURS, morning).from);
  });
});
