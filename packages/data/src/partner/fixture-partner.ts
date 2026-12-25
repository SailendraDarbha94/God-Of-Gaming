import { PartnerError, type PartnerCafe, type PartnerCafeSummary, type Uuid } from '@gog/domain';
import type { AuthSession } from '../auth/gateway';
import type { Clock } from '../clock';
import type { SessionReader } from '../fixtures/session-store';
import { settle } from '../fixtures/settle';
import {
  sharedFixtureWorld,
  type FixtureRepositoryOptions,
  type FixtureWorld,
} from '../fixtures/world';
import type { AcceptedInvite, PartnerRepository } from './repositories';

/** The partner functions over a fixture world, which holds the rules (ADR 0012). */
export class FixturePartnerRepository implements PartnerRepository {
  private readonly world: FixtureWorld;
  private readonly session: SessionReader;
  private readonly now: Clock;

  constructor(options: FixtureRepositoryOptions = {}) {
    this.world = options.world ?? sharedFixtureWorld();
    this.session = options.session ?? this.world.session;
    this.now = options.now ?? this.world.now;
  }

  isOperator(): Promise<boolean> {
    return settle(() => this.world.isPlatformOperator(this.requireCaller()));
  }

  acceptInvites(): Promise<AcceptedInvite[]> {
    return settle(() => this.world.acceptInvites(this.requireCaller(), this.now()));
  }

  listMyCafes(): Promise<PartnerCafeSummary[]> {
    return settle(() => this.world.partnerCafes(this.requireCaller(), this.now()));
  }

  getCafe(cafeId: Uuid): Promise<PartnerCafe> {
    return settle(() => this.world.partnerCafe(this.requireCaller(), cafeId));
  }

  private requireCaller(): AuthSession {
    const session = this.session.get();
    if (session === null) {
      throw new PartnerError('auth_required');
    }
    return session;
  }
}
