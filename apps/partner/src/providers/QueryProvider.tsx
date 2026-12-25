'use client';

import { PartnerError } from '@gog/domain';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // A PartnerError is the database's answer; asking again gets the same one.
        retry: (failureCount, error) => !(error instanceof PartnerError) && failureCount < 1,
        // By default TanStack Query holds a request back while the browser is offline: a screen would
        // load for ever, and a change made at the counter would go through by itself later, after the
        // app should have said "Nothing was saved". 'always' lets it fail and say so.
        networkMode: 'always',
        // Which 'always' would otherwise switch off.
        refetchOnReconnect: true,
      },
      mutations: { retry: 0, networkMode: 'always' },
    },
  });
}

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createQueryClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
