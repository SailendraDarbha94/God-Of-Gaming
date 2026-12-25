import type { PartnerCafe, PartnerCafeSummary, Uuid } from '@gog/domain';
import type { AuthSession } from '../auth/gateway';
import { settle } from '../fixtures/settle';
import { FixturePartnerSource } from './fixture-source';
import type { AcceptedInvite, PartnerRepository } from './repositories';

/** `is_platform_operator`, `accept_cafe_invites`, `partner_cafes` and `partner_cafe` over a world (ADR 0012). */
export class FixturePartnerRepository extends FixturePartnerSource implements PartnerRepository {
  isOperator(): Promise<boolean> {
    return settle(() => this.world.isPlatformOperator(this.requireCaller()));
  }

  acceptInvites(): Promise<AcceptedInvite[]> {
    return settle(() => this.join(this.requireCaller()));
  }

  listMyCafes(): Promise<PartnerCafeSummary[]> {
    return settle(() => this.world.partnerCafes(this.requireCaller(), this.now()));
  }

  getCafe(cafeId: Uuid): Promise<PartnerCafe> {
    return settle(() => this.world.partnerCafe(this.requireCaller(), cafeId, this.now()));
  }

  /**
   * Every pending invite to the caller's number becomes a membership. Returns the memberships it
   * created, so someone who is already a member gets nothing for that cafe.
   */
  private join({ userId, phone }: AuthSession): AcceptedInvite[] {
    const now = this.now();
    if (phone === null) {
      return [];
    }
    const pending = this.world.invites.filter(
      (invite) =>
        invite.phone === phone &&
        invite.acceptedAt === null &&
        invite.revokedAt === null &&
        Date.parse(invite.expiresAt) > Date.parse(now),
    );
    return pending.flatMap((invite) => {
      const { cafeId, role } = invite;
      invite.acceptedAt = now;
      if (this.world.membership(cafeId, userId) !== undefined) {
        return [];
      }
      this.world.memberships.push({ cafeId, role, userId, phone, joinedAt: now });
      return [{ cafeId, role }];
    });
  }
}
