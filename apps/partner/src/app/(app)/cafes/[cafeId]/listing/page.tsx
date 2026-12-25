import type { Metadata } from 'next';

import { ListingScreen } from '@/features/listing/ListingScreen';

export const metadata: Metadata = {
  title: 'Listing',
};

export default function ListingPage() {
  return <ListingScreen />;
}
