import { LISTING_RULES } from './constants';
import { formatCount } from './counts';
import type { StationKind } from './enums';
import { formatHourlyRate, formatPaise } from './money';
import type { Paise } from './scalars';

/**
 * What a tier charges and for how many players (spec 02 §Pricing, ADR 0019). `create_booking` does the
 * same sums in SQL.
 */

/** The price of one station for an hour, as a tier states it and a booking copies it. */
export interface StationRates {
  /** For one player, where `groupRatesPaise` has any; else for the station, whoever plays. */
  hourlyRatePaise: Paise;
  /** For 2, 3 and 4 players on the station, in that order; empty where the price does not depend on them. */
  groupRatesPaise: readonly Paise[];
}

/** What a booking is for: stations, and the players on them where the price depends on that. */
export interface Squad {
  seatCount: number;
  playerCount: number | null;
}

/** Whether players share a station of this kind, so that a cafe may price it by how many do. */
export function takesGroupRates(kind: StationKind): boolean {
  return LISTING_RULES.groupRateKinds.some((shared) => shared === kind);
}

/** The most players one station takes, or null where the price does not depend on them. */
export function maxPlayersPerStation({
  groupRatesPaise,
}: Pick<StationRates, 'groupRatesPaise'>): number | null {
  return groupRatesPaise.length === 0 ? null : groupRatesPaise.length + 1;
}

/** Players on each station, as evenly as they go and the fuller ones first: 5 on 2 stations is 3 and 2. */
export function splitPlayers(playerCount: number, stationCount: number): number[] {
  const each = Math.floor(playerCount / stationCount);
  const fuller = playerCount % stationCount;
  return Array.from({ length: stationCount }, (_, index) => (index < fuller ? each + 1 : each));
}

/**
 * Whether the tier has a price for this squad; `create_booking` answers `GG015` where it has none. The
 * number of players is needed where the price depends on it and refused where it does not.
 */
export function hasRateFor(
  rates: Pick<StationRates, 'groupRatesPaise'>,
  { seatCount, playerCount }: Squad,
): boolean {
  const most = maxPlayersPerStation(rates);
  if (most === null || playerCount === null) {
    return most === null && playerCount === null;
  }
  return playerCount >= seatCount && playerCount <= seatCount * most;
}

/** What a station with this many players costs an hour. Throws where the tier has no such rate. */
export function stationRatePaise(rates: StationRates, players: number): Paise {
  const rate = [rates.hourlyRatePaise, ...rates.groupRatesPaise][players - 1];
  if (rate === undefined) {
    throw new RangeError(`no rate for ${players} players on a station`);
  }
  return rate;
}

/** `₹120/hr`, or `from ₹150/hr` where more players cost more. */
export function formatTierRate(rates: StationRates): string {
  const rate = formatHourlyRate(rates.hourlyRatePaise);
  return rates.groupRatesPaise.length === 0 ? rate : `from ${rate}`;
}

/**
 * `Per hour: 1 player ₹150, 2 players ₹270`, or null where the price does not depend on the players. The
 * spaces within a pair do not break, so that no line ends between a number of players and its price.
 */
export function formatRateCard(rates: StationRates): string | null {
  if (rates.groupRatesPaise.length === 0) {
    return null;
  }
  const prices = [rates.hourlyRatePaise, ...rates.groupRatesPaise].map((paise, index) =>
    `${formatCount(index + 1, 'player')} ${formatPaise(paise)}`.replaceAll(' ', '\u00a0'),
  );
  return `Per hour: ${prices.join(', ')}`;
}

/** `2 seats`, or `4 players on 1 station` where the price depends on the players. */
export function formatSquad({ seatCount, playerCount }: Squad): string {
  return playerCount === null
    ? formatCount(seatCount, 'seat')
    : `${formatCount(playerCount, 'player')} on ${formatCount(seatCount, 'station')}`;
}
