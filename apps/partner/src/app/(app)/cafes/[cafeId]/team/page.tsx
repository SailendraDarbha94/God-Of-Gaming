import type { Metadata } from 'next';

import { TeamScreen } from '@/features/team/TeamScreen';

export const metadata: Metadata = {
  title: 'Team',
};

export default function TeamPage() {
  return <TeamScreen />;
}
