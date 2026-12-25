import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';

/**
 * Sends a link that has no screen of its own to Explore. Expo Router's `Redirect` replaces only the
 * current screen, and the tabs already sit beneath a linked one (`unstable_settings` in
 * app/_layout.tsx), so it would leave Explore on top of Explore. `dismissTo` goes back to the tabs
 * that are there, or opens them when there are none.
 */
export function RedirectToExplore() {
  const router = useRouter();
  useFocusEffect(
    useCallback(() => {
      router.dismissTo('/');
    }, [router]),
  );
  return null;
}
