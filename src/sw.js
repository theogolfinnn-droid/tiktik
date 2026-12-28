import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { clientsClaim } from 'workbox-core';

self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST, { ignoreURLParametersMatching: [/.*/] });
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

self.addEventListener('fetch', (event) => {
  const u = new URL(event.request.url);
  if (event.request.method !== 'POST' || !u.pathname.endsWith('/share-target')) return;
  event.respondWith(
    (async () => {
      const dir = u.pathname.replace(/share-target$/, '');
      try {
        const form = await event.request.formData();
        const cache = await caches.open('tiktik-share');
        for (const k of await cache.keys()) await cache.delete(k);
        const text = [form.get('title'), form.get('text'), form.get('url')].filter(Boolean).join('\n');
        if (text) await cache.put(new Request(`${dir}shared-text`), new Response(text));
        let i = 0;
        for (const f of form.getAll('files')) {
          if (typeof f === 'string') continue;
          await cache.put(new Request(`${dir}shared-file-${i++}`), new Response(f, { headers: { 'content-type': f.type, 'x-name': encodeURIComponent(f.name || 'file') } }));
        }
      } catch {}
      return Response.redirect(`${dir}#/trips?share=1`, 303);
    })()
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  const opts = event.oldSubscription?.options;
  if (!opts) return;
  event.waitUntil(self.registration.pushManager.subscribe(opts).catch(() => {}));
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data?.text() };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'TikTik', {
      body: data.body || '',
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      tag: data.tag,
      data: { url: data.url || './apps/main/#/chores' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const u = new URL(event.notification.data?.url || './', self.registration.scope);
  if (u.pathname === new URL(self.registration.scope).pathname || u.pathname.endsWith('/index.html')) u.pathname = new URL('apps/main/', self.registration.scope).pathname;
  const url = u.href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
          client.navigate?.(url);
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
