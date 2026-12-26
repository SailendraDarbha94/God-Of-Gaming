'use client';

import { validateStation, type PartnerCafe, type Station } from '@gog/domain';
import { useState } from 'react';

import { ConfirmButton } from '@/components/ConfirmButton';
import { Checkbox, TextField } from '@/components/form/fields';
import { Form } from '@/components/form/Form';
import { SaveRow } from '@/components/form/SaveRow';
import { useDraft, useForm } from '@/components/form/useForm';
import { useInPlace } from '@/components/useInPlace';
import { saveErrorMessage } from '@/lib/save-error';

import { copy, deleteStationQuestion } from './copy';
import { useDeleteStation, useUpdateStation } from './queries';
import { ServiceSwitch } from './ServiceSwitch';

interface Props {
  cafe: PartnerCafe;
  station: Station;
}

function RenameForm({ cafe, station, onDone }: Props & { onDone: () => void }) {
  const { draft, isEdited, edit } = useDraft({ label: station.label });
  const save = useUpdateStation(cafe.id, station.id);
  const form = useForm(validateStation({ ...draft, isAppBookable: station.isAppBookable }), {
    isPending: save.isPending,
    onValid: (input) => {
      save.mutate(input, { onSuccess: onDone });
    },
  });
  return (
    <Form
      issues={form.issues}
      failedAttempts={form.failedAttempts}
      nameOf={() => copy.label}
      onSubmit={form.submit}
      className="w-full"
    >
      <TextField
        path="label"
        label={copy.label}
        value={draft.label}
        onChange={(label) => {
          edit({ label });
        }}
      />
      <SaveRow
        isPending={save.isPending}
        isEdited={isEdited}
        isSaved={save.isSuccess}
        error={save.isError ? saveErrorMessage(save.error, { conflict: copy.oneLabelTaken }) : null}
      >
        <button type="button" onClick={onDone} className="btn btn-secondary">
          {copy.cancel}
        </button>
      </SaveRow>
    </Form>
  );
}

/** One station. The pledge to the app saves as it is ticked; the label has its own small form. */
export function StationRow({ cafe, station }: Props) {
  const { isOpen, open, close, openerRef, contentRef } = useInPlace();
  // What was just ticked, until the cafe says the same.
  const [ticked, setTicked] = useState<boolean | null>(null);
  if (ticked === station.isAppBookable) {
    setTicked(null);
  }
  const pledge = useUpdateStation(cafe.id, station.id);
  const remove = useDeleteStation(cafe.id, station.id);
  const error = pledge.isError
    ? saveErrorMessage(pledge.error)
    : remove.isError
      ? saveErrorMessage(remove.error, { conflict: copy.stationBooked })
      : null;

  if (isOpen) {
    return (
      <li className="py-3">
        <div ref={contentRef}>
          <RenameForm cafe={cafe} station={station} onDone={close} />
        </div>
      </li>
    );
  }
  return (
    <li className="py-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="min-w-20 font-semibold">{station.label}</span>
        <Checkbox
          label={
            <>
              <span className="sr-only">{station.label}: </span>
              {copy.soldInApp}
            </>
          }
          isChecked={ticked ?? station.isAppBookable}
          isDisabled={pledge.isPending}
          onChange={(isAppBookable) => {
            setTicked(isAppBookable);
            pledge.mutate(
              { label: station.label, isAppBookable },
              {
                onError: () => {
                  setTicked(null);
                },
              },
            );
          }}
        />
        <ServiceSwitch cafe={cafe} station={station} />
        <div className="ml-auto flex flex-wrap gap-2">
          <button
            ref={openerRef}
            type="button"
            aria-label={`${copy.rename} ${station.label}`}
            onClick={open}
            className="btn btn-secondary"
          >
            {copy.rename}
          </button>
          <ConfirmButton
            label={copy.delete}
            name={`${copy.delete} ${station.label}`}
            question={deleteStationQuestion(station.label)}
            confirmLabel={copy.delete}
            isPending={remove.isPending}
            onConfirm={() => {
              remove.mutate();
            }}
          />
        </div>
      </div>
      <p role="alert" className="text-danger text-sm empty:hidden">
        {error}
      </p>
    </li>
  );
}
