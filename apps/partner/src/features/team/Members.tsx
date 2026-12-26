'use client';

import type { CafeMember, PartnerCafe } from '@gog/domain';

import { Badge } from '@/components/Badge';
import { ConfirmButton } from '@/components/ConfirmButton';
import { formatFullDate } from '@/lib/format';
import { saveErrorMessage } from '@/lib/save-error';

import {
  changeRoleLabel,
  changeRoleQuestion,
  copy,
  endsIn,
  removeQuestion,
  ROLE_LABELS,
  whoIs,
} from './copy';
import { canManage, otherRole } from './members';
import { useRemoveMember, useSetMemberRole } from './queries';

function MemberActions({ cafe, member }: { cafe: PartnerCafe; member: CafeMember }) {
  const setRole = useSetMemberRole(cafe.id, member.userId);
  const remove = useRemoveMember(cafe.id);
  const isPending = setRole.isPending || remove.isPending;
  const nextRole = otherRole(member.role);
  const error = setRole.error ?? remove.error;
  return (
    <>
      <div className="mt-2 flex flex-wrap gap-2">
        <ConfirmButton
          label={changeRoleLabel(nextRole)}
          name={`${changeRoleLabel(nextRole)}: ${whoIs(member)}`}
          question={changeRoleQuestion(member, nextRole)}
          confirmLabel={changeRoleLabel(nextRole)}
          isPending={isPending}
          onConfirm={() => {
            remove.reset();
            setRole.mutate(nextRole);
          }}
        />
        <ConfirmButton
          label={member.isSelf ? copy.leave : copy.remove}
          name={`${member.isSelf ? copy.leave : copy.remove}: ${whoIs(member)}`}
          question={removeQuestion(member, cafe.name)}
          confirmLabel={member.isSelf ? copy.leave : copy.remove}
          isPending={isPending}
          onConfirm={() => {
            setRole.reset();
            remove.mutate(member.userId);
          }}
        />
      </div>
      <p role="alert" className="text-danger mt-2 text-sm empty:hidden">
        {error === null ? null : saveErrorMessage(error, { last_owner: copy.lastOwner })}
      </p>
    </>
  );
}

export function Members({ cafe, members }: { cafe: PartnerCafe; members: CafeMember[] }) {
  if (members.length === 0) {
    return <p className="text-muted">{copy.noMembers}</p>;
  }
  return (
    <ul className="divide-border divide-y">
      {members.map((member) => (
        <li key={member.userId} className="py-3">
          <p className="flex flex-wrap items-center gap-2">
            <span className="text-base font-semibold">{member.displayName ?? copy.member}</span>
            <Badge tone="neutral">{ROLE_LABELS[member.role]}</Badge>
            {member.isSelf ? <Badge tone="accent">{copy.you}</Badge> : null}
          </p>
          <p className="text-muted mt-1">
            A {endsIn(member.phoneLast4)}. Joined {formatFullDate(member.joinedAt)}.
          </p>
          {canManage(member, cafe.role) ? (
            <MemberActions cafe={cafe} member={member} />
          ) : (
            <p className="text-muted mt-2">{copy.askFounder}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
