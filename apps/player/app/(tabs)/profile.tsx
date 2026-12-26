import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { ListRow } from '../../src/components/ListRow';
import { Notice } from '../../src/components/Notice';
import { Section } from '../../src/components/Section';
import { Screen } from '../../src/components/Screen';
import { Text } from '../../src/components/Text';
import {
  ACCOUNT_DELETED,
  DELETE_ACCOUNT_LABEL,
  deleteAccountErrorMessage,
  deleteAccountPrompt,
} from '../../src/features/auth/copy';
import { formatPhoneForDisplay } from '../../src/lib/format';
import { siteUrls } from '../../src/lib/site';
import { spacing } from '../../src/lib/theme';
import { useSession } from '../../src/providers/SessionProvider';

type Deletion =
  { kind: 'none' } | { kind: 'pending' } | { kind: 'done' } | { kind: 'failed'; message: string };

export default function ProfileScreen() {
  const router = useRouter();
  const { session, signOut, deleteAccount } = useSession();
  const [signingOut, setSigningOut] = useState(false);
  const [deletion, setDeletion] = useState<Deletion>({ kind: 'none' });

  const appName = Constants.expoConfig?.name ?? 'the app';
  const version = Constants.expoConfig?.version ?? 'dev';
  // Digits without `+`, as `AuthSession.phone` and `profiles.phone` store it (spec 02).
  const phone = session?.phone ?? null;

  const onSignOut = () => {
    setDeletion({ kind: 'none' });
    setSigningOut(true);
    void signOut()
      .catch((error: unknown) => {
        console.error('Sign out failed', error);
      })
      .finally(() => {
        setSigningOut(false);
      });
  };

  const runDeletion = async () => {
    setDeletion({ kind: 'pending' });
    try {
      await deleteAccount();
      setDeletion({ kind: 'done' });
    } catch (error) {
      console.error('Account deletion failed', error);
      setDeletion({ kind: 'failed', message: deleteAccountErrorMessage(error) });
    }
  };

  const onDeleteAccount = () => {
    const [title, message, buttons] = deleteAccountPrompt(() => void runDeletion());
    // As in `confirmCancel`: the Android back button or a tap outside keeps the account.
    Alert.alert(title, message, buttons, { cancelable: true });
  };

  const open = (url: string) => () => {
    void Linking.openURL(url);
  };

  return (
    <Screen scroll>
      {deletion.kind === 'done' && session === null ? (
        <View style={styles.outcome}>
          <Notice tone="success" message={ACCOUNT_DELETED} />
        </View>
      ) : null}
      {deletion.kind === 'failed' ? (
        <View style={styles.outcome}>
          <Notice tone="error" message={deletion.message} />
        </View>
      ) : null}
      {session === null ? (
        <Card style={styles.card}>
          <Text variant="subheading">You are not signed in</Text>
          <Text tone="muted">Sign in with your mobile number to hold seats for your squad.</Text>
          <Button
            label="Sign in"
            onPress={() => {
              setDeletion({ kind: 'none' });
              router.push('/auth/sign-in');
            }}
            style={styles.action}
          />
        </Card>
      ) : (
        <Card style={styles.card}>
          <ListRow
            label="Phone"
            value={phone === null ? 'Not available' : formatPhoneForDisplay(phone)}
          />
          <ListRow label="Display name" value="Not set" hint="Editable in a later release." />
          <Button
            label="Sign out"
            variant="secondary"
            onPress={onSignOut}
            loading={signingOut}
            disabled={deletion.kind === 'pending'}
            style={styles.action}
          />
          <Button
            label={DELETE_ACCOUNT_LABEL}
            variant="ghost"
            onPress={onDeleteAccount}
            loading={deletion.kind === 'pending'}
            disabled={signingOut}
          />
        </Card>
      )}

      <Section title="About">
        <Card>
          <ListRow label="Privacy" onPress={open(siteUrls.privacy)} />
          <ListRow label="Terms" onPress={open(siteUrls.terms)} />
          <ListRow label="Website" onPress={open(siteUrls.home)} />
        </Card>
      </Section>

      <Text variant="caption" tone="subtle" style={styles.version}>
        {appName} · v{version}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  outcome: {
    marginBottom: spacing.lg,
  },
  card: {
    gap: spacing.sm,
  },
  action: {
    marginTop: spacing.sm,
  },
  version: {
    marginTop: spacing.xl,
    textAlign: 'center',
  },
});
