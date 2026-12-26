import { describe, expect, it } from 'vitest';
import {
  containsPhoneNumber,
  formatPhoneDigits,
  normaliseIndianMobileInput,
  phoneDigits,
  whatsappUrl,
  toIndianMobileE164,
} from './phone';

describe('normaliseIndianMobileInput', () => {
  it.each([
    ['OS autofill with the country code', '+91 98765 43210'],
    ['a pasted E.164 number', '+919876543210'],
    ['a number typed with a space', '98765 43210'],
    ['a trunk-prefixed number', '098765 43210'],
    ['a bare number', '9876543210'],
    ['a number with phone-pad symbols', '98765*43210#'],
  ])('reads %s as the ten local digits', (_name, input) => {
    expect(normaliseIndianMobileInput(input)).toBe('9876543210');
  });

  it('strips the country code before capping, so the cap never eats the last digits', () => {
    expect(normaliseIndianMobileInput('+919876543210')).not.toBe('9198765432');
  });

  it('leaves a genuine number that starts with 91 alone', () => {
    expect(normaliseIndianMobileInput('9112345678')).toBe('9112345678');
  });

  it('caps while typing', () => {
    expect(normaliseIndianMobileInput('98765432101')).toBe('9876543210');
    expect(normaliseIndianMobileInput('987')).toBe('987');
    expect(normaliseIndianMobileInput('')).toBe('');
  });
});

describe('toIndianMobileE164', () => {
  it('produces the E.164 form the gateway sends', () => {
    expect(toIndianMobileE164('+91 98765 43210')).toBe('+919876543210');
    expect(toIndianMobileE164('9876543210')).toBe('+919876543210');
  });

  it('rejects numbers that are not Indian mobiles', () => {
    expect(toIndianMobileE164('1234567890')).toBeNull();
    expect(toIndianMobileE164('98765')).toBeNull();
    expect(toIndianMobileE164('+1 415 555 0100')).toBeNull();
    expect(toIndianMobileE164('')).toBeNull();
  });
});

describe('phoneDigits and formatPhoneDigits', () => {
  it('drops the plus, as GoTrue does before it stores a number', () => {
    expect(phoneDigits('+919999900001')).toBe('919999900001');
    expect(phoneDigits('919999900001')).toBe('919999900001');
    expect(whatsappUrl('+919999900001')).toBe('https://wa.me/919999900001');
  });

  it('writes a stored Indian mobile the way people read one', () => {
    expect(formatPhoneDigits('919876543210')).toBe('+91 98765 43210');
    expect(formatPhoneDigits(phoneDigits('+919999900001'))).toBe('+91 99999 00001');
  });

  it('gives any other number only its plus', () => {
    expect(formatPhoneDigits('14155550100')).toBe('+14155550100');
  });
});

describe('containsPhoneNumber', () => {
  // The strings of supabase/tests/007_partner_identity.sql: SQL has_phone_number answers the same.
  it.each(['Rahul 98765 43210', '+91-98765-43210', '(080) 2345.678'])('finds one in %j', (text) => {
    expect(containsPhoneNumber(text)).toBe(true);
  });

  it.each(['Booked 2 PCs 7-9 pm', 'Squad of 5, back at 11:30', ''])('finds none in %j', (text) => {
    expect(containsPhoneNumber(text)).toBe(false);
  });
});
