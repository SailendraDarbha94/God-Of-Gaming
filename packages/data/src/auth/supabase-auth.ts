import { AuthRetryableFetchError, type AuthError, type Session } from '@supabase/supabase-js';
import type { DataClient } from '../client';
import { instantFromEpochMs } from '../columns';
import { DataError, type DataErrorCode } from '../errors';
import { parseOrThrow } from '../parse';
import { partnerFailure } from '../partner/errors';
import { AuthSession, type AuthGateway, type AuthStateListener } from './gateway';

/** GoTrue's session to ours: the user id, the digits-only phone and the token expiry. */
export function toAuthSession(session: Session): AuthSession {
  return parseOrThrow(
    AuthSession,
    {
      userId: session.user.id,
      phone: session.user.phone ?? null,
      expiresAt:
        session.expires_at === undefined ? null : instantFromEpochMs(session.expires_at * 1000),
    },
    'AuthSession',
  );
}

/**
 * A refused step is `auth`, or `rate_limited` when GoTrue answered 429; a request that never reached
 * GoTrue is `transport`.
 */
function authFailure(what: string, error: AuthError): DataError {
  return new DataError(authFailureCode(error), `${what}: ${error.message}`, { cause: error });
}

function authFailureCode(error: AuthError): DataErrorCode {
  if (error instanceof AuthRetryableFetchError) {
    return 'transport';
  }
  return error.status === 429 ? 'rate_limited' : 'auth';
}

/**
 * Phone OTP through Supabase Auth (spec 06, ADR 0011). `phone` is E.164 with the leading `+`;
 * GoTrue strips it before storing or matching, which is why sessions carry digits only.
 */
export class SupabaseAuthGateway implements AuthGateway {
  constructor(private readonly client: DataClient) {}

  async signInWithPhone(phone: string): Promise<void> {
    const { error } = await this.client.auth.signInWithOtp({ phone });
    if (error !== null) {
      throw authFailure('signInWithOtp', error);
    }
  }

  async verifyOtp(phone: string, token: string): Promise<AuthSession> {
    const { data, error } = await this.client.auth.verifyOtp({ phone, token, type: 'sms' });
    if (error !== null) {
      throw authFailure('verifyOtp', error);
    }
    if (data.session === null) {
      throw new DataError('invalid_response', 'verifyOtp succeeded without a session');
    }
    return toAuthSession(data.session);
  }

  /**
   * Ends this session only. supabase-js would otherwise end every session of the account, and one
   * account serves both apps (ADR 0013): signing out of the player app would silence the counter PC.
   */
  async signOut(): Promise<void> {
    const { error } = await this.client.auth.signOut({ scope: 'local' });
    if (error !== null) {
      throw authFailure('signOut', error);
    }
  }

  /**
   * One account serves both apps, so the only owner of a cafe is refused as the partner functions refuse
   * it. The account's sessions went with it: supabase-js drops the one on this device whatever GoTrue
   * answers, and its answer, that there is no such user, is no failure of the deletion.
   */
  async deleteAccount(): Promise<void> {
    const { error } = await this.client.rpc('delete_my_account');
    if (error !== null) {
      throw partnerFailure('delete_my_account', error);
    }
    await this.client.auth.signOut({ scope: 'local' });
  }

  async getSession(): Promise<AuthSession | null> {
    const { data, error } = await this.client.auth.getSession();
    if (error !== null) {
      throw authFailure('getSession', error);
    }
    return data.session === null ? null : toAuthSession(data.session);
  }

  onAuthStateChange(listener: AuthStateListener): () => void {
    const { data } = this.client.auth.onAuthStateChange((_event, session) => {
      listener(session === null ? null : toAuthSession(session));
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }
}
