import { describe, expect } from 'vitest';
import { createPublicClient } from '../client';
import { SupabasePartnerRepository } from '../partner/supabase-partner';
import { describeCatalogRepository } from '../testing/catalog-contract';
import {
  signInToStack,
  SUPABASE_TEST_SKIP_REASON,
  supabaseTestTarget,
} from '../testing/supabase-env';
import { SupabaseCatalogRepository } from './supabase-catalog';

/**
 * The contract suite against a real, seeded stack (`supabase start` locally, or any project with
 * the sample data). Skipped, with the reason in the suite name, unless the target is configured.
 */
const target = supabaseTestTarget();

describe.skipIf(target === null)(
  target === null
    ? `SupabaseCatalogRepository (skipped: ${SUPABASE_TEST_SKIP_REASON})`
    : 'SupabaseCatalogRepository',
  () => {
    describeCatalogRepository('against the configured stack', () => {
      if (target === null) {
        throw new Error(SUPABASE_TEST_SKIP_REASON);
      }
      return new SupabaseCatalogRepository(
        createPublicClient({ url: target.url, key: target.anonKey }),
      );
    });

    // The public catalog shows a cafe's own people exactly what it shows everyone (ADR 0015). The
    // owner persona is a member of a live cafe and of a draft; the memberships are checked first, so
    // this run can never pass as a plain signed-in player.
    describeCatalogRepository('signed in as the owner of a draft cafe', async () => {
      if (target === null) {
        throw new Error(SUPABASE_TEST_SKIP_REASON);
      }
      const client = await signInToStack(target, target.ownerPhone);
      const partner = new SupabasePartnerRepository(client);
      await partner.acceptInvites();
      expect(await partner.listMyCafes()).toMatchObject([
        { slug: 'level-up-btm', status: 'draft', role: 'owner' },
        { slug: 'pixel-den-koramangala', status: 'live', role: 'owner' },
      ]);
      return new SupabaseCatalogRepository(client);
    });
  },
);
