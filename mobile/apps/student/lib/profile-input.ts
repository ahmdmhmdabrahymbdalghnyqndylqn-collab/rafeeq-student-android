export type SupportedCountry = 'EG' | 'JO';

// We validate locally because the cost-free release uses a phone number and
// password, without sending SMS. The database receives only this normalized
// E.164 value, never the raw text that the student typed.
export function normalizeStudentPhone(country: SupportedCountry, rawPhone: string): string | null {
  let digits = rawPhone.replace(/[٠-٩]/g, c => String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g, c => String(c.charCodeAt(0)-1776)).replace(/\D/g, '');
  if (country === 'EG') {
    if (digits.startsWith('0020')) digits = `0${digits.slice(4)}`;
    else if (digits.startsWith('20')) digits = `0${digits.slice(2)}`;
    return /^01[0125]\d{8}$/.test(digits) ? `+20${digits.slice(1)}` : null;
  }
  if (digits.startsWith('00962')) digits = `0${digits.slice(5)}`;
  else if (digits.startsWith('962')) digits = `0${digits.slice(3)}`;
  return /^07[789]\d{7}$/.test(digits) ? `+962${digits.slice(1)}` : null;
}

// Supabase's hosted password provider uses an email identifier. Students never
// enter or see it: their verified-format phone number is the public identity,
// while this deterministic internal identifier gives the same phone/password
// pair a stable account on every device. It cannot receive mail and no email is
// exposed in the app.
export function phoneAccountEmail(phoneE164: string): string {
  const digits = phoneE164.replace(/\D/g, '');
  if (!/^\d{8,15}$/.test(digits)) throw new Error('Expected normalized phone number');
  return `p${digits}@accounts.rafeeq.app`;
}
