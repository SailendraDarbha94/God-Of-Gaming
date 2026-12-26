import { BOOKING_RULES, type StationRates } from '@gog/domain';

import { Section } from '../../components/Section';
import { Text } from '../../components/Text';
import { formatSquadRate, formatStations } from '../../lib/format';
import { CountStepper } from './CountStepper';
import type { SquadDraft } from './squad';

export interface SquadPickerProps {
  rates: StationRates;
  squad: SquadDraft;
  onChangePlayers: (players: number) => void;
  onChangeSeats: (seats: number) => void;
}

/**
 * How many seats; or, where the price depends on it, how many players and on how many stations, with
 * what that costs an hour.
 */
export function SquadPicker({ rates, squad, onChangePlayers, onChangeSeats }: SquadPickerProps) {
  const { seatCount, playerCount, minSeats, maxSeats, maxPlayers } = squad;
  if (playerCount === null || maxPlayers === null) {
    const isCappedByTier = maxSeats < BOOKING_RULES.maxSeats && seatCount >= maxSeats;
    return (
      <Section title="Seats">
        <CountStepper
          noun="seat"
          value={seatCount}
          min={minSeats}
          max={maxSeats}
          onChange={onChangeSeats}
          note={isCappedByTier ? `The app sells ${formatStations(maxSeats)} of this tier.` : null}
        />
      </Section>
    );
  }
  return (
    <>
      <Section title="Players">
        <CountStepper
          noun="player"
          value={playerCount}
          min={1}
          max={maxPlayers}
          onChange={onChangePlayers}
          note={
            playerCount >= maxPlayers
              ? 'This is the biggest squad one booking can take here.'
              : null
          }
        />
      </Section>
      <Section title="Stations">
        <CountStepper
          noun="station"
          value={seatCount}
          min={minSeats}
          max={maxSeats}
          onChange={onChangeSeats}
        />
        <Text variant="caption" tone="muted">
          {formatSquadRate(rates, squad)}
        </Text>
      </Section>
    </>
  );
}
