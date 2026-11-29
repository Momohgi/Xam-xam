export interface PWACapabilitiesStatus {
  hasManifest: boolean;
  serviceWorkerActive: boolean;
  offlineCacheReady: boolean;
  backgroundSyncSupported: boolean;
  periodicSyncSupported: boolean;
  notificationsSupported: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
}

export interface SharedTargetPayload {
  title: string;
  text: string;
  url: string;
  images: Array<{ name: string; mimeType: string; base64: string }>;
  receivedAt: number;
}

export function initPWARegistration() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      registration.update().catch(() => {});
      console.log('[PWA] Service Worker registered with scope:', registration.scope);

      // Warm offline cache once active
      if (registration.active) {
        registration.active.postMessage({ type: 'WARM_OFFLINE_CACHE' });
      }

      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed') {
            if (navigator.serviceWorker.controller) {
              console.log('[PWA] New version ready, activating...');
              installing.postMessage({ type: 'SKIP_WAITING' });
            } else {
              console.log('[PWA] App cached for full offline use.');
            }
          }
        });
      });

      // Register Background Sync tag when supported
      const regAny = registration as ServiceWorkerRegistration & {
        sync?: { register: (tag: string) => Promise<void> };
        periodicSync?: { register: (tag: string, opts: { minInterval: number }) => Promise<void> };
      };

      if (regAny.sync) {
        regAny.sync.register('sync-study-sheets').catch(() => {
          // Silently ignore if offline/unsupported
        });
      }

      // Register Periodic Background Sync when supported and permitted
      if (regAny.periodicSync && 'permissions' in navigator) {
        try {
          const status = await navigator.permissions.query({
            name: 'periodic-background-sync' as PermissionName,
          });
          if (status.state === 'granted') {
            await regAny.periodicSync.register('refresh-study-cache', {
              minInterval: 24 * 60 * 60 * 1000, // 24 hours
            });
          }
        } catch {
          // Periodic sync permission may not be available in all browsers
        }
      }
    } catch (err) {
      console.warn('[PWA] Service Worker registration error:', err);
    }
  });
}

export async function getPWACapabilitiesStatus(): Promise<PWACapabilitiesStatus> {
  if (typeof window === 'undefined') {
    return {
      hasManifest: false,
      serviceWorkerActive: false,
      offlineCacheReady: false,
      backgroundSyncSupported: false,
      periodicSyncSupported: false,
      notificationsSupported: false,
      notificationPermission: 'unsupported',
    };
  }

  const manifestLink = document.querySelector('link[rel="manifest"]');
  let swActive = false;
  let syncSupported = false;
  let periodicSupported = false;

  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      swActive = Boolean(reg && (reg.active || reg.waiting || reg.installing));
      if (reg) {
        syncSupported = 'sync' in reg;
        periodicSupported = 'periodicSync' in reg;
      } else {
        syncSupported = 'SyncManager' in window;
        periodicSupported = 'PeriodicSyncManager' in window;
      }
    } catch {
      swActive = false;
    }
  }

  let cacheReady = false;
  if ('caches' in window) {
    try {
      const keys = await caches.keys();
      cacheReady = keys.some((k) => k.startsWith('fiche-gainde-'));
    } catch {
      cacheReady = false;
    }
  }

  const notifSupported = 'Notification' in window;
  const notifPerm: NotificationPermission | 'unsupported' = notifSupported
    ? Notification.permission
    : 'unsupported';

  return {
    hasManifest: Boolean(manifestLink),
    serviceWorkerActive: swActive,
    offlineCacheReady: cacheReady,
    backgroundSyncSupported: syncSupported,
    periodicSyncSupported: periodicSupported,
    notificationsSupported: notifSupported,
    notificationPermission: notifPerm,
  };
}

export async function enableStudyNotifications(language: 'fr' | 'en' = 'fr'): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return false;
    }

    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(
        language === 'fr'
          ? 'Rappels activés · Fiche Intelligente Gaindé'
          : 'Study Alerts Enabled · Fiche Intelligente',
        {
          body:
            language === 'fr'
              ? 'Vos fiches de cours sont synchronisées pour la révision hors-ligne et les alertes d’examen.'
              : 'Your study sheets are synced for offline revision and exam alerts.',
          icon: '/gainde-icon-192x192.png',
          badge: '/gainde-icon-72x72.png',
          tag: 'gainde-study-ready',
        }
      );
    }
    return true;
  } catch (err) {
    console.warn('[PWA] Notification activation error:', err);
    return false;
  }
}

export async function consumeSharedTargetPayload(): Promise<SharedTargetPayload | null> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return null;
  }
  try {
    const cache = await caches.open('fiche-gainde-share-v1');
    const response = await cache.match('/shared-target-payload.json');
    if (!response) return null;
    const payload = (await response.json()) as SharedTargetPayload;
    await cache.delete('/shared-target-payload.json');
    return payload;
  } catch {
    return null;
  }
}
