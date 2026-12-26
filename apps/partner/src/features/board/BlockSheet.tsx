'use client';

import {
  BLOCK_KIND_LABELS,
  BlockKind,
  formatDuration,
  validateCounterBlock,
  type IsoInstant,
  type PartnerBooking,
  type PartnerCafe,
  type PartnerTier,
} from '@gog/domain';

import {
  Checkbox,
  CheckboxGroup,
  ChoiceField,
  SelectField,
  TextField,
} from '@/components/form/fields';
import { Form } from '@/components/form/Form';
import { SaveRow } from '@/components/form/SaveRow';
import { useDraft, useForm } from '@/components/form/useForm';
import { Sheet } from '@/components/Sheet';
import { saveErrorMessage } from '@/lib/save-error';

import { BLOCK_MINUTES, blockSpan, newBlock, toBlockInput } from './blocks';
import { blockTitle, copy } from './copy';
import { isTakenDuring, type FloorStation } from './floor';
import { useCreateBlock } from './queries';

const KIND_OPTIONS = BlockKind.options.map((kind) => ({
  value: kind,
  label: BLOCK_KIND_LABELS[kind],
}));
const START_OPTIONS = [
  { value: 'now', label: copy.startNow },
  { value: 'later', label: copy.startLater },
] as const;
const STATION_OPTIONS = [
  { value: 'chosen', label: copy.stationsChosen },
  { value: 'any', label: copy.stationsAny },
] as const;
const DURATION_OPTIONS = BLOCK_MINUTES.map((minutes) => ({
  value: String(minutes),
  label: formatDuration(minutes),
}));

const FIELD_NAMES: Readonly<Record<string, string>> = {
  startsAt: copy.startsAt,
  durationMinutes: copy.duration,
  stationIds: copy.stationList,
  seatCount: copy.seatCount,
  note: copy.note,
};

interface Props {
  cafe: PartnerCafe;
  tier: PartnerTier;
  /** The station it was opened from. */
  onFloor: FloorStation;
  /** What the board holds, to say which stations are taken at the time that is chosen. */
  bookings: readonly PartnerBooking[];
  now: IsoInstant;
  onCreated: (block: PartnerBooking) => void;
  onClose: () => void;
}

/** Every kind of block, now or later, on stations of one tier. */
export function BlockSheet({ cafe, tier, onFloor, bookings, now, onCreated, onClose }: Props) {
  const { draft, edit } = useDraft(
    newBlock({ id: onFloor.station.id, isFree: onFloor.state.kind === 'free' }, now),
  );
  const create = useCreateBlock(cafe.id);
  const form = useForm(validateCounterBlock(toBlockInput(draft, tier, cafe.id), now), {
    isPending: create.isPending,
    onValid: (block) => {
      create.mutate(block, { onSuccess: onCreated });
    },
  });
  const span = blockSpan(draft, now);

  return (
    <Sheet
      title={blockTitle(tier.name)}
      lead={copy.blockLead}
      closeLabel={copy.close}
      onClose={onClose}
    >
      <Form
        issues={form.issues}
        failedAttempts={form.failedAttempts}
        nameOf={(path) => FIELD_NAMES[path] ?? copy.stationList}
        onSubmit={form.submit}
      >
        <div className="grid gap-5">
          <SelectField
            path="kind"
            label={copy.blockKind}
            value={draft.kind}
            options={KIND_OPTIONS}
            onChange={(kind) => {
              edit({ kind });
            }}
          />
          <ChoiceField
            label={copy.start}
            value={draft.start}
            options={START_OPTIONS}
            onChange={(start) => {
              edit({ start });
            }}
          />
          {draft.start === 'later' ? (
            <TextField
              path="startsAt"
              label={copy.startsAt}
              type="datetime-local"
              value={draft.startsAt}
              onChange={(startsAt) => {
                edit({ startsAt });
              }}
            />
          ) : null}
          <SelectField
            path="durationMinutes"
            label={copy.duration}
            value={draft.durationMinutes}
            options={DURATION_OPTIONS}
            onChange={(durationMinutes) => {
              edit({ durationMinutes });
            }}
          />
          <ChoiceField
            label={copy.stations}
            value={draft.stations}
            options={STATION_OPTIONS}
            onChange={(stations) => {
              edit({ stations });
            }}
          />
          {draft.stations === 'chosen' ? (
            <CheckboxGroup path="stationIds" label={copy.stationList}>
              <div className="mt-1 grid grid-cols-2 gap-x-4">
                {tier.stations
                  .filter((station) => station.isActive)
                  .map(({ id, label }) => (
                    <Checkbox
                      key={id}
                      label={
                        <>
                          {label}
                          {span !== null && isTakenDuring(bookings, id, span, now) ? (
                            <span className="text-muted block text-xs">{copy.takenThen}</span>
                          ) : null}
                        </>
                      }
                      isChecked={draft.stationIds.includes(id)}
                      onChange={(isChecked) => {
                        edit({
                          stationIds: isChecked
                            ? [...draft.stationIds, id]
                            : draft.stationIds.filter((other) => other !== id),
                        });
                      }}
                    />
                  ))}
              </div>
            </CheckboxGroup>
          ) : (
            <TextField
              path="seatCount"
              label={copy.seatCount}
              inputMode="numeric"
              value={draft.seatCount}
              onChange={(seatCount) => {
                edit({ seatCount });
              }}
            />
          )}
          <TextField
            path="note"
            label={copy.note}
            hint={copy.noteHint}
            isOptional
            value={draft.note}
            onChange={(note) => {
              edit({ note });
            }}
          />
        </div>
        <SaveRow
          isPending={create.isPending}
          isEdited={false}
          isSaved={false}
          label={copy.createBlock}
          error={
            create.isError
              ? saveErrorMessage(create.error, { not_enough_seats: copy.notEnoughFree })
              : null
          }
        />
      </Form>
    </Sheet>
  );
}
