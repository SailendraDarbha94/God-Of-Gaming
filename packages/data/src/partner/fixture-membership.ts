import {
  addMinutes,
  CafeInvite,
  CafeMember,
  INVITE_RULES,
  PartnerError,
  phoneDigits,
  validateInvite,
  type CafeMemberRole,
  type InviteInput,
  type PartnerRole,
  type Uuid,
} from '@gog/domain';
import { settle } from '../fixtures/settle';
import type { StoredInvite, StoredMembership } from '../fixtures/world';
import { accepted, FixturePartnerSource } from './fixture-source';
import type { MembershipRepository } from './repositories';

const EDITORS: readonly PartnerRole[] = ['owner', 'operator'];
const EVERY_ROLE: readonly PartnerRole[] = ['owner', 'staff', 'operator'];
const MINUTES_PER_DAY = 24 * 60;

/** The membership functions of spec 03 over a fixture world, step by step; no audit log. */
export class FixtureMembershipRepository
  extends FixturePartnerSource
  implements MembershipRepository
{
  listMembers(cafeId: Uuid): Promise<CafeMember[]> {
    return settle(() => {
      const caller = this.requireCaller();
      this.world.requireCafeRole(caller, cafeId, EDITORS);
      return this.members(cafeId)
        .sort(
          (a, b) =>
            Number(b.role === 'owner') - Number(a.role === 'owner') ||
            Date.parse(a.joinedAt) - Date.parse(b.joinedAt) ||
            a.userId.localeCompare(b.userId),
        )
        .map((member) =>
          CafeMember.parse({
            userId: member.userId,
            role: member.role,
            // Fixture accounts have no profile, so nobody here has set a name.
            displayName: null,
            phoneLast4: member.phone.slice(-4),
            joinedAt: member.joinedAt,
            isSelf: member.userId === caller.userId,
          }),
        );
    });
  }

  listInvites(cafeId: Uuid): Promise<CafeInvite[]> {
    return settle(() => {
      this.world.requireCafeRole(this.requireCaller(), cafeId, EDITORS);
      return this.openInvites(cafeId)
        .filter((invite) => !this.hasExpired(invite))
        .sort(
          (a, b) => Date.parse(a.invitedAt) - Date.parse(b.invitedAt) || a.id.localeCompare(b.id),
        )
        .map((invite) => CafeInvite.parse(invite));
    });
  }

  invite(input: InviteInput): Promise<Uuid> {
    return settle(() => {
      this.world.requireCafeRole(this.requireCaller(), input.cafeId, EDITORS);
      const { cafeId, role, phone: e164 } = accepted(validateInvite(input));
      const phone = phoneDigits(e164);
      if (this.members(cafeId).some((member) => member.phone === phone)) {
        throw new PartnerError('conflict', 'phone: this number already belongs to a member');
      }
      const now = this.now();
      const earlier = this.openInvites(cafeId).find((invite) => invite.phone === phone);
      if (earlier !== undefined) {
        if (!this.hasExpired(earlier)) {
          throw new PartnerError('conflict', 'phone: this number already has a pending invite');
        }
        earlier.revokedAt = now;
      }
      const id = this.world.nextId('invite');
      this.world.invites.push({
        id,
        cafeId,
        phone,
        role,
        invitedAt: now,
        expiresAt: addMinutes(now, INVITE_RULES.expiryDays * MINUTES_PER_DAY),
        acceptedAt: null,
        revokedAt: null,
      });
      return id;
    });
  }

  revokeInvite(inviteId: Uuid): Promise<void> {
    return settle(() => {
      const caller = this.requireCaller();
      const invite = this.world.invites.find((candidate) => candidate.id === inviteId);
      if (invite === undefined) {
        throw new PartnerError('not_found', 'invite not found');
      }
      this.world.requireCafeRole(caller, invite.cafeId, EDITORS);
      if (invite.acceptedAt !== null || invite.revokedAt !== null) {
        throw new PartnerError('invalid_state', 'the invite is already accepted or revoked');
      }
      invite.revokedAt = this.now();
    });
  }

  removeMember(cafeId: Uuid, userId: Uuid): Promise<void> {
    return settle(() => {
      const caller = this.requireCaller();
      const role = this.world.requireCafeRole(caller, cafeId, EVERY_ROLE);
      const isSelf = userId === caller.userId;
      if (role === 'staff' && !isSelf) {
        throw new PartnerError('forbidden', 'staff may only remove themselves');
      }
      const member = this.requireMember(cafeId, userId);
      this.protectOwner(member, role, isSelf);
      this.world.memberships.splice(this.world.memberships.indexOf(member), 1);
    });
  }

  setMemberRole(cafeId: Uuid, userId: Uuid, role: CafeMemberRole): Promise<void> {
    return settle(() => {
      const caller = this.requireCaller();
      const callerRole = this.world.requireCafeRole(caller, cafeId, EDITORS);
      const member = this.requireMember(cafeId, userId);
      if (member.role !== role) {
        this.protectOwner(member, callerRole, userId === caller.userId);
        member.role = role;
      }
    });
  }

  /** Before an owner stops being one: another owner needs an operator, and one owner must stay. */
  private protectOwner(member: StoredMembership, callerRole: PartnerRole, isSelf: boolean): void {
    if (member.role !== 'owner') {
      return;
    }
    if (callerRole !== 'operator' && !isSelf) {
      throw new PartnerError('forbidden', 'only an operator removes or demotes another owner');
    }
    const others = this.members(member.cafeId).filter(
      (other) => other.role === 'owner' && other !== member,
    );
    if (others.length === 0) {
      throw new PartnerError('last_owner', 'the cafe would be left without an owner');
    }
  }

  private requireMember(cafeId: Uuid, userId: Uuid): StoredMembership {
    const member = this.world.membership(cafeId, userId);
    if (member === undefined) {
      throw new PartnerError('not_found', 'member not found');
    }
    return member;
  }

  private members(cafeId: Uuid): StoredMembership[] {
    return this.world.memberships.filter((membership) => membership.cafeId === cafeId);
  }

  /** Neither accepted nor revoked, though it may have expired: a number has at most one per cafe. */
  private openInvites(cafeId: Uuid): StoredInvite[] {
    return this.world.invites.filter(
      (invite) =>
        invite.cafeId === cafeId && invite.acceptedAt === null && invite.revokedAt === null,
    );
  }

  private hasExpired(invite: StoredInvite): boolean {
    return Date.parse(invite.expiresAt) <= Date.parse(this.now());
  }
}
