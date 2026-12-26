import { DataError } from '@gog/data';
import { FixtureAuthGateway, FIXTURE_OTP } from '@gog/data/auth';
import { createFixtureWorld } from '@gog/data/fixtures';
import { PartnerError } from '@gog/domain';
import { describe, expect, it, vi } from 'vitest';

import { deleteAccountErrorMessage, deleteAccountPrompt } from './copy';

describe('deleting the account', () => {
  it('asks first, and says what goes and what stays', () => {
    const [title, message] = deleteAccountPrompt(vi.fn());
    expect(title).toBe('Delete your account?');
    expect(message).toContain('cannot be undone');
    expect(message).toContain('bookings that have not started are cancelled');
    expect(message).toContain('Cafes keep your other bookings without your name or number');
  });

  it('deletes only from the destructive button, and signs out', async () => {
    const auth = new FixtureAuthGateway({
      world: createFixtureWorld({ now: () => '2026-11-10T04:30:00Z' }),
    });
    await auth.signInWithPhone('+919999900001');
    await auth.verifyOtp('+919999900001', FIXTURE_OTP);
    let deletion: Promise<void> | undefined;
    const [, , buttons] = deleteAccountPrompt(() => {
      deletion = auth.deleteAccount();
    });
    const [keep, remove] = buttons;

    expect(keep).toEqual({ text: 'Keep account', style: 'cancel' });
    expect(remove?.style).toBe('destructive');
    remove?.onPress?.();
    await deletion;
    expect(await auth.getSession()).toBeNull();
  });

  it('tells the only owner of a cafe what to do first', () => {
    expect(deleteAccountErrorMessage(new PartnerError('last_owner'))).toContain(
      'Make someone else an owner in the partner app first',
    );
  });

  it('never claims the account is still there when the answer was lost', () => {
    expect(deleteAccountErrorMessage(new DataError('transport', 'network down'))).toBe(
      'We could not check that your account was deleted. Check your connection and try again.',
    );
    expect(deleteAccountErrorMessage(new Error('boom'))).toBe(
      'Your account was not deleted. Please try again.',
    );
  });
});
