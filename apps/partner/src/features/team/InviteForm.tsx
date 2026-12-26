'use client';

import {
  CafeMemberRole,
  normaliseIndianMobileInput,
  phoneDigits,
  toIndianMobileE164,
  validateInvite,
  type Uuid,
} from '@gog/domain';

import { SelectField, TextField } from '@/components/form/fields';
import { Form } from '@/components/form/Form';
import { SaveRow } from '@/components/form/SaveRow';
import { useDraft, useForm } from '@/components/form/useForm';
import { saveErrorMessage } from '@/lib/save-error';

import { copy, invitedMessage, ROLE_LABELS } from './copy';
import { useInvite } from './queries';

const ROLE_OPTIONS = CafeMemberRole.options.map((role) => ({
  value: role,
  label: ROLE_LABELS[role],
}));

interface Props {
  cafeId: Uuid;
  /** A cafe's first invitation is its owner's; after that, most are for staff. */
  firstRole: CafeMemberRole;
}

export function InviteForm({ cafeId, firstRole }: Props) {
  const { draft, isEdited, edit, release } = useDraft({ phone: '', role: firstRole });
  const invite = useInvite(cafeId);
  const phone = toIndianMobileE164(draft.phone) ?? '';
  const form = useForm(validateInvite({ cafeId, phone, role: draft.role }), {
    isPending: invite.isPending,
    onValid: (input) => {
      invite.mutate(input, {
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
      nameOf={() => copy.phone}
      onSubmit={form.submit}
    >
      <div className="grid gap-6">
        <TextField
          path="phone"
          label={copy.phone}
          hint={copy.phoneHint}
          type="tel"
          inputMode="numeric"
          value={draft.phone}
          onChange={(text) => {
            edit({ phone: normaliseIndianMobileInput(text) });
          }}
        />
        <SelectField
          path="role"
          label={copy.role}
          hint={copy.roleHint}
          value={draft.role}
          options={ROLE_OPTIONS}
          onChange={(role) => {
            edit({ role });
          }}
        />
      </div>
      <SaveRow
        isPending={invite.isPending}
        isEdited={isEdited}
        isSaved={invite.isSuccess}
        label={copy.invite}
        savedMessage={invitedMessage(phoneDigits(invite.variables?.phone ?? ''))}
        error={
          invite.isError ? saveErrorMessage(invite.error, { conflict: copy.alreadyThere }) : null
        }
      />
    </Form>
  );
}
