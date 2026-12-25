'use client';

import type { ReactNode } from 'react';

import { site } from '@/config/site';
import { CafeNav } from '@/features/cafes/CafeNav';
import { CafeSwitcher } from '@/features/cafes/CafeSwitcher';
import { env } from '@/lib/env';
import { CafeProvider } from '@/providers/CafeProvider';
import { QueryProvider } from '@/providers/QueryProvider';
import { SessionProvider, useSession } from '@/providers/SessionProvider';

import { AccountMenu } from './AccountMenu';
import { copy } from './copy';
import { SessionGate } from './SessionGate';

function Header() {
  const { state } = useSession();
  return (
    <header className="border-border border-b">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3">
        <p className="flex items-baseline gap-2">
          <span className="font-display text-base font-bold">{site.name}</span>
          <span className="text-muted text-sm">{copy.forCafes}</span>
        </p>
        {state.status === 'signed_in' ? (
          <>
            <AccountMenu phone={state.session.phone} />
            <CafeSwitcher />
          </>
        ) : null}
      </div>
    </header>
  );
}

/**
 * The frame of every (app) route, loaded in the browser only through ClientShell. Importing the
 * environment here parses it as the shell loads, so a wrong environment stops the app before any
 * screen renders and the root error boundary shows it.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <QueryProvider>
      <SessionProvider>
        <CafeProvider>
          <div className="flex min-h-dvh flex-col">
            {env.data.source === 'fixtures' ? (
              <p role="note" className="bg-surface-2 text-muted px-4 py-2 text-center text-xs">
                {copy.sampleData}
              </p>
            ) : null}
            <Header />
            <CafeNav />
            <main id="main" className="flex flex-1 flex-col">
              <SessionGate>{children}</SessionGate>
            </main>
          </div>
        </CafeProvider>
      </SessionProvider>
    </QueryProvider>
  );
}
