import type { Metadata } from 'next';

import { NewCafeScreen } from '@/features/ops/NewCafeScreen';

export const metadata: Metadata = {
  title: 'New draft cafe',
};

export default function NewCafePage() {
  return <NewCafeScreen />;
}
