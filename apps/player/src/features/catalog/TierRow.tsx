import { formatRateCard, formatTierRate, STATION_KIND_LABELS, type StationTier } from '@gog/domain';
import { StyleSheet, View } from 'react-native';

import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Text } from '../../components/Text';
import { formatStations } from '../../lib/format';
import { spacing } from '../../lib/theme';

export interface TierRowProps {
  tier: StationTier;
  /** The app sells seats of this tier (`isTierBookable`). */
  bookable: boolean;
  onBook: () => void;
}

export function TierRow({ tier, bookable, onBook }: TierRowProps) {
  const specs = Object.values(tier.specs).join(' · ');
  const rateCard = formatRateCard(tier);

  return (
    <Card>
      <View style={styles.header}>
        <View style={styles.titles}>
          <Text variant="subheading">{tier.name}</Text>
          <Text variant="caption" tone="muted">
            {STATION_KIND_LABELS[tier.kind]} · {formatStations(tier.stationCount)}
          </Text>
        </View>
        <Text variant="subheading" tone="accent">
          {formatTierRate(tier)}
        </Text>
      </View>
      {rateCard === null ? null : <Text variant="caption">{rateCard}</Text>}
      {specs === '' ? null : <Text variant="caption">{specs}</Text>}
      {tier.description === null ? null : (
        <Text variant="caption" tone="muted">
          {tier.description}
        </Text>
      )}
      <Button
        label={bookable ? 'Book' : 'Not bookable in the app'}
        onPress={onBook}
        disabled={!bookable}
        variant="secondary"
        style={styles.button}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  titles: {
    flex: 1,
    gap: spacing.xs,
  },
  button: {
    marginTop: spacing.md,
  },
});
