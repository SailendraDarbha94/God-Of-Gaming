import {
  effectiveLeadMinutes,
  type Cafe,
  type IsoInstant,
  type LocalDate,
  type Minutes,
  type StationTier,
} from '@gog/domain';
import { useMemo, useState } from 'react';

import { useNow } from '../../lib/useNow';
import { useAvailability } from './queries';
import {
  dayOptions,
  toSlotOptions,
  upcomingStarts,
  type BookingDraft,
  type DayOption,
  type SlotOption,
} from './slots';
import { squadFor, type SquadDraft, type SquadRequest } from './squad';

const DEFAULT_DURATION_MINUTES: Minutes = 60;
const DEFAULT_SQUAD: SquadRequest = { players: 1, seats: 1 };

export interface BookingDraftState {
  durationMinutes: Minutes;
  setDurationMinutes: (minutes: Minutes) => void;
  /** Null while there is no tier to fit it to. */
  squad: SquadDraft | null;
  setPlayerCount: (players: number) => void;
  setSeatCount: (seats: number) => void;
  days: DayOption[];
  /** The chosen opening day, falling back to the first available one. */
  day: LocalDate | null;
  setDay: (day: LocalDate) => void;
  availability: ReturnType<typeof useAvailability>;
  slots: SlotOption[];
  /** How many starts the domain predicts for the day, for the loading grid. */
  expectedSlotCount: number;
  /** The chosen start, only while it is still selectable with the current squad and duration. */
  selectedSlot: SlotOption | null;
  setStartsAt: (startsAt: IsoInstant) => void;
}

/**
 * Step 1 of the booking flow as state: day, duration, squad and the chosen start, with every
 * derived value recomputed from the domain rules so the screen only lays things out. "Now" is
 * state refreshed on a timer, so the day list and the slot grid agree on it and both move on when
 * the screen stays open past a closing time or past midnight.
 */
export function useBookingDraft(cafe: Cafe | null, tier: StationTier | null): BookingDraftState {
  const [durationMinutes, setDurationMinutes] = useState<Minutes>(DEFAULT_DURATION_MINUTES);
  const [requested, setRequested] = useState(DEFAULT_SQUAD);
  const [chosenDay, setDay] = useState<LocalDate | null>(null);
  const [startsAt, setStartsAt] = useState<IsoInstant | null>(null);
  const now = useNow();

  const squad = useMemo(
    () => (tier === null ? null : squadFor(tier, requested)),
    [tier, requested],
  );

  const draft = useMemo<BookingDraft | null>(
    () =>
      cafe === null || tier === null || squad === null
        ? null
        : {
            cafeId: cafe.id,
            tierId: tier.id,
            durationMinutes,
            seatCount: squad.seatCount,
            playerCount: squad.playerCount,
            minLeadMinutes: effectiveLeadMinutes(cafe),
          },
    [cafe, tier, durationMinutes, squad],
  );

  const days = useMemo(
    () => (cafe === null || draft === null ? [] : dayOptions(cafe.hours, draft, now)),
    [cafe, draft, now],
  );

  const day = days.some((option) => option.day === chosenDay) ? chosenDay : (days[0]?.day ?? null);

  const availability = useAvailability(
    tier === null || day === null ? null : { tierId: tier.id, day, durationMinutes },
  );

  const slots =
    availability.data === undefined || draft === null
      ? []
      : toSlotOptions(availability.data, draft, now);

  const expectedSlotCount =
    cafe === null || day === null || draft === null
      ? 0
      : upcomingStarts(cafe.hours, day, draft, now).length;

  const selectedSlot = slots.find((slot) => slot.startsAt === startsAt && slot.selectable) ?? null;

  return {
    durationMinutes,
    setDurationMinutes,
    squad,
    setPlayerCount: (players) => {
      setRequested((previous) => ({ ...previous, players }));
    },
    setSeatCount: (seats) => {
      setRequested((previous) => ({ ...previous, seats }));
    },
    days,
    day,
    setDay,
    availability,
    slots,
    expectedSlotCount,
    selectedSlot,
    setStartsAt,
  };
}
