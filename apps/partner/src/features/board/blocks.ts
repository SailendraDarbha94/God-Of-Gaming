import {
  addMinutes,
  instantToIst,
  istToInstant,
  type BlockKind,
  type CounterBlockInput,
  type IsoInstant,
  type Minutes,
  type PartnerTier,
  type Uuid,
} from '@gog/domain';

import { fromLocalInput, nextHalfHour, toLocalInput } from '@/lib/local-time';
import { numberFrom } from '@/lib/numbers';

/** How long a walk-in may play, each one tap away. */
export const WALK_IN_MINUTES: readonly Minutes[] = [30, 60, 120, 180];

/** What "Extend" offers. */
export const EXTENSION_MINUTES: readonly Minutes[] = [15, 30, 60, 120];

/** What the full form offers: quarters of an hour up to two hours, then half hours up to twelve. */
export const BLOCK_MINUTES: readonly Minutes[] = [
  ...Array.from({ length: 8 }, (_, step) => (step + 1) * 15),
  ...Array.from({ length: 20 }, (_, step) => 150 + step * 30),
];

/** When a block that starts now ends: the database counts from the start of this minute. */
export function endOfWalkIn(now: IsoInstant, minutes: Minutes): IsoInstant {
  const { day, minutesFromMidnight } = instantToIst(now);
  return istToInstant(day, minutesFromMidnight + minutes);
}

/** Whether it is over by the time something else starts on the station. */
export function isOverBy(endsAt: IsoInstant, freeUntil: IsoInstant | null): boolean {
  return freeUntil === null || Date.parse(endsAt) <= Date.parse(freeUntil);
}

/** The full form as it is typed. */
export interface BlockDraft {
  kind: BlockKind;
  start: 'now' | 'later';
  /** A `datetime-local` field's value, for a later start. */
  startsAt: string;
  durationMinutes: string;
  /** These stations, or any that are free. */
  stations: 'chosen' | 'any';
  stationIds: Uuid[];
  seatCount: string;
  note: string;
}

/** The form as it opens from one station. */
export function newBlock(station: { id: Uuid; isFree: boolean }, now: IsoInstant): BlockDraft {
  return {
    kind: 'phone',
    start: station.isFree ? 'now' : 'later',
    startsAt: toLocalInput(nextHalfHour(now)),
    durationMinutes: '60',
    stations: 'chosen',
    stationIds: [station.id],
    seatCount: '',
    note: '',
  };
}

export function toBlockInput(
  draft: BlockDraft,
  tier: PartnerTier,
  cafeId: Uuid,
): CounterBlockInput {
  const isChosen = draft.stations === 'chosen';
  return {
    cafeId,
    tierId: tier.id,
    stationIds: isChosen ? draft.stationIds : null,
    seatCount: isChosen ? null : numberFrom(draft.seatCount),
    startsAt: draft.start === 'now' ? null : fromLocalInput(draft.startsAt),
    durationMinutes: numberFrom(draft.durationMinutes),
    kind: draft.kind,
    note: draft.note,
  };
}

/** The time the form asks for; `null` until a later start is chosen. */
export function blockSpan(
  draft: BlockDraft,
  now: IsoInstant,
): { startsAt: IsoInstant; endsAt: IsoInstant } | null {
  const minutes = numberFrom(draft.durationMinutes);
  if (draft.start === 'now') {
    return { startsAt: now, endsAt: endOfWalkIn(now, minutes) };
  }
  const startsAt = fromLocalInput(draft.startsAt);
  return startsAt === '' ? null : { startsAt, endsAt: addMinutes(startsAt, minutes) };
}
