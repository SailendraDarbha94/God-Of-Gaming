import type { DataSourceOptions } from '../factory';
import { FixturePartnerRepository } from './fixture-partner';
import type { PartnerRepositories } from './repositories';
import { SupabasePartnerRepository } from './supabase-partner';

/**
 * The partner app's repositories, chosen as `../factory` chooses the others. It lives here and not
 * there, so banning this one subpath keeps the partner code out of the website and the player app
 * (ADR 0013).
 */
export function createPartnerRepositories(options: DataSourceOptions): PartnerRepositories {
  switch (options.source) {
    case 'supabase':
      return { partner: new SupabasePartnerRepository(options.client) };
    case 'fixtures':
      return { partner: new FixturePartnerRepository({ world: options.world, now: options.now }) };
  }
}
