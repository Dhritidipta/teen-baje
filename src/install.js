/**
 * Lets the website be installed as an app and opened without a connection.
 * A copy of the page saved to disk has none of these files and needs none.
 */
export function makeInstallable() {
  if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  for (const [rel, href] of [['manifest', 'manifest.webmanifest'], ['apple-touch-icon', 'icon-192.png']]) {
    document.head.append(Object.assign(document.createElement('link'), { rel, href }));
  }
  // Private windows and some settings refuse; the page works the same without it.
  navigator.serviceWorker?.register('sw.js').catch(() => {});
}
