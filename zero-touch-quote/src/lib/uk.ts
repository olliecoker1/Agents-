/**
 * UK-specific normalisation helpers (phone numbers and postcodes).
 * Pure functions: safe to unit test and to use on client or server.
 */

/**
 * Normalises common UK phone formats to E.164 (+44…).
 * Accepts: 07700 900123, +44 (0)7700 900123, 0044 7700 900123, 447700900123.
 * Returns null when the input isn't a plausible UK number.
 */
export function normalizeUkPhone(raw: string): string | null {
  let s = raw.trim().replace(/\(0\)/g, "").replace(/[\s\-().]/g, "");
  if (!/^\+?\d+$/.test(s)) return null;

  if (s.startsWith("00")) s = `+${s.slice(2)}`;

  if (s.startsWith("+44")) {
    s = `+44${s.slice(3).replace(/^0/, "")}`;
  } else if (s.startsWith("44") && s.length >= 12) {
    s = `+${s}`;
  } else if (s.startsWith("0")) {
    s = `+44${s.slice(1)}`;
  } else {
    return null;
  }

  return /^\+44[1-9]\d{8,9}$/.test(s) ? s : null;
}

/** UK mobiles (07xxx) are the only numbers that can receive SMS reliably. */
export function isUkMobile(e164: string): boolean {
  return /^\+447[1-9]\d{8}$/.test(e164);
}

const POSTCODE_RE = /^([A-Z]{1,2}\d[A-Z\d]?|GIR)\s*(\d[A-Z]{2})$/;

/** Returns a canonical "SW1A 1AA" postcode, or null if invalid. */
export function normalizeUkPostcode(raw: string): string | null {
  const compact = raw.toUpperCase().replace(/\s+/g, "");
  const match = POSTCODE_RE.exec(compact);
  if (!match) return null;
  return `${match[1]} ${match[2]}`;
}

/** "Jane Smith" -> "Jane". Falls back to "there" for odd inputs. */
export function firstName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0] ?? "";
  const cleaned = first.replace(/[^\p{L}'-]/gu, "");
  if (!cleaned) return "there";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/** Outward code only ("SW1A 1AA" -> "SW1A"): enough context, less personal data in prompts. */
export function outwardCode(postcode: string): string {
  return postcode.split(" ")[0] ?? postcode;
}
