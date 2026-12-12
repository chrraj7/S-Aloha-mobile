/**
 * Search: a reference opens its record (`GET /api/links/resolve`); any other text searches what
 * S-Aloha indexes for reuse (`GET /api/search`: published articles, known errors and resolved
 * problems, resolved incidents), best match first.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */

/** A result of `GET /api/search`. */
export type SearchHit = { type: string; id: number; reference: string; title: string; status: string; snippet: string };

/** A record found by its reference (`GET /api/links/resolve`). */
export type Resolved = { type: string; id: number; reference: string; title: string; status: string };

/** `true` when the text is a reference of S-Aloha (INC-2026-0007, prb-2026-12, CI-0040...), case and spaces ignored. */
export const looksLikeReference = (text: string): boolean => /^[A-Z]{2,4}-\d{2,}(-\d+)?$/i.test(text.replace(/\s+/g, ''));

/** The results from what the API answers; anything unexpected reads as no result. */
export function hitsOf(value: unknown): SearchHit[] {
  if (!Array.isArray(value)) return [];
  return value.filter((hit): hit is SearchHit => !!hit && typeof hit === 'object' && Number.isInteger((hit as SearchHit).id) && typeof (hit as SearchHit).type === 'string');
}

/** A snippet on one line, cut when long; the index keeps passages with line breaks. */
export function snippetOf(text: string | null | undefined, max = 220): string {
  const flat = (text ?? '').replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}
