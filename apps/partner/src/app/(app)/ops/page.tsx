import type { Metadata } from 'next';

import { AttentionScreen } from '@/features/ops/AttentionScreen';

export const metadata: Metadata = {
  title: 'Needs attention',
};

export default function OpsPage() {
  return <AttentionScreen />;
}
