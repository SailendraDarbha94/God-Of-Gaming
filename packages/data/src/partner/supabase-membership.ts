import { Uuid } from '@gog/domain';
import type { CafeInvite, CafeMember, CafeMemberRole, InviteInput } from '@gog/domain';
import type { DataClient } from '../client';
import { parseOrThrow, parseRows } from '../parse';
import { partnerFailure } from './errors';
import { toCafeInvite, toCafeMember } from './mappers';
import type { MembershipRepository } from './repositories';

/** The membership functions of spec 03, which hold every rule (ADR 0015) and order both lists. */
export class SupabaseMembershipRepository implements MembershipRepository {
  constructor(private readonly client: DataClient) {}

  async listMembers(cafeId: Uuid): Promise<CafeMember[]> {
    const { data, error } = await this.client.rpc('partner_cafe_members', { p_cafe_id: cafeId });
    if (error !== null) {
      throw partnerFailure('partner_cafe_members', error);
    }
    return parseRows(data, 'partner_cafe_members result').map(toCafeMember);
  }

  async listInvites(cafeId: Uuid): Promise<CafeInvite[]> {
    const { data, error } = await this.client.rpc('partner_cafe_invites', { p_cafe_id: cafeId });
    if (error !== null) {
      throw partnerFailure('partner_cafe_invites', error);
    }
    return parseRows(data, 'partner_cafe_invites result').map(toCafeInvite);
  }

  async invite(input: InviteInput): Promise<Uuid> {
    const { data, error } = await this.client.rpc('invite_cafe_member', {
      p_cafe_id: input.cafeId,
      p_phone: input.phone,
      p_role: input.role,
    });
    if (error !== null) {
      throw partnerFailure('invite_cafe_member', error);
    }
    return parseOrThrow(Uuid, data, 'invite_cafe_member result');
  }

  async revokeInvite(inviteId: Uuid): Promise<void> {
    const { error } = await this.client.rpc('revoke_cafe_invite', { p_invite_id: inviteId });
    if (error !== null) {
      throw partnerFailure('revoke_cafe_invite', error);
    }
  }

  async removeMember(cafeId: Uuid, userId: Uuid): Promise<void> {
    const { error } = await this.client.rpc('remove_cafe_member', {
      p_cafe_id: cafeId,
      p_user_id: userId,
    });
    if (error !== null) {
      throw partnerFailure('remove_cafe_member', error);
    }
  }

  async setMemberRole(cafeId: Uuid, userId: Uuid, role: CafeMemberRole): Promise<void> {
    const { error } = await this.client.rpc('set_cafe_member_role', {
      p_cafe_id: cafeId,
      p_user_id: userId,
      p_role: role,
    });
    if (error !== null) {
      throw partnerFailure('set_cafe_member_role', error);
    }
  }
}
