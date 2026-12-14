/* خادمي service worker.
   - Network-first: أي طلب بيروح للشبكة الأول، والكاش احتياطي بس لو النت قطع.
   - لو الملف ده اتسجّل من مسار قديم (مش /pharos/sw.js) بيمسح نفسه فوراً.
   - أي كاش قديم بيتمسح عند التحديث. */

const VERSION = 'pharos-v10';
const EXPECTED_PATH = '/pharos/sw.js';
const IS_CURRENT_PATH = self.location.pathname === EXPECTED_PATH;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
    if (!IS_CURRENT_PATH) {
      // نسخة قديمة في مسار قديم: تتشال خالص وتعمل reload للصفحة
      await self.registration.unregister();
      const cs = await self.clients.matchAll({ type: 'window' });
      cs.forEach((c) => c.navigate(c.url).catch(() => {}));
      return;
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;
  event.respondWith(
    fetch(req, { cache: 'no-store' })
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      })
      .catch(async () => (await caches.match(req)) || Response.error())
  );
});
