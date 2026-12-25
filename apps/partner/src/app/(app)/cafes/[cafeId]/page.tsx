import type { Metadata } from 'next';

import { CafeOverviewScreen } from '@/features/cafes/CafeOverviewScreen';

export const metadata: Metadata = {
  title: 'Cafe',
};

/** The screen reads the id from the route itself, in the browser, where the cafe's data is. */
export default function CafePage() {
  return <CafeOverviewScreen />;
}
