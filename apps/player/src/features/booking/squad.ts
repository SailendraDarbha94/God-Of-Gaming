import { BOOKING_RULES, maxPlayersPerStation, type Squad, type StationTier } from '@gog/domain';

/** What the player has asked for so far. Each picker remembers its own number while the other moves. */
export interface SquadRequest {
  /** Ignored where the tier's price does not depend on it. */
  players: number;
  seats: number;
}

/** A squad the tier has a rate for, with the bounds its pickers stay within. */
export interface SquadDraft extends Squad {
  minSeats: number;
  maxSeats: number;
  /** Null exactly when `playerCount` is: the price does not depend on the players. */
  maxPlayers: number | null;
}

/**
 * The request brought within what the app sells of the tier; clamping beats greying out every slot.
 * Players share the fewest stations they fit on unless more are asked for, and none stands empty.
 */
export function squadFor(
  tier: Pick<StationTier, 'bookableStationCount' | 'groupRatesPaise'>,
  { players, seats }: SquadRequest,
): SquadDraft {
  const { minSeats, maxSeats: mostSeats } = BOOKING_RULES;
  const stations = clamp(tier.bookableStationCount, minSeats, mostSeats);
  const each = maxPlayersPerStation(tier);
  if (each === null) {
    return {
      seatCount: clamp(seats, minSeats, stations),
      playerCount: null,
      minSeats,
      maxSeats: stations,
      maxPlayers: null,
    };
  }
  const maxPlayers = stations * each;
  const playerCount = clamp(players, 1, maxPlayers);
  const fewest = Math.ceil(playerCount / each);
  const most = Math.min(playerCount, stations);
  return {
    seatCount: clamp(seats, fewest, most),
    playerCount,
    minSeats: fewest,
    maxSeats: most,
    maxPlayers,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
