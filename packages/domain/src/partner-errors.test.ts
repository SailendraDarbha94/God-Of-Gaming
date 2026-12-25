import { describe, expect, it } from 'vitest';
import { PartnerError, PartnerErrorCode } from './partner-errors';

describe('PartnerErrorCode', () => {
  it('lists every business failure of the partner functions', () => {
    expect(PartnerErrorCode.options).toEqual([
      'auth_required',
      'not_found',
      'forbidden',
      'invalid_input',
      'conflict',
      'last_owner',
      'not_ready',
      'invalid_state',
      'not_enough_seats',
      'seat_conflict',
      'unknown',
    ]);
  });
});

describe('PartnerError', () => {
  it('is an Error carrying its code, with a default message', () => {
    const error = new PartnerError('forbidden');
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(PartnerError);
    expect(error.name).toBe('PartnerError');
    expect(error.code).toBe('forbidden');
    expect(error.message).toBe('not allowed for this role');
  });

  it('accepts a message and a cause', () => {
    const cause = new Error('PostgrestError GG014');
    const error = new PartnerError('not_ready', 'owner_terms', { cause });
    expect(error.message).toBe('owner_terms');
    expect(error.cause).toBe(cause);
  });

  it.each(PartnerErrorCode.options)('%s is retryable only when it is seat_conflict', (code) => {
    expect(new PartnerError(code).retryable).toBe(code === 'seat_conflict');
  });
});
