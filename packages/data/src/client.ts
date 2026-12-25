import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js';
import type { ServerClock } from './clock';
import type { Database } from './database.types';
import { assertPublishableKey } from './publishable-key';

export type { Database } from './database.types';
export { createServerClock, systemClock, type Clock, type ServerClock } from './clock';
export { assertPublishableKey, isPublishableKey, PublishableKeyError } from './publishable-key';

/** The typed client every Supabase repository and the auth gateway take (ADR 0012). */
export type DataClient = SupabaseClient<Database>;

export interface ClientCredentials {
  /** The project URL, e.g. `https://xyz.supabase.co` or `http://127.0.0.1:54321`. */
  url: string;
  /**
   * The anon (publishable) key. Nothing in this package ever holds a service key (ADR 0011), and
   * every factory refuses one with `assertPublishableKey` before supabase-js sees it.
   */
  key: string;
}

export interface NativeClientOptions extends ClientCredentials {
  /** Where the session lives on the device, e.g. AsyncStorage (Supabase's Expo guide). */
  storage: SupportedStorage;
  /**
   * The storage key of the session. supabase-js otherwise derives it from the API host, so moving the
   * API to another domain would sign everyone out.
   */
  storageKey?: string | undefined;
  /**
   * When given, every request goes through `clock.fetch`, so the `Date` header of each response
   * corrects the clock the app reads holds, countdowns and lead times against.
   */
  clock?: ServerClock | undefined;
}

/**
 * A client for servers without a user (the website, scripts): no session is kept or refreshed and
 * no URL is inspected for an OAuth callback. `fetch` is bound late so a runtime that patches the
 * global (Next.js caches per request) is honoured on every call.
 */
export function createPublicClient({ url, key }: ClientCredentials): DataClient {
  return createClient<Database>(url, assertPublishableKey(key), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, init) },
  });
}

/**
 * A client for React Native (spec 06, Supabase's Expo guide): the session is persisted in the
 * given storage and refreshed automatically; there is no URL to detect a session from. The app
 * ties `auth.startAutoRefresh()` / `stopAutoRefresh()` to the foreground state itself.
 */
export function createNativeClient({
  url,
  key,
  storage,
  storageKey,
  clock,
}: NativeClientOptions): DataClient {
  return createClient<Database>(url, assertPublishableKey(key), {
    auth: {
      storage,
      ...(storageKey === undefined ? {} : { storageKey }),
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
    ...(clock === undefined ? {} : { global: { fetch: clock.fetch } }),
  });
}

export interface BrowserSessionClientOptions extends ClientCredentials {
  /** The `localStorage` key of the session, fixed so a new API host signs nobody out. */
  storageKey: string;
  /** As for `createNativeClient`: every request goes through `clock.fetch` when given. */
  clock?: ServerClock | undefined;
}

/**
 * A client for an app whose signed-in user lives in the browser (`apps/partner`, ADR 0013): the
 * session is kept in `localStorage` and refreshed while the tab is open. It throws when there is no
 * `localStorage`, so a call during server rendering fails at once instead of keeping no session.
 */
export function createBrowserSessionClient({
  url,
  key,
  storageKey,
  clock,
}: BrowserSessionClientOptions): DataClient {
  const publishableKey = assertPublishableKey(key);
  const storage = browserStorage();
  if (storage === undefined) {
    throw new Error(
      'createBrowserSessionClient needs localStorage: call it in the browser, never while rendering on the server (ADR 0013)',
    );
  }
  return createClient<Database>(url, publishableKey, {
    auth: {
      storage,
      storageKey,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
    ...(clock === undefined ? {} : { global: { fetch: clock.fetch } }),
  });
}

/** The DOM types promise a `localStorage` everywhere; Node 22 and React Native have none. */
function browserStorage(): Storage | undefined {
  return (globalThis as { localStorage?: Storage }).localStorage;
}
