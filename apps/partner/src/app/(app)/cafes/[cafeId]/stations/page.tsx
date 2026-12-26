import type { Metadata } from 'next';

import { StationsScreen } from '@/features/stations/StationsScreen';

export const metadata: Metadata = {
  title: 'Stations',
};

export default function StationsPage() {
  return <StationsScreen />;
}
