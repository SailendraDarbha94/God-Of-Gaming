import type { Metadata } from 'next';

import { PreviewScreen } from '@/features/preview/PreviewScreen';

export const metadata: Metadata = {
  title: 'Preview',
};

export default function PreviewPage() {
  return <PreviewScreen />;
}
