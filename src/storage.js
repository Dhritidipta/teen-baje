/**
 * The browser's storage, or an empty stand-in. Files opened from a phone's
 * downloads or inside a preview are not allowed any storage, and there even
 * mentioning `localStorage` throws.
 */
export function openStorage(scope = globalThis) {
  try {
    const { localStorage } = scope;
    localStorage.getItem('');
    return localStorage;
  } catch {
    const kept = new Map();
    return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
  }
}
