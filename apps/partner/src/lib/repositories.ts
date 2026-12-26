import 'client-only';

import type { AuthGateway } from '@gog/data/auth';
import type { CatalogRepository } from '@gog/data/catalog';
import { createBrowserSessionClient } from '@gog/data/client';
import {
  createAuthGateway,
  createCatalogRepository,
  type DataSourceOptions,
} from '@gog/data/factory';
import { createPartnerRepositories, type PartnerRepositories } from '@gog/data/partner';

import { getClock } from './clock';
import { env } from './env';

export interface Repositories extends PartnerRepositories {
  auth: AuthGateway;
  /** The public lists the editors choose from: areas and games. */
  catalog: CatalogRepository;
}

/** Fixed, so moving the API to another domain signs nobody out (ADR 0013). */
const SESSION_STORAGE_KEY = 'gog-partner-auth';

function dataSource(): DataSourceOptions {
  const clock = getClock();
  if (env.data.source === 'fixtures') {
    return { source: 'fixtures', now: clock.now };
  }
  const { url, anonKey: key } = env.data;
  return {
    source: 'supabase',
    client: createBrowserSessionClient({ url, key, storageKey: SESSION_STORAGE_KEY, clock }),
  };
}

let repositories: Repositories | undefined;

/**
 * Everything the app reads and writes through, one set per tab. It is built on the first call and
 * never at import, so nothing creates a client while a page is prerendered (docs/spec/09-partner-app.md).
 */
export function getRepositories(): Repositories {
  if (repositories === undefined) {
    const options = dataSource();
    repositories = {
      auth: createAuthGateway(options),
      catalog: createCatalogRepository(options),
      ...createPartnerRepositories(options),
    };
  }
  return repositories;
}
