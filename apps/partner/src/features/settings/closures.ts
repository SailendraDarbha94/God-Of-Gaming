import {
  openingWindowFor,
  validateClosure,
  type ClosureInput,
  type FieldIssue,
  type IsoInstant,
  type PartnerCafe,
  type Result,
} from '@gog/domain';

import { fromLocalInput } from '@/lib/local-time';

import { copy } from './copy';

/** A closure as it is typed: a whole opening day, or from one time to another. */
export interface ClosureDraft {
  length: 'all_day' | 'hours';
  /** A `date` field's value. */
  day: string;
  /** `datetime-local` fields' values. */
  startsAt: string;
  endsAt: string;
  note: string;
}

export const NEW_CLOSURE: ClosureDraft = {
  length: 'all_day',
  day: '',
  startsAt: '',
  endsAt: '',
  note: '',
};

function dayIssue(message: string): Result<never, FieldIssue[]> {
  return { ok: false, error: [{ path: 'day', code: 'missing', message }] };
}

/**
 * What the form asks for, checked. "All day" is that day's opening window, so a night that runs into the
 * next morning goes as a whole and the next day stays open.
 */
export function toClosure(
  { length, day, startsAt, endsAt, note }: ClosureDraft,
  { id: cafeId, hours }: Pick<PartnerCafe, 'id' | 'hours'>,
  now: IsoInstant,
): Result<ClosureInput, FieldIssue[]> {
  if (length === 'hours') {
    const times = { startsAt: fromLocalInput(startsAt), endsAt: fromLocalInput(endsAt) };
    return validateClosure({ cafeId, ...times, note }, now);
  }
  if (day === '') {
    return dayIssue(copy.chooseDay);
  }
  const open = openingWindowFor(hours, day);
  if (open === null) {
    return dayIssue(copy.closedAnyway);
  }
  const closure = validateClosure(
    { cafeId, startsAt: open.opensAt, endsAt: open.closesAt, note },
    now,
  );
  return closure.ok
    ? closure
    : {
        ok: false,
        // The day stands for both times, which the form does not show.
        error: closure.error.map((issue) =>
          issue.path === 'note' ? issue : { ...issue, path: 'day' },
        ),
      };
}
