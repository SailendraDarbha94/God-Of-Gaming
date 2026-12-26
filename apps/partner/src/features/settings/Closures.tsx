'use client';

import type { CafeClosure, ClosureInput, PartnerBooking, PartnerCafe } from '@gog/domain';

import { ConfirmButton } from '@/components/ConfirmButton';
import { ChoiceField, TextField } from '@/components/form/fields';
import { Form } from '@/components/form/Form';
import { SaveRow } from '@/components/form/SaveRow';
import { useDraft, useForm } from '@/components/form/useForm';
import { useFocusAfterChange } from '@/components/useFocusAfterChange';
import { BookingsInTheWay } from '@/features/board/BookingsInTheWay';
import { Panel } from '@/features/cafes/summaries';
import { isConflict } from '@/lib/errors';
import { formatPeriod } from '@/lib/format';
import { saveErrorMessage } from '@/lib/save-error';
import { useNow } from '@/lib/useNow';

import { NEW_CLOSURE, toClosure } from './closures';
import { copy, removeQuestion } from './copy';
import { useAddClosure, useRemoveClosure } from './queries';

const LENGTH_OPTIONS = [
  { value: 'all_day', label: copy.allDay },
  { value: 'hours', label: copy.someHours },
] as const;

const FIELD_NAMES: Readonly<Record<string, string>> = {
  day: copy.day,
  startsAt: copy.startsAt,
  endsAt: copy.endsAt,
  note: copy.note,
};

function ClosureRow({ cafe, closure }: { cafe: PartnerCafe; closure: CafeClosure }) {
  const remove = useRemoveClosure(cafe.id);
  const period = formatPeriod(closure);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="font-semibold">{period}</p>
        {closure.note === null ? null : <p className="text-muted">{closure.note}</p>}
      </div>
      {cafe.role === 'staff' ? null : (
        <ConfirmButton
          label={copy.remove}
          name={`${copy.remove}: ${period}`}
          question={removeQuestion(period)}
          confirmLabel={copy.remove}
          isPending={remove.isPending}
          onConfirm={() => {
            remove.mutate(closure.id);
          }}
        />
      )}
      <p role="alert" className="text-danger w-full empty:hidden">
        {remove.isError ? saveErrorMessage(remove.error) : null}
      </p>
    </li>
  );
}

/** Half-open, as the database has it: one that ends when the closure begins is not in the way. */
function overlaps({ startsAt, endsAt }: ClosureInput) {
  return (booking: PartnerBooking) =>
    Date.parse(booking.startsAt) < Date.parse(endsAt) &&
    Date.parse(booking.endsAt) > Date.parse(startsAt);
}

function AddClosure({ cafe }: { cafe: PartnerCafe }) {
  const now = useNow();
  const { draft, isEdited, edit, release } = useDraft(NEW_CLOSURE);
  const add = useAddClosure(cafe.id);
  const form = useForm(toClosure(draft, cafe, now), {
    isPending: add.isPending,
    onValid: (closure) => {
      add.mutate(closure, {
        onSuccess: () => {
          release(draft);
        },
      });
    },
  });
  const refused = isConflict(add.error) ? add.variables : undefined;
  return (
    <>
      <Form
        issues={form.issues}
        failedAttempts={form.failedAttempts}
        nameOf={(path) => FIELD_NAMES[path] ?? copy.closures}
        onSubmit={form.submit}
      >
        <div className="grid gap-5">
          <ChoiceField
            label={copy.howLong}
            value={draft.length}
            options={LENGTH_OPTIONS}
            onChange={(length) => {
              edit({ length });
            }}
          />
          {draft.length === 'all_day' ? (
            <TextField
              path="day"
              label={copy.day}
              hint={copy.dayHint}
              type="date"
              value={draft.day}
              onChange={(day) => {
                edit({ day });
              }}
            />
          ) : (
            <>
              <TextField
                path="startsAt"
                label={copy.startsAt}
                type="datetime-local"
                value={draft.startsAt}
                onChange={(startsAt) => {
                  edit({ startsAt });
                }}
              />
              <TextField
                path="endsAt"
                label={copy.endsAt}
                hint={copy.endsAtHint}
                type="datetime-local"
                value={draft.endsAt}
                onChange={(endsAt) => {
                  edit({ endsAt });
                }}
              />
            </>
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
          isPending={add.isPending}
          isEdited={isEdited}
          isSaved={add.isSuccess}
          label={copy.add}
          savedMessage={copy.added}
          error={add.isError && refused === undefined ? saveErrorMessage(add.error) : null}
        />
      </Form>
      {refused === undefined ? null : (
        <BookingsInTheWay
          cafe={cafe}
          refusal={copy.closureInTheWay}
          isInTheWay={overlaps(refused)}
        />
      )}
    </>
  );
}

/** When the app sells nothing whatever the weekly hours say; staff may read them. */
export function Closures({ cafe }: { cafe: PartnerCafe }) {
  const list = useFocusAfterChange<HTMLDivElement>(cafe.closures.length);
  return (
    <Panel title={copy.closures}>
      <p className="text-muted">{copy.closuresLead}</p>
      <div ref={list} tabIndex={-1}>
        {cafe.closures.length === 0 ? (
          <p className="mt-3">{copy.noClosures}</p>
        ) : (
          <ul className="divide-border mt-1 divide-y">
            {cafe.closures.map((closure) => (
              <ClosureRow key={closure.id} cafe={cafe} closure={closure} />
            ))}
          </ul>
        )}
      </div>
      {cafe.role === 'staff' ? null : (
        <div className="border-border mt-4 border-t pt-4">
          <h3 className="mb-3 font-semibold">{copy.addTitle}</h3>
          <AddClosure cafe={cafe} />
        </div>
      )}
    </Panel>
  );
}
