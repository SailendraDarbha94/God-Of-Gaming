import { afterEach, describe, expect, it } from 'vitest';
import { FIXTURE_OTP } from '../auth/fixture-auth';
import { createPublicClient } from '../client';
import { createAuthGateway } from '../factory';
import { sharedFixtureSession } from '../fixtures/session-store';
import { createFixtureWorld } from '../fixtures/world';
import {
  createPartnerRepositories,
  FixtureCounterRepository,
  FixtureListingRepository,
  FixtureMembershipRepository,
  FixturePartnerRepository,
  SupabaseCounterRepository,
  SupabaseListingRepository,
  SupabaseMembershipRepository,
  SupabasePartnerRepository,
} from '.';

describe('createPartnerRepositories', () => {
  afterEach(() => {
    sharedFixtureSession.set(null);
  });

  it('builds the implementation of the chosen source', () => {
    const client = createPublicClient({ url: 'http://127.0.0.1:54321', key: 'anon-key' });
    const fixtures = createPartnerRepositories({ source: 'fixtures' });
    expect(fixtures.partner).toBeInstanceOf(FixturePartnerRepository);
    expect(fixtures.listing).toBeInstanceOf(FixtureListingRepository);
    expect(fixtures.membership).toBeInstanceOf(FixtureMembershipRepository);
    expect(fixtures.counter).toBeInstanceOf(FixtureCounterRepository);
    const supabase = createPartnerRepositories({ source: 'supabase', client });
    expect(supabase.partner).toBeInstanceOf(SupabasePartnerRepository);
    expect(supabase.listing).toBeInstanceOf(SupabaseListingRepository);
    expect(supabase.membership).toBeInstanceOf(SupabaseMembershipRepository);
    expect(supabase.counter).toBeInstanceOf(SupabaseCounterRepository);
  });

  it.each([
    ['the shared world', undefined],
    ['a given world', createFixtureWorld({ now: () => '2026-11-10T04:30:00Z' })],
  ])('follows the fixture auth gateway through %s', async (_name, world) => {
    const options = { source: 'fixtures', ...(world === undefined ? {} : { world }) } as const;
    const auth = createAuthGateway(options);
    const { partner } = createPartnerRepositories(options);
    await expect(partner.isOperator()).rejects.toMatchObject({ code: 'auth_required' });
    await auth.signInWithPhone('+919999900009');
    await auth.verifyOtp('+919999900009', FIXTURE_OTP);
    expect(await partner.isOperator()).toBe(true);
    expect(await partner.listMyCafes()).toHaveLength(7);
    await auth.signOut();
    await expect(partner.listMyCafes()).rejects.toMatchObject({ code: 'auth_required' });
  });
});
