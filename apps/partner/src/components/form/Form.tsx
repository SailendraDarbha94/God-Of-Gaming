'use client';

import type { FieldIssue } from '@gog/domain';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';

import { copy } from './copy';

interface FormContextValue {
  /** The id of the control for a field, so the summary can lead to it. */
  idOf: (path: string) => string;
  /** The first thing wrong with a field. */
  errorOf: (path: string) => string | undefined;
}

const FormContext = createContext<FormContextValue | null>(null);

export function useField(path: string): { id: string; error: string | undefined } {
  const form = useContext(FormContext);
  if (form === null) {
    throw new Error('A field must be inside a Form');
  }
  return { id: form.idOf(path), error: form.errorOf(path) };
}

interface Props {
  /** What is wrong, by field path; empty until the first attempt to save (`useForm`). */
  issues: readonly FieldIssue[];
  /** Counts the attempts that failed; each one moves the focus to the summary. */
  failedAttempts: number;
  /** What the summary calls a field, usually its label. */
  nameOf: (path: string) => string;
  onSubmit: () => void;
  children: ReactNode;
  className?: string;
}

/** A form that lists what is wrong at the top, with the focus there, and next to each field. */
export function Form({ issues, failedAttempts, nameOf, onSubmit, children, className }: Props) {
  const formId = useId();
  const summary = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (failedAttempts > 0) {
      summary.current?.focus();
    }
  }, [failedAttempts]);

  const context = useMemo<FormContextValue>(
    () => ({
      idOf: (path) => `${formId}-${path}`,
      errorOf: (path) => issues.find((issue) => issue.path === path)?.message,
    }),
    [formId, issues],
  );

  return (
    <FormContext.Provider value={context}>
      <form
        noValidate
        className={className}
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        {issues.length === 0 ? null : (
          <div
            ref={summary}
            tabIndex={-1}
            role="group"
            aria-label={copy.summaryTitle}
            className="border-danger mb-6 rounded-md border px-4 py-3 text-sm"
          >
            <p className="font-semibold">{copy.summaryTitle}</p>
            <ul className="mt-1">
              {issues.map((issue) => (
                <li key={`${issue.path} ${issue.code} ${issue.message}`}>
                  <a
                    href={`#${context.idOf(issue.path)}`}
                    className="text-link"
                    onClick={(event) => {
                      event.preventDefault();
                      document.getElementById(context.idOf(issue.path))?.focus();
                    }}
                  >
                    {nameOf(issue.path)}: {issue.message}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
        {children}
      </form>
    </FormContext.Provider>
  );
}
