import type { Metadata } from 'next';

import { CafesScreen } from '@/features/cafes/CafesScreen';

export const metadata: Metadata = {
  title: 'My cafes',
};

export default function CafesPage() {
  return <CafesScreen />;
}
