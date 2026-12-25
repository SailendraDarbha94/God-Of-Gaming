import { PartnerError, type FieldIssue, type Result } from '@gog/domain';
import type { AuthSession } from '../auth/gateway';
import type { Clock } from '../clock';
import type { SessionReader } from '../fixtures/session-store';
import {
  sharedFixtureWorld,
  type FixtureRepositoryOptions,
  type FixtureWorld,
} from '../fixtures/world';

/** What the fixture partner repositories share: the world, its clock and who is calling. */
export abstract class FixturePartnerSource {
  protected readonly world: FixtureWorld;
  protected readonly now: Clock;
  private readonly session: SessionReader;

  constructor(options: FixtureRepositoryOptions = {}) {
    this.world = options.world ?? sharedFixtureWorld();
    this.session = options.session ?? this.world.session;
    this.now = options.now ?? this.world.now;
  }

  protected requireCaller(): AuthSession {
    const session = this.session.get();
    if (session === null) {
      throw new PartnerError('auth_required');
    }
    return session;
  }
}

/** The input as it will be stored, or `invalid_input` naming every rule it breaks (`GG011`). */
export function accepted<T>(result: Result<T, FieldIssue[]>): T {
  if (!result.ok) {
    throw new PartnerError(
      'invalid_input',
      result.error.map((issue) => `${issue.path}: ${issue.message}`).join('; '),
    );
  }
  return result.value;
}
