'use client';

import {
  STATION_KIND_LABELS,
  StationKind,
  takesGroupRates,
  type PartnerTier,
  type Uuid,
} from '@gog/domain';

import { SelectField, TextField } from '@/components/form/fields';
import { Form } from '@/components/form/Form';
import { SaveRow } from '@/components/form/SaveRow';
import { useDraft, useForm } from '@/components/form/useForm';
import { saveErrorMessage } from '@/lib/save-error';

import { copy, groupRateLabel, specFieldName } from './copy';
import { useSaveTier } from './queries';
import { addSpec, checkTier, newTierDraft, toTierDraft, type SpecDraft } from './tier';

const KIND_OPTIONS = StationKind.options.map((kind) => ({
  value: kind,
  label: STATION_KIND_LABELS[kind],
}));

const FIELD_NAMES: Readonly<Record<string, string>> = {
  name: copy.name,
  hourlyRatePaise: copy.rate,
  description: copy.description,
  sortOrder: copy.sortOrder,
};

function nameOf(path: string): string {
  const [, groupRate] = /^groupRatesPaise\.(\d+)$/.exec(path) ?? [];
  if (groupRate !== undefined) {
    return `${copy.groupRates}, ${groupRateLabel(Number(groupRate))}`;
  }
  const [, row, field] = /^specs\.(\d+)\.(name|value)$/.exec(path) ?? [];
  return row === undefined
    ? (FIELD_NAMES[path] ?? copy.specs)
    : specFieldName(Number(row) + 1, field === 'name' ? copy.specName : copy.specValue);
}

function GroupRates({
  rates,
  onChange,
}: {
  rates: readonly string[];
  onChange: (rates: string[]) => void;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">{copy.groupRates}</legend>
      <p className="text-muted mt-1 text-sm">{copy.groupRatesHint}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3 sm:items-start">
        {rates.map((rate, index) => (
          <TextField
            key={index}
            path={`groupRatesPaise.${index}`}
            label={groupRateLabel(index)}
            inputMode="decimal"
            value={rate}
            onChange={(changed) => {
              onChange(rates.map((other, at) => (at === index ? changed : other)));
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}

function SpecRows({
  specs,
  onChange,
}: {
  specs: readonly SpecDraft[];
  onChange: (specs: SpecDraft[]) => void;
}) {
  const change = (id: number, part: Partial<SpecDraft>) => {
    onChange(specs.map((spec) => (spec.id === id ? { ...spec, ...part } : spec)));
  };
  return (
    <fieldset>
      <legend className="text-sm font-semibold">{copy.specs}</legend>
      <p className="text-muted mt-1 text-sm">{copy.specsHint}</p>
      <ul className="divide-border divide-y">
        {specs.map((spec, index) => (
          <li key={spec.id} className="grid gap-3 py-3 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
            <TextField
              path={`specs.${index}.name`}
              label={copy.specName}
              value={spec.name}
              onChange={(name) => {
                change(spec.id, { name });
              }}
            />
            <TextField
              path={`specs.${index}.value`}
              label={copy.specValue}
              value={spec.value}
              onChange={(value) => {
                change(spec.id, { value });
              }}
            />
            <button
              type="button"
              aria-label={`${copy.remove}: ${specFieldName(index + 1, spec.name)}`}
              onClick={() => {
                onChange(specs.filter((other) => other.id !== spec.id));
              }}
              className="text-link min-h-11 justify-self-start text-sm sm:mt-7"
            >
              {copy.remove}
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => {
          onChange(addSpec(specs));
        }}
        className="btn btn-secondary mt-2"
      >
        {copy.addSpec}
      </button>
    </fieldset>
  );
}

interface Props {
  cafeId: Uuid;
  /** The tier being changed, or null for a new one. */
  tier: PartnerTier | null;
  /** The cafe's tiers, which a new one goes after. */
  tiers: readonly PartnerTier[];
  onDone: () => void;
}

export function TierForm({ cafeId, tier, tiers, onDone }: Props) {
  const { draft, isEdited, edit } = useDraft(
    tier === null ? newTierDraft(tiers) : toTierDraft(tier),
  );
  const save = useSaveTier(cafeId);
  const form = useForm(checkTier(draft, tier?.id ?? null), {
    isPending: save.isPending,
    onValid: (input) => {
      save.mutate(input, { onSuccess: onDone });
    },
  });

  return (
    <Form
      issues={form.issues}
      failedAttempts={form.failedAttempts}
      nameOf={nameOf}
      onSubmit={form.submit}
    >
      <div className="grid gap-6">
        <SelectField
          path="kind"
          label={copy.kind}
          value={draft.kind}
          options={KIND_OPTIONS}
          onChange={(kind) => {
            edit({ kind });
          }}
        />
        <TextField
          path="name"
          label={copy.name}
          value={draft.name}
          onChange={(name) => {
            edit({ name });
          }}
        />
        <TextField
          path="hourlyRatePaise"
          label={copy.rate}
          hint={copy.rateHint}
          inputMode="decimal"
          value={draft.rate}
          onChange={(rate) => {
            edit({ rate });
          }}
        />
        {takesGroupRates(draft.kind) ? (
          <GroupRates
            rates={draft.groupRates}
            onChange={(groupRates) => {
              edit({ groupRates });
            }}
          />
        ) : null}
        <TextField
          path="description"
          label={copy.description}
          isOptional
          rows={3}
          value={draft.description}
          onChange={(description) => {
            edit({ description });
          }}
        />
        <SpecRows
          specs={draft.specs}
          onChange={(specs) => {
            edit({ specs });
          }}
        />
        <TextField
          path="sortOrder"
          label={copy.sortOrder}
          hint={copy.sortOrderHint}
          inputMode="numeric"
          value={draft.sortOrder}
          onChange={(sortOrder) => {
            edit({ sortOrder });
          }}
        />
      </div>
      <SaveRow
        isPending={save.isPending}
        isEdited={isEdited}
        isSaved={save.isSuccess}
        error={save.isError ? saveErrorMessage(save.error, { conflict: copy.tierNameTaken }) : null}
      >
        <button type="button" onClick={onDone} className="btn btn-secondary">
          {copy.cancel}
        </button>
      </SaveRow>
    </Form>
  );
}
