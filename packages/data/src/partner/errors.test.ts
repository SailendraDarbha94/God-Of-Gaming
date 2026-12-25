import { PartnerError } from '@gog/domain';
import { PostgrestError } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { DataError } from '../errors';
import { mapPartnerError, partnerFailure } from './errors';

function failure(code: string, message = `error ${code}`): PostgrestError {
  return new PostgrestError({ message, details: '', hint: '', code });
}

describe('mapPartnerError', () => {
  it.each([
    ['GG001', 'auth_required'],
    ['GG004', 'not_enough_seats'],
    ['GG005', 'seat_conflict'],
    ['GG007', 'not_found'],
    ['GG008', 'invalid_state'],
    ['GG010', 'forbidden'],
    ['GG011', 'invalid_input'],
    ['GG012', 'conflict'],
    ['GG013', 'last_owner'],
    ['GG014', 'not_ready'],
    ['42501', 'auth_required'],
    ['PGRST301', 'auth_required'],
    ['PGRST302', 'auth_required'],
    ['PGRST303', 'auth_required'],
    ['PGRST116', 'not_found'],
  ] as const)('maps %s to %s', (sqlstate, code) => {
    const error = mapPartnerError(failure(sqlstate));
    expect(error).toBeInstanceOf(PartnerError);
    expect(error.code).toBe(code);
  });

  it('maps every other code to unknown and keeps the PostgREST error as cause', () => {
    // GG002, GG003, GG006 and GG009 belong to the player's booking functions.
    for (const code of ['GG002', 'GG003', 'GG006', 'GG009', 'P0001', '22P02', '23514']) {
      const cause = failure(code, 'something else');
      const error = mapPartnerError(cause);
      expect(error.code).toBe('unknown');
      expect(error.cause).toBe(cause);
      expect(error.message).toBe('something else');
    }
  });
});

describe('partnerFailure', () => {
  it('keeps a request that got no response a DataError', () => {
    const error = partnerFailure('partner_cafes', failure('', 'fetch failed'));
    expect(error).toBeInstanceOf(DataError);
    expect(error).toMatchObject({ code: 'transport', message: 'partner_cafes: fetch failed' });
    expect(partnerFailure('partner_cafes', failure('GG001'))).toBeInstanceOf(PartnerError);
  });
});
