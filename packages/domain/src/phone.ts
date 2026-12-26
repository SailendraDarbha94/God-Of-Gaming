export const INDIA_DIAL_CODE = '+91';

/** Indian mobile numbers are ten digits starting 6–9 (the launch market, ADR 0006). */
const INDIAN_MOBILE = /^[6-9]\d{9}$/;
const LOCAL_DIGITS = 10;

/**
 * The digits someone meant: formatting stripped, a leading country code (`+91`, twelve digits) or
 * trunk `0` (eleven digits) dropped, then capped at ten. Prefixes are stripped before the cap on
 * purpose: capping first would turn `+919876543210` into `9198765432`. A genuine number that starts
 * with 91 (`9112345678`) is untouched because the 91 rule fires at exactly twelve digits, which
 * typing can never reach under the cap. OS autofill ("+91 98765 43210"), a pasted "098765 43210"
 * and a typed "9876543210" all become `9876543210`.
 */
export function normaliseIndianMobileInput(text: string): string {
  let digits = text.replace(/\D/g, '');
  if (digits.length === LOCAL_DIGITS + 2 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === LOCAL_DIGITS + 1 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits.slice(0, LOCAL_DIGITS);
}

/**
 * Turns whatever was typed into the E.164 form the gateway sends to Supabase (`+91…`, spec 02
 * §Entities), or `null` when it is not an Indian mobile number.
 */
export function toIndianMobileE164(input: string): string | null {
  const local = normaliseIndianMobileInput(input);
  return INDIAN_MOBILE.test(local) ? `${INDIA_DIAL_CODE}${local}` : null;
}

/** E.164 (`+919876543210`) to the digits GoTrue and the database store (`919876543210`). */
export function phoneDigits(e164: string): string {
  return e164.replace(/^\+/, '');
}

/**
 * Stored digits as people write them: `919876543210` reads `+91 98765 43210`. Any other number gets its
 * `+` back and nothing else, because only the Indian grouping is known here.
 */
export function formatPhoneDigits(digits: string): string {
  const indian = /^91(\d{5})(\d{5})$/.exec(digits);
  return indian === null ? `+${digits}` : `${INDIA_DIAL_CODE} ${indian[1]} ${indian[2]}`;
}

/** A chat with an E.164 number, in WhatsApp or on its website. */
export function whatsappUrl(e164: string): string {
  return `https://wa.me/${phoneDigits(e164)}`;
}

/**
 * Whether free text holds something that reads as a phone number: seven or more digits in a row once
 * spaces, dots, brackets, plus signs and hyphens are gone. Mirrors SQL `has_phone_number`, which refuses
 * such text in the notes and reasons a cafe writes (ADR 0017); pgTAP 007 uses the same strings.
 */
export function containsPhoneNumber(text: string): boolean {
  return /\d{7,}/.test(text.replace(/[\s().+-]/g, ''));
}
