import { formatCount } from '@gog/domain';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '../../components/Text';
import { colors, radii, spacing, touchTarget } from '../../lib/theme';

export interface CountStepperProps {
  /** What is counted, in the singular. */
  noun: 'seat' | 'player' | 'station';
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** Why it goes no further, under the stepper. */
  note?: string | null;
}

/** A number of seats, players or stations, one step at a time. */
export function CountStepper({ noun, value, min, max, onChange, note = null }: CountStepperProps) {
  return (
    <View style={styles.root}>
      <View
        accessibilityRole="adjustable"
        accessibilityLabel={`Number of ${noun}s`}
        accessibilityValue={{ text: formatCount(value, noun) }}
        style={styles.stepper}
      >
        <StepButton
          label="−"
          accessibilityLabel={`One ${noun} fewer`}
          disabled={value <= min}
          onPress={() => {
            onChange(value - 1);
          }}
        />
        <Text variant="subheading" style={styles.value}>
          {formatCount(value, noun)}
        </Text>
        <StepButton
          label="+"
          accessibilityLabel={`One ${noun} more`}
          disabled={value >= max}
          onPress={() => {
            onChange(value + 1);
          }}
        />
      </View>
      {note === null ? null : (
        <Text variant="caption" tone="muted">
          {note}
        </Text>
      )}
    </View>
  );
}

interface StepButtonProps {
  label: string;
  accessibilityLabel: string;
  disabled: boolean;
  onPress: () => void;
}

function StepButton({ label, accessibilityLabel, disabled, onPress }: StepButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.step, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Text variant="heading">{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  step: {
    width: touchTarget + 4,
    height: touchTarget + 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    minWidth: 88,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.35,
  },
});
