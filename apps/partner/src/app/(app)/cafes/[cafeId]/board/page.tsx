import type { Metadata } from 'next';

import { BoardScreen } from '@/features/board/BoardScreen';

export const metadata: Metadata = {
  title: 'Board',
};

export default function BoardPage() {
  return <BoardScreen />;
}
