import type { CafeMemberRole, PartnerCafe, PartnerCafeSummary, Uuid } from '@gog/domain';

/** A membership that accepting an invite created. */
export interface AcceptedInvite {
  cafeId: Uuid;
  role: CafeMemberRole;
}

/**
 * Who the caller is and which cafes are theirs (spec 04 §Partner). Failures are `PartnerError` for
 * everything the database answered (`auth_required` when signed out) and `DataError` for transport.
 */
export interface PartnerRepository {
  isOperator(): Promise<boolean>;
  /** Joins every cafe that invited the caller's number; safe to call again. */
  acceptInvites(): Promise<AcceptedInvite[]>;
  /** The caller's cafes by name, whatever their status; every cafe for an operator. */
  listMyCafes(): Promise<PartnerCafeSummary[]>;
  /** `PartnerError('not_found')` for someone with no role there, as for an unknown id. */
  getCafe(cafeId: Uuid): Promise<PartnerCafe>;
}

export interface PartnerRepositories {
  partner: PartnerRepository;
}
