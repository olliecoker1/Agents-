/**
 * SMS text hygiene.
 *
 * A single non-GSM-7 character (curly quote, emoji, en dash) switches the
 * whole message to UCS-2, which roughly halves the characters per segment and
 * doubles the cost. We normalise everything to the GSM-7 alphabet before
 * sending.
 */

export const MAX_SMS_CHARS = 320;

const GSM7_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?" +
  "¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM7_EXTENDED = "^{}\\[~]|€";
const GSM7_CHARS = new Set([...GSM7_BASIC, ...GSM7_EXTENDED]);

const REPLACEMENTS: Array<[RegExp, string]> = [
  [/[‘’‚‛′]/g, "'"],
  [/[“”„‟″]/g, '"'],
  [/[–—―−]/g, "-"],
  [/…/g, "..."],
  [/[  -​  　]/g, " "],
  [/[•·]/g, "-"],
];

export function toGsm7(text: string): string {
  let out = text.normalize("NFC");
  for (const [pattern, replacement] of REPLACEMENTS) out = out.replace(pattern, replacement);
  out = [...out].filter((ch) => GSM7_CHARS.has(ch)).join("");
  return out
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Strips wrapping quotes / labels a model sometimes adds ("SMS: …"). */
export function stripModelWrapping(text: string): string {
  return text
    .trim()
    .replace(/^(?:sms|message|text)\s*:\s*/i, "")
    .replace(/^["'`\u2018\u2019\u201C\u201D]+|["'`\u2018\u2019\u201C\u201D]+$/g, "")
    .trim();
}

/** Returns the first candidate that fits within the limit (after GSM-7 normalisation). */
export function firstThatFits(candidates: string[], limit = MAX_SMS_CHARS): string {
  for (const candidate of candidates) {
    const normalised = toGsm7(candidate);
    if (normalised.length <= limit) return normalised;
  }
  const last = toGsm7(candidates[candidates.length - 1] ?? "");
  return last.slice(0, limit);
}

/**
 * Shortens text to at most `max` characters, cutting at a word boundary and
 * dropping dangling punctuation. `ellipsis` is appended only when cut.
 */
export function clip(text: string, max: number, ellipsis = "..."): string {
  const t = text.trim().replace(/\s+/g, " ");
  if (t.length <= max) return t;
  const room = Math.max(1, max - ellipsis.length);
  const cut = t.slice(0, room);
  const atWord = cut.lastIndexOf(" ") > room * 0.5 ? cut.slice(0, cut.lastIndexOf(" ")) : cut;
  return atWord.replace(/[\s,;:.&+-]+$/, "") + ellipsis;
}
