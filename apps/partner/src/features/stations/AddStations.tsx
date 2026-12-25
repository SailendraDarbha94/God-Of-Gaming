'use client';

import type { PartnerTier, Uuid } from '@gog/domain';

import { TextField } from '@/components/form/fields';
import { Form } from '@/components/form/Form';
import { SaveRow } from '@/components/form/SaveRow';
import { useDraft, useForm } from '@/components/form/useForm';
import { saveErrorMessage } from '@/lib/save-error';

import { copy, stationsAdded } from './copy';
import { parseLabels } from './labels';
import { useAddStations } from './queries';

const EMPTY = { labels: '' };

export function AddStations({ cafeId, tier }: { cafeId: Uuid; tier: PartnerTier }) {
  const { draft, isEdited, edit, release } = useDraft(EMPTY);
  const add = useAddStations(cafeId, tier.id);
  const form = useForm(parseLabels(draft.labels), {
    isPending: add.isPending,
    onValid: (labels) => {
      add.mutate(labels, {
        onSuccess: () => {
          release(draft);
        },
      });
    },
  });
  return (
    <Form
      issues={form.issues}
      failedAttempts={form.failedAttempts}
      nameOf={() => copy.labels}
      onSubmit={form.submit}
    >
      <TextField
        path="labels"
        label={`${copy.addStations}: ${tier.name}`}
        hint={copy.labelsHint}
        rows={3}
        value={draft.labels}
        onChange={(labels) => {
          edit({ labels });
        }}
      />
      <SaveRow
        isPending={add.isPending}
        isEdited={isEdited}
        isSaved={add.isSuccess}
        label={copy.addStations}
        savedMessage={stationsAdded(add.data?.length ?? 0)}
        error={add.isError ? saveErrorMessage(add.error, { conflict: copy.labelTaken }) : null}
      />
    </Form>
  );
}
