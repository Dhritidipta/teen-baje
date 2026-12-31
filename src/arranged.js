import { FAULTS } from './faults.js';

// A night somebody has arranged for somebody else: what breaks and where, with
// words of their own. All of it travels in the link, since there is no server.

const HASH = '#arranged=';
export const MAX_NAME = 30;
export const MAX_WORDS = 280;

const textOf = (value, longest) => (typeof value === 'string' ? value.trim().slice(0, longest) : '');

/**
 * Accepts anything and returns a night that can be played, or null:
 *
 *   seed      decides everything that was not chosen
 *   faultId   a key of FAULTS, and `root` one of the services it can happen to
 *   from      who arranged it
 *   opening   a message in the team chat at the start
 *   closing   a note at the end of the report, such as how it went in real life
 */
export function cleanArranged(raw) {
  const { seed, faultId, root, from, opening, closing } = raw ?? {};
  if (!Object.hasOwn(FAULTS, faultId) || !FAULTS[faultId].where.includes(root)) return null;
  return {
    seed: Number.isInteger(seed) && seed >= 0 ? seed : 0,
    faultId,
    root,
    from: textOf(from, MAX_NAME) || 'A friend',
    opening: textOf(opening, MAX_WORDS),
    closing: textOf(closing, MAX_WORDS),
  };
}

/** The end of a web address that holds the night. Not a secret, but not readable at a glance either. */
export function arrangedToHash(night) {
  const bytes = new TextEncoder().encode(JSON.stringify(night));
  return HASH + btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

/** The night in a web address, or null if there is none that can be played. */
export function arrangedFromHash(hash) {
  if (!hash.startsWith(HASH)) return null;
  try {
    const text = atob(hash.slice(HASH.length).replaceAll('-', '+').replaceAll('_', '/'));
    return cleanArranged(JSON.parse(new TextDecoder().decode(Uint8Array.from(text, (letter) => letter.charCodeAt(0)))));
  } catch {
    return null;
  }
}
