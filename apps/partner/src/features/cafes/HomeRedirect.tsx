'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { ShellLoading } from '@/components/ShellLoading';

import { onlyCafeId } from './home';
import { useMyCafes } from './queries';

/**
 * `/` for someone signed in (the shell sends everyone else to sign-in): their one cafe's board, or the list.
 * The list is also where a failed read says so and offers to try again.
 */
export function HomeRedirect() {
  const router = useRouter();
  const { data: cafes, isError } = useMyCafes();

  useEffect(() => {
    if (cafes !== undefined) {
      const cafeId = onlyCafeId(cafes);
      router.replace(cafeId === null ? '/cafes' : `/cafes/${cafeId}/board`);
    } else if (isError) {
      router.replace('/cafes');
    }
  }, [cafes, isError, router]);

  return <ShellLoading />;
}
