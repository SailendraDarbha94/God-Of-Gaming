import type { CafeInvite, CafeMember, CafeMemberRole, InviteInput, Uuid } from '@gog/domain';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useCafeWrite } from '@/features/cafes/queries';
import { getRepositories } from '@/lib/repositories';

export function useMembers(cafeId: Uuid): UseQueryResult<CafeMember[]> {
  return useQuery({
    queryKey: ['members', cafeId],
    queryFn: () => getRepositories().membership.listMembers(cafeId),
  });
}

export function useInvites(cafeId: Uuid): UseQueryResult<CafeInvite[]> {
  return useQuery({
    queryKey: ['invites', cafeId],
    queryFn: () => getRepositories().membership.listInvites(cafeId),
  });
}

export function useInvite(cafeId: Uuid) {
  return useCafeWrite(cafeId, ({ membership }, input: InviteInput) => membership.invite(input));
}

export function useRevokeInvite(cafeId: Uuid) {
  return useCafeWrite(cafeId, ({ membership }, inviteId: Uuid) =>
    membership.revokeInvite(inviteId),
  );
}

export function useSetMemberRole(cafeId: Uuid, userId: Uuid) {
  return useCafeWrite(cafeId, ({ membership }, role: CafeMemberRole) =>
    membership.setMemberRole(cafeId, userId, role),
  );
}

export function useRemoveMember(cafeId: Uuid) {
  return useCafeWrite(cafeId, ({ membership }, userId: Uuid) =>
    membership.removeMember(cafeId, userId),
  );
}
