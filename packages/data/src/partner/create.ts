import type { DataSourceOptions } from '../factory';
import { FixtureCounterRepository } from './fixture-counter';
import { FixtureListingRepository } from './fixture-listing';
import { FixtureMembershipRepository } from './fixture-membership';
import { FixturePartnerRepository } from './fixture-partner';
import type { PartnerRepositories } from './repositories';
import { SupabaseCounterRepository } from './supabase-counter';
import { SupabaseListingRepository } from './supabase-listing';
import { SupabaseMembershipRepository } from './supabase-membership';
import { SupabasePartnerRepository } from './supabase-partner';

/**
 * The partner app's repositories, chosen as `../factory` chooses the others. It lives here and not
 * there, so banning this one subpath keeps the partner code out of the website and the player app
 * (ADR 0013).
 */
export function createPartnerRepositories(options: DataSourceOptions): PartnerRepositories {
  switch (options.source) {
    case 'supabase':
      return {
        partner: new SupabasePartnerRepository(options.client),
        listing: new SupabaseListingRepository(options.client),
        membership: new SupabaseMembershipRepository(options.client),
        counter: new SupabaseCounterRepository(options.client),
      };
    case 'fixtures': {
      const { world, now } = options;
      return {
        partner: new FixturePartnerRepository({ world, now }),
        listing: new FixtureListingRepository({ world, now }),
        membership: new FixtureMembershipRepository({ world, now }),
        counter: new FixtureCounterRepository({ world, now }),
      };
    }
  }
}
