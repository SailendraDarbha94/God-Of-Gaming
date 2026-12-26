import type { CafeMember, CafeMemberRole, PartnerRole } from '@gog/domain';

/** Whether to offer changing or removing a member; the database decides whether it is allowed. */
export function canManage(
  member: Pick<CafeMember, 'role' | 'isSelf'>,
  viewer: PartnerRole,
): boolean {
  return (
    viewer === 'operator' || (viewer === 'owner' && (member.role === 'staff' || member.isSelf))
  );
}

/** The role "Change role" gives, there being two. */
export function otherRole(role: CafeMemberRole): CafeMemberRole {
  return role === 'owner' ? 'staff' : 'owner';
}
