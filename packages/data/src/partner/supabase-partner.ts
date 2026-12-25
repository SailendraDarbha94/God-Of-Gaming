import type { PartnerCafe, PartnerCafeSummary, Uuid } from '@gog/domain';
import { z } from 'zod';
import { byName } from '../by-name';
import type { DataClient } from '../client';
import { parseOrThrow, parseRows } from '../parse';
import { partnerFailure } from './errors';
import { toAcceptedInvite, toPartnerCafe, toPartnerCafeSummary } from './mappers';
import type { AcceptedInvite, PartnerRepository } from './repositories';

/** Reads and joins through the partner functions of spec 03; no table is read directly (ADR 0015). */
export class SupabasePartnerRepository implements PartnerRepository {
  constructor(private readonly client: DataClient) {}

  async isOperator(): Promise<boolean> {
    const { data, error } = await this.client.rpc('is_platform_operator');
    if (error !== null) {
      throw partnerFailure('is_platform_operator', error);
    }
    return parseOrThrow(z.boolean(), data, 'is_platform_operator result');
  }

  async acceptInvites(): Promise<AcceptedInvite[]> {
    const { data, error } = await this.client.rpc('accept_cafe_invites');
    if (error !== null) {
      throw partnerFailure('accept_cafe_invites', error);
    }
    return parseRows(data, 'accept_cafe_invites result').map(toAcceptedInvite);
  }

  async listMyCafes(): Promise<PartnerCafeSummary[]> {
    const { data, error } = await this.client.rpc('partner_cafes');
    if (error !== null) {
      throw partnerFailure('partner_cafes', error);
    }
    return parseRows(data, 'partner_cafes result').map(toPartnerCafeSummary).sort(byName);
  }

  async getCafe(cafeId: Uuid): Promise<PartnerCafe> {
    const { data, error } = await this.client.rpc('partner_cafe', { p_cafe_id: cafeId });
    if (error !== null) {
      throw partnerFailure('partner_cafe', error);
    }
    return toPartnerCafe(data);
  }
}
