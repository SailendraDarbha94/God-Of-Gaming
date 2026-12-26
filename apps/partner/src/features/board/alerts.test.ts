import { describe, expect, it } from 'vitest';

import {
  ALERT_REPEAT_MS,
  cancelledByPlayer,
  newBookings,
  nextAlert,
  NOTHING_HEARD,
  type AlertReasons,
} from './alerts';
import { at, booking, NOW } from './test-booking';

const NONE: AlertReasons = { untilSeen: [], once: [] };

describe('newBookings', () => {
  it('has the confirmed app bookings nobody has marked as seen, however far ahead', () => {
    const waiting = booking(1);
    const farAhead = booking(2, { startsAt: at(12 * 24 + 19) });
    const others = [
      booking(3, { acknowledgedAt: at(19) }),
      booking(4, { source: 'counter', blockKind: 'walk_in' }),
      booking(5, { status: 'cancelled' }),
      booking(6, { startsAt: at(15) }),
    ];
    expect(newBookings([...others, waiting, farAhead], NOW)).toEqual([waiting, farAhead]);
  });
});

describe('cancelledByPlayer', () => {
  it('has a booking the last read showed as confirmed', () => {
    const cancelled = booking(1, { status: 'cancelled' });
    expect(cancelledByPlayer([booking(1), booking(2)], [cancelled, booking(2)])).toEqual([
      cancelled,
    ]);
  });

  it('says so once: the read after that has nothing new', () => {
    const cancelled = booking(1, { status: 'cancelled' });
    expect(cancelledByPlayer([cancelled], [cancelled])).toEqual([]);
  });

  it('leaves out one it never had, a hold that was let go, and what the cafe cancelled', () => {
    const cancelled = booking(1, { status: 'cancelled' });
    expect(cancelledByPlayer([], [cancelled])).toEqual([]);
    expect(cancelledByPlayer([booking(1, { status: 'held' })], [cancelled])).toEqual([]);
    expect(cancelledByPlayer([booking(1)], [{ ...cancelled, cancelReason: 'Power cut' }])).toEqual(
      [],
    );
  });
});

describe('nextAlert', () => {
  const waiting: AlertReasons = { untilSeen: ['a'], once: [] };

  it('stays quiet, with nothing due, while there is no reason', () => {
    expect(nextAlert(NOTHING_HEARD, NONE, 5_000)).toMatchObject({ sounds: false, dueInMs: null });
  });

  it('sounds for a new booking at once, even in the first minute of the page', () => {
    expect(nextAlert(NOTHING_HEARD, waiting, 5_000)).toMatchObject({
      sounds: true,
      dueInMs: ALERT_REPEAT_MS,
    });
  });

  it('repeats a minute after it last sounded, and not before', () => {
    const { state } = nextAlert(NOTHING_HEARD, waiting, 0);
    expect(nextAlert(state, waiting, 30_000)).toMatchObject({ sounds: false, dueInMs: 30_000 });
    expect(nextAlert(state, waiting, ALERT_REPEAT_MS)).toMatchObject({
      sounds: true,
      dueInMs: ALERT_REPEAT_MS,
    });
  });

  it('sounds at once for another booking, and counts the minute from there', () => {
    const { state } = nextAlert(NOTHING_HEARD, waiting, 0);
    expect(nextAlert(state, { untilSeen: ['a', 'b'], once: [] }, 20_000)).toMatchObject({
      sounds: true,
      dueInMs: ALERT_REPEAT_MS,
    });
  });

  it('keeps the minute when one of several is marked as seen', () => {
    const { state } = nextAlert(NOTHING_HEARD, { untilSeen: ['a', 'b'], once: [] }, 0);
    expect(nextAlert(state, waiting, 20_000)).toMatchObject({ sounds: false, dueInMs: 40_000 });
  });

  it('stops once everything is seen', () => {
    const { state } = nextAlert(NOTHING_HEARD, waiting, 0);
    expect(nextAlert(state, NONE, ALERT_REPEAT_MS)).toMatchObject({ sounds: false, dueInMs: null });
  });

  it('sounds once for a cancellation and never repeats it', () => {
    const cancelled: AlertReasons = { untilSeen: [], once: ['cancelled a'] };
    const first = nextAlert(NOTHING_HEARD, cancelled, 0);
    expect(first).toMatchObject({ sounds: true, dueInMs: null });
    expect(nextAlert(first.state, cancelled, ALERT_REPEAT_MS).sounds).toBe(false);
  });
});
