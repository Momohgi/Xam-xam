// Service Worker complet pour Fiche Intelligente · Xam-Xam & Teranga
// Inclut : Support Hors-Ligne intégral, Background Sync, Periodic Sync, Push Notifications et Share Target

const CACHE_VERSION = 'v6';
const STATIC_CACHE = `fiche-gainde-static-${CACHE_VERSION}`;
const RUNTIME_CACHE = `fiche-gainde-runtime-${CACHE_VERSION}`;
const SHARE_CACHE = 'fiche-gainde-share-v1';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.json',
  '/manifest.webmanifest',
  '/gainde-favicon.ico',
  '/gainde-favicon-48x48.png',
  '/gainde-apple-touch-icon.png',
  '/gainde-icon-48x48.png',
  '/gainde-icon-72x72.png',
  '/gainde-icon-96x96.png',
  '/gainde-icon-144x144.png',
  '/gainde-icon-192x192.png',
  '/gainde-icon-512x512.png',
  '/gainde-maskable-192x192.png',
  '/gainde-maskable-512x512.png',
  '/screenshot-desktop.png',
  '/screenshot-mobile.png',
];

// 1. INSTALLATION & PRÉ-CACHE RÉSILIENTS
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(async (cache) => {
      await Promise.allSettled(
        PRECACHE_URLS.map(async (url) => {
          try {
            const req = new Request(url, { cache: 'reload' });
            const res = await fetch(req);
            if (res && res.ok) {
              await cache.put(url, res);
            }
          } catch (err) {
            console.warn('[SW] Precache skip:', url, err);
          }
        })
      );
    }).then(() => self.skipWaiting())
  );
});

// 2. ACTIVATION & NETTOYAGE DES ANCIENS CACHES
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== STATIC_CACHE && key !== RUNTIME_CACHE && key !== SHARE_CACHE) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Helper: Convert Blob/File to base64 data URL inside SW
async function fileToPayload(file) {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  const base64 = btoa(binary);
  return {
    name: file.name || 'shared-image.jpg',
    mimeType: file.type || 'image/jpeg',
    base64,
  };
}

// 3. INTERCEPTION RÉSEAU, SHARE TARGET & MODE HORS-LIGNE
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // A. Web Share Target (POST /share-target) : Réception de photos/textes partagés depuis le téléphone
  if (event.request.method === 'POST' && url.pathname === '/share-target') {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const title = formData.get('title') || '';
          const text = formData.get('text') || '';
          const sharedUrl = formData.get('url') || '';
          const files = formData.getAll('images');

          const encodedImages = [];
          for (const f of files) {
            if (f && typeof f.arrayBuffer === 'function' && f.size > 0) {
              encodedImages.push(await fileToPayload(f));
            }
          }

          const payload = {
            title: String(title),
            text: String(text),
            url: String(sharedUrl),
            images: encodedImages,
            receivedAt: Date.now(),
          };

          const cache = await caches.open(SHARE_CACHE);
          await cache.put(
            '/shared-target-payload.json',
            new Response(JSON.stringify(payload), {
              headers: { 'Content-Type': 'application/json' },
            })
          );
        } catch (err) {
          console.warn('[SW] Share target error:', err);
        }
        return Response.redirect('/?shared=1', 303);
      })()
    );
    return;
  }

  // Ignorer les requêtes non-GET
  if (event.request.method !== 'GET') {
    return;
  }

  // Ne jamais cacher les appels API dynamiques ni les modules Vite dev/source
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/node_modules/') ||
    url.searchParams.has('t') ||
    url.searchParams.has('v') ||
    url.searchParams.has('import')
  ) {
    return;
  }

  // B. Requêtes de navigation (Pages HTML) : Network-First + Cache + Fallback Offline
  if (event.request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(event.request);
          if (networkResponse && networkResponse.ok) {
            const cache = await caches.open(STATIC_CACHE);
            cache.put('/', networkResponse.clone());
            cache.put('/index.html', networkResponse.clone());
          }
          return networkResponse;
        } catch {
          const cachedIndex =
            (await caches.match(event.request)) ||
            (await caches.match('/')) ||
            (await caches.match('/index.html')) ||
            (await caches.match('/offline.html'));
          return cachedIndex || new Response('Mode Hors Ligne', { status: 200, headers: { 'Content-Type': 'text/html' } });
        }
      })()
    );
    return;
  }

  // C. Google Fonts : Cache-First longue durée
  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request)
          .then((res) => {
            if (res && (res.ok || res.type === 'opaque')) {
              const clone = res.clone();
              caches.open(RUNTIME_CACHE).then((cache) => cache.put(event.request, clone));
            }
            return res;
          })
          .catch(() => new Response('', { status: 408 }));
      })
    );
    return;
  }

  // D. Manifestes & Icônes : Network-First pour refléter immédiatement tout changement d'icône PWA
  if (
    url.origin === self.location.origin &&
    (url.pathname === '/manifest.json' ||
      url.pathname === '/manifest.webmanifest' ||
      url.pathname.startsWith('/gainde-') ||
      url.pathname === '/favicon.ico' ||
      url.pathname === '/apple-touch-icon.png')
  ) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const clone = networkResponse.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(event.request, clone));
          }
          return networkResponse;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // E. Autres ressources mêmes-origines (JS, CSS, Images) : Network-First avec Fallback Cache
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const clone = networkResponse.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(event.request, clone));
          }
          return networkResponse;
        })
        .catch(() => caches.match(event.request))
    );
  }
});

