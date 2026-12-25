'use client';

import type { FieldIssue, Result } from '@gog/domain';
import { useState } from 'react';

export interface FormState {
  issues: readonly FieldIssue[];
  failedAttempts: number;
  submit: () => void;
}

/**
 * Validates while someone types and says nothing until they first try to save; from then on each
 * message goes as its field is put right. `result` is the draft run through its `@gog/domain`
 * validator. A second press while the first is still saving does nothing.
 */
export function useForm<T>(
  result: Result<T, FieldIssue[]>,
  save: { isPending: boolean; onValid: (value: T) => void },
): FormState {
  const [failedAttempts, setFailedAttempts] = useState(0);
  return {
    issues: failedAttempts === 0 || result.ok ? [] : result.error,
    failedAttempts,
    submit: () => {
      if (save.isPending) {
        return;
      }
      if (result.ok) {
        setFailedAttempts(0);
        save.onValid(result.value);
      } else {
        setFailedAttempts((count) => count + 1);
      }
    },
  };
}

export interface Draft<T> {
  draft: T;
  isEdited: boolean;
  edit: (change: Partial<T>) => void;
  /** Lets go of what was just saved, but keeps anything typed since. */
  release: (saved: T) => void;
}

/**
 * What a form shows: `saved` until someone edits it, and from then on their version, which no refresh
 * in the background overwrites.
 */
export function useDraft<T extends object>(saved: T): Draft<T> {
  const [edits, setEdits] = useState<T | null>(null);
  return {
    draft: edits ?? saved,
    isEdited: edits !== null,
    edit: (change) => {
      setEdits((current) => ({ ...(current ?? saved), ...change }));
    },
    release: (submitted) => {
      setEdits((current) => (current === submitted ? null : current));
    },
  };
}
