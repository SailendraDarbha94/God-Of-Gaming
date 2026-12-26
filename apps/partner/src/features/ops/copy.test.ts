import { describe, expect, it } from 'vitest';

import { at, booking, NOW } from '@/features/board/test-booking';

import {
  attentionTitle,
  cancellationMessage,
  formatAge,
  reasonMessage,
  waitingMessage,
} from './copy';

describe("the founder's list", () => {
  it('says what is waiting and for how long', () => {
    expect(waitingMessage(booking(1, { code: '9000A1', createdAt: at(18, 58) }), NOW)).toBe(
      'PS5 Lounge, Sat 7:00 pm, 1 seat, code 9000A1. Booked 12 minutes ago.',
    );
  });

  it('says what a cafe cancelled, when and why', () => {
    const cancelled = booking(1, {
      code: '9000A1',
      status: 'cancelled',
      closedAt: at(19, 5),
      cancelReason: 'Power cut',
    });
    expect(cancellationMessage(cancelled, NOW)).toBe(
      'PS5 Lounge, Sat 7:00 pm, 1 seat, code 9000A1. Cancelled 5 minutes ago.',
    );
    expect(reasonMessage(cancelled)).toBe("The cafe's reason: “Power cut”");
  });

  it('counts minutes up to an hour, then whole hours', () => {
    expect(formatAge(NOW, NOW)).toBe('just now');
    expect(formatAge(at(19, 9), NOW)).toBe('1 minute ago');
    expect(formatAge(at(18, 11), NOW)).toBe('59 minutes ago');
    expect(formatAge(at(18, 10), NOW)).toBe('1 hour ago');
    expect(formatAge(at(16), NOW)).toBe('3 hours ago');
  });

  it('puts the count first in the tab', () => {
    expect(attentionTitle(2)).toBe('(2) Needs attention');
    expect(attentionTitle(0)).toBe('Needs attention');
  });
});