// 4. BACKGROUND SYNC (Synchronisation en arrière-plan)
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-study-sheets' || event.tag === 'sync-offline-notes') {
    event.waitUntil(
      (async () => {
        try {
          const cache = await caches.open(STATIC_CACHE);
          await cache.addAll(['/manifest.json', '/offline.html']).catch(() => {});
          const clients = await self.clients.matchAll({ includeUncontrolled: true });
          for (const client of clients) {
            client.postMessage({
              type: 'BACKGROUND_SYNC_COMPLETE',
              tag: event.tag,
              timestamp: Date.now(),
            });
          }
        } catch (err) {
          console.warn('[SW] Background sync warning:', err);
        }
      })()
    );
  }
});

// 5. PERIODIC BACKGROUND SYNC (Synchronisation périodique pour révisions & cache)
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'refresh-study-cache' || event.tag === 'daily-revision-check') {
    event.waitUntil(
      (async () => {
        try {
          const cache = await caches.open(STATIC_CACHE);
          await Promise.allSettled(
            ['/', '/index.html', '/manifest.json', '/offline.html'].map(async (u) => {
              const res = await fetch(u, { cache: 'reload' });
              if (res && res.ok) await cache.put(u, res);
            })
          );
        } catch (err) {
          console.warn('[SW] Periodic sync warning:', err);
        }
      })()
    );
  }
});

// 6. PUSH NOTIFICATIONS (Rappels d'examens & alertes de révision)
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Fiche Intelligente · Gaindé',
    body: 'C’est l’heure de réviser vos flashcards et fiches de cours !',
    url: '/?tab=flashcards',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/gainde-icon-192x192.png',
      badge: '/gainde-icon-72x72.png',
      vibrate: [100, 50, 100],
      data: { url: payload.url || '/' },
      actions: [
        { action: 'open', title: 'Réviser maintenant' },
        { action: 'dismiss', title: 'Plus tard' },
      ],
    })
  );
});

// 7. CLIC SUR NOTIFICATION
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;

  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

// 8. MESSAGES DE L'APPLICATION CLIENTE
self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (event.data.type === 'WARM_OFFLINE_CACHE') {
    event.waitUntil(
      caches.open(STATIC_CACHE).then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((u) => fetch(u).then((r) => (r.ok ? cache.put(u, r) : null)))
        )
      )
    );
  }
});