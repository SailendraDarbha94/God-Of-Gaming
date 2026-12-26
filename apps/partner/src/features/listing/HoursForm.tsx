'use client';

import { isOpenDuring, validateHours, type HHMM, type PartnerCafe } from '@gog/domain';
import { useState } from 'react';

import { Checkbox } from '@/components/form/fields';
import { SaveRow } from '@/components/form/SaveRow';
import { useDraft } from '@/components/form/useForm';
import { BookingsInTheWay } from '@/features/board/BookingsInTheWay';
import { isConflict } from '@/lib/errors';
import { saveErrorMessage } from '@/lib/save-error';

import { copy, timeFieldName } from './copy';
import { closesNextDay, copyToAllDays, timeOptions, toHours, toWeek, type DayDraft } from './hours';
import { useSaveHours } from './queries';

function TimeSelect({
  label,
  name,
  value,
  onChange,
}: {
  label: string;
  /** The label with its day, which a screen reader needs and the row already shows. */
  name: string;
  value: HHMM;
  onChange: (time: HHMM) => void;
}) {
  return (
    <label className="block min-w-0 flex-1 text-sm">
      <span className="text-muted">{label}</span>
      <select
        aria-label={name}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className="field mt-1"
      >
        {timeOptions(value).map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function DayRow({
  day,
  onChange,
  onCopy,
}: {
  day: DayDraft;
  onChange: (change: Partial<DayDraft>) => void;
  onCopy: () => void;
}) {
  const { name } = day;
  return (
    <li className="py-4">
      <fieldset>
        <legend className="font-semibold">{name}</legend>
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <Checkbox
            label={day.isOpen ? copy.open : copy.closed}
            isChecked={day.isOpen}
            onChange={(isOpen) => {
              onChange({ isOpen });
            }}
          />
          <button
            type="button"
            onClick={onCopy}
            aria-label={`${copy.copyToAllDays}: ${name}`}
            className="text-link text-sm"
          >
            {copy.copyToAllDays}
          </button>
        </div>
        {day.isOpen ? (
          <div className="mt-1 flex items-start gap-3">
            <TimeSelect
              label={copy.opensAt}
              name={timeFieldName(name, copy.opensAt)}
              value={day.opensAt}
              onChange={(opensAt) => {
                onChange({ opensAt });
              }}
            />
            <TimeSelect
              label={closesNextDay(day) ? `${copy.closesAt} ${copy.nextDay}` : copy.closesAt}
              name={timeFieldName(
                name,
                closesNextDay(day) ? `${copy.closesAt} ${copy.nextDay}` : copy.closesAt,
              )}
              value={day.closesAt}
              onChange={(closesAt) => {
                onChange({ closesAt });
              }}
            />
          </div>
        ) : null}
      </fieldset>
    </li>
  );
}

/** The week, saved whole. */
export function HoursForm({ cafe }: { cafe: PartnerCafe }) {
  const { draft, isEdited, edit, release } = useDraft({ week: toWeek(cafe.hours) });
  const save = useSaveHours(cafe.id);
  // Every choice on offer is allowed, except keeping a time that was off the grid to begin with.
  const [offGrid, setOffGrid] = useState<string | null>(null);
  const { week } = draft;
  const refused = isConflict(save.error) ? save.variables : undefined;

  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (save.isPending) {
            return;
          }
          const hours = validateHours(toHours(week));
          setOffGrid(hours.ok ? null : copy.hoursOffGrid);
          if (hours.ok) {
            save.mutate(hours.value, {
              onSuccess: () => {
                release(draft);
              },
            });
          }
        }}
      >
        <p className="text-muted text-sm">{copy.hoursLead}</p>
        <ul className="divide-border mt-2 divide-y">
          {week.map((day) => (
            <DayRow
              key={day.weekday}
              day={day}
              onChange={(change) => {
                edit({
                  week: week.map((other) =>
                    other.weekday === day.weekday ? { ...other, ...change } : other,
                  ),
                });
              }}
              onCopy={() => {
                edit({ week: copyToAllDays(week, day) });
              }}
            />
          ))}
        </ul>
        <SaveRow
          isPending={save.isPending}
          isEdited={isEdited}
          isSaved={save.isSuccess}
          error={
            offGrid ?? (save.isError && refused === undefined ? saveErrorMessage(save.error) : null)
          }
        />
      </form>
      {refused === undefined ? null : (
        <BookingsInTheWay
          cafe={cafe}
          refusal={copy.hoursConflict}
          isInTheWay={({ startsAt, endsAt }) => !isOpenDuring(refused, startsAt, endsAt)}
        />
      )}
    </>
  );
}
