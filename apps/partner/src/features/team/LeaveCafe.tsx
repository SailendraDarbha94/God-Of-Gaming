'use client';

import type { PartnerCafeSummary, Uuid } from '@gog/domain';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

import { ConfirmButton } from '@/components/ConfirmButton';
import { cafeKeys } from '@/features/cafes/queries';
import { getRepositories } from '@/lib/repositories';
import { saveErrorMessage } from '@/lib/save-error';

import { copy, leaveLabel, leaveQuestion } from './copy';

interface Props {
  cafe: PartnerCafeSummary;
  userId: Uuid;
  onLeft: () => void;
}

/** For the account menu, inside a cafe: anyone may leave it, except its only owner. */
export function LeaveCafe({ cafe, userId, onLeft }: Props) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const leave = useMutation({
    mutationFn: () => getRepositories().membership.removeMember(cafe.id, userId),
    onSuccess: () => {
      // Away from the cafe first, so its screen has no time to say that it is gone.
      router.replace('/cafes');
      onLeft();
      return queryClient.invalidateQueries({ queryKey: cafeKeys.mine });
    },
  });
  return (
    <div className="has-[[role=group]]:px-3 has-[[role=group]]:py-2">
      <ConfirmButton
        label={leave.isPending ? copy.leaving : leaveLabel(cafe.name)}
        question={leaveQuestion(cafe.name)}
        confirmLabel={copy.leave}
        className="menu-item font-semibold"
        isPending={leave.isPending}
        onConfirm={() => {
          leave.mutate();
        }}
      />
      {leave.isError ? (
        <p role="alert" className="text-danger px-3 py-2 text-sm">
          {saveErrorMessage(leave.error, { last_owner: copy.onlyOwner })}
        </p>
      ) : null}
    </div>
  );
}
