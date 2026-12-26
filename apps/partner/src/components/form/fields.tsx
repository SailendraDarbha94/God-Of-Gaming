'use client';

import {
  useId,
  type HTMLAttributes,
  type HTMLInputAutoCompleteAttribute,
  type ReactNode,
} from 'react';

import { copy } from './copy';
import { useField } from './Form';

interface FieldProps {
  /** The field's path in the validator's issues. */
  path: string;
  label: string;
  hint?: ReactNode;
  isOptional?: boolean;
  className?: string;
}

interface ControlProps {
  id: string;
  'aria-describedby': string | undefined;
  'aria-invalid': boolean;
}

/** The label above, the hint below it, then the control, then what is wrong. */
function Field({
  path,
  label,
  hint,
  isOptional = false,
  className = '',
  children,
}: FieldProps & { children: (control: ControlProps) => ReactNode }) {
  const { id, error } = useField(path);
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [
    ...(error === undefined ? [] : [errorId]),
    ...(hint === undefined ? [] : [hintId]),
  ].join(' ');
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
        {isOptional ? <span className="text-muted font-normal"> ({copy.optional})</span> : null}
      </label>
      {hint === undefined ? null : (
        <p id={hintId} className="text-muted mt-1 text-sm">
          {hint}
        </p>
      )}
      <div className="mt-2">
        {children({
          id,
          'aria-describedby': describedBy === '' ? undefined : describedBy,
          'aria-invalid': error !== undefined,
        })}
      </div>
      {error === undefined ? null : (
        <p id={errorId} className="text-danger mt-2 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}

interface TextProps extends FieldProps {
  value: string;
  onChange: (value: string) => void;
  /** Lines of a longer text; one line without it. */
  rows?: number;
  type?: 'text' | 'tel' | 'url' | 'date' | 'datetime-local';
  inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'];
  autoComplete?: HTMLInputAutoCompleteAttribute;
}

/** No field has a `maxLength`: a longer paste is shown whole, with what is wrong with it. */
export function TextField({
  value,
  onChange,
  rows,
  type = 'text',
  inputMode,
  autoComplete = 'off',
  ...field
}: TextProps) {
  return (
    <Field {...field}>
      {(control) =>
        rows === undefined ? (
          <input
            {...control}
            type={type}
            inputMode={inputMode}
            autoComplete={autoComplete}
            value={value}
            onChange={(event) => {
              onChange(event.target.value);
            }}
            className="field"
          />
        ) : (
          <textarea
            {...control}
            rows={rows}
            value={value}
            onChange={(event) => {
              onChange(event.target.value);
            }}
            className="field"
          />
        )
      }
    </Field>
  );
}

interface SelectProps<T extends string> extends FieldProps {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}

export function SelectField<T extends string>({
  value,
  options,
  onChange,
  ...field
}: SelectProps<T>) {
  return (
    <Field {...field}>
      {(control) => (
        <select
          {...control}
          value={value}
          onChange={(event) => {
            const chosen = options.find((option) => option.value === event.target.value);
            if (chosen !== undefined) {
              onChange(chosen.value);
            }
          }}
          className="field"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

/** A tick box whose whole row is the target. It has no path: a tick alone is never wrong. */
export function Checkbox({
  label,
  isChecked,
  isDisabled = false,
  onChange,
}: {
  label: ReactNode;
  isChecked: boolean;
  isDisabled?: boolean;
  onChange: (isChecked: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
      <input
        type="checkbox"
        checked={isChecked}
        aria-disabled={isDisabled}
        onChange={(event) => {
          if (!isDisabled) {
            onChange(event.target.checked);
          }
        }}
        className="accent-accent size-5 shrink-0"
      />
      <span>{label}</span>
    </label>
  );
}

/** Tick boxes that answer one question together, with what is wrong with the answer. */
export function CheckboxGroup({
  path,
  label,
  children,
}: Pick<FieldProps, 'path' | 'label'> & { children: ReactNode }) {
  const { id, error } = useField(path);
  const errorId = `${id}-error`;
  return (
    // The summary at the top of the form leads here, so it has to take the focus.
    <fieldset
      id={id}
      tabIndex={-1}
      aria-describedby={error === undefined ? undefined : errorId}
      className="min-w-0"
    >
      <legend className="text-sm font-semibold">{label}</legend>
      {children}
      {error === undefined ? null : (
        <p id={errorId} className="text-danger mt-2 text-sm">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** One of a few answers, all in sight. It has no path: any of them is allowed. */
export function ChoiceField<T extends string>({
  label,
  value,
  options,
  onChange,
}: Pick<SelectProps<T>, 'label' | 'value' | 'options' | 'onChange'>) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-semibold">{label}</legend>
      <div className="mt-1 flex flex-wrap gap-x-6">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"
          >
            <input
              type="radio"
              name={name}
              checked={option.value === value}
              onChange={() => {
                onChange(option.value);
              }}
              className="accent-accent size-5 shrink-0"
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
