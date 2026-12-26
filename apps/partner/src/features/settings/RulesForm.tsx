'use client';

import {
  CAFE_BOOKING_RULES,
  formatDuration,
  validateAppBookingRules,
  type PartnerCafe,
} from '@gog/domain';

import { SelectField, TextField } from '@/components/form/fields';
import { Form } from '@/components/form/Form';
import { SaveRow } from '@/components/form/SaveRow';
import { useDraft, useForm } from '@/components/form/useForm';
import { Panel } from '@/features/cafes/summaries';
import { numberFrom } from '@/lib/numbers';
import { saveErrorMessage } from '@/lib/save-error';

import { copy, rulesSummary } from './copy';
import { useSaveRules } from './queries';

const { noticeMinMinutes, noticeMaxMinutes, noticeStepMinutes } = CAFE_BOOKING_RULES;
const NOTICE_OPTIONS = Array.from(
  { length: (noticeMaxMinutes - noticeMinMinutes) / noticeStepMinutes + 1 },
  (_, step) => noticeMinMinutes + step * noticeStepMinutes,
).map((minutes) => ({ value: String(minutes), label: formatDuration(minutes) }));

function Editor({ cafe }: { cafe: PartnerCafe }) {
  const { draft, isEdited, edit, release } = useDraft({
    notice: String(cafe.appNoticeMinutes),
    grace: String(cafe.noShowGraceMinutes),
  });
  const save = useSaveRules(cafe.id);
  const rules = validateAppBookingRules({
    noticeMinutes: numberFrom(draft.notice),
    noShowGraceMinutes: numberFrom(draft.grace),
  });
  const form = useForm(rules, {
    isPending: save.isPending,
    onValid: (input) => {
      save.mutate(input, {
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
      nameOf={(path) => (path === 'noticeMinutes' ? copy.notice : copy.grace)}
      onSubmit={form.submit}
      className="mt-4"
    >
      <div className="grid gap-5">
        <SelectField
          path="noticeMinutes"
          label={copy.notice}
          hint={copy.noticeHint}
          value={draft.notice}
          options={NOTICE_OPTIONS}
          onChange={(notice) => {
            edit({ notice });
          }}
        />
        <TextField
          path="noShowGraceMinutes"
          label={copy.grace}
          hint={copy.graceHint}
          inputMode="numeric"
          value={draft.grace}
          onChange={(grace) => {
            edit({ grace });
          }}
        />
      </div>
      <SaveRow
        isPending={save.isPending}
        isEdited={isEdited}
        isSaved={save.isSuccess}
        error={save.isError ? saveErrorMessage(save.error) : null}
      />
    </Form>
  );
}

/** How soon the app may sell a start, and how late a squad may be; staff may read it. */
export function RulesForm({ cafe }: { cafe: PartnerCafe }) {
  return (
    <Panel title={copy.rules}>
      {cafe.role === 'staff' ? (
        <p>{rulesSummary(cafe.appNoticeMinutes, cafe.noShowGraceMinutes)}</p>
      ) : (
        <>
          <p className="text-muted">{copy.rulesLead}</p>
          <Editor cafe={cafe} />
        </>
      )}
    </Panel>
  );
}
