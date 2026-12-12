/*
 * Service worker de TrackProgress.
 *
 * Écrit à la main : l'app est entièrement statique et ne parle à aucune API,
 * donc quelques règles suffisent — et il n'y a rien à resuivre à chaque montée
 * de version de Next.
 *
 * Le piège d'un service worker est de servir une version périmée pour
 * toujours. Trois garde-fous ici : le réseau fait foi pour la page, le cache
 * est versionné et les anciens sont supprimés, et la nouvelle version prend la
 * main sans attendre la fermeture des onglets.
 */

const CACHE = "track-progress-v2";
const FALLBACK = "/";
/**
 * Fichiers sans empreinte dans leur nom mais dont le contenu change : le
 * manifeste porte le nom de l'app, qui diffère entre la version de test et la
 * production. Servis depuis le cache, ils resteraient figés pour toujours.
 */
const FRESH = new Set(["/manifest.webmanifest"]);
const SHELL = [FALLBACK, "/manifest.webmanifest", "/icon.svg", "/icon-192.png", "/badge-96.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

/** On ne touche ni aux autres domaines ni aux requêtes qui modifient l'état. */
function isCacheable(request) {
  return request.method === "GET" && new URL(request.url).origin === self.location.origin;
}

/** Page : le réseau fait foi, le cache ne sert que s'il est injoignable. */
async function networkFirst(request) {
  try {
    const response = await fetch(request);

    if (response.ok) {
      const cache = await caches.open(CACHE);
      await cache.put(request, response.clone());
    }

    return response;
  } catch (error) {
    const cached = (await caches.match(request)) ?? (await caches.match(FALLBACK));

    if (cached) {
      return cached;
    }

    throw error;
  }
}

/** Fichiers dont le nom porte déjà une empreinte : le cache fait foi. */
async function cacheFirst(request) {
  const cached = await caches.match(request);

  if (cached) {
    return cached;
  }

  const response = await fetch(request);

  if (response.ok) {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  }

  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (!isCacheable(request)) {
    return;
  }

  const fresh = request.mode === "navigate" || FRESH.has(new URL(request.url).pathname);
  event.respondWith(fresh ? networkFirst(request) : cacheFirst(request));
});

/*
 * Notifications du repos.
 *
 * Écran verrouillé, Chrome Android fige la page et ce worker : la fin du repos
 * est attendue par le serveur, qui réveille le téléphone par un push au bon
 * moment. Les boutons +30 s et Passer préviennent le serveur directement, sans
 * passer par la page, peut-être figée ; elle est prévenue aussi pour se recaler
 * à son réveil. Un appui sur la notification ramène l'app au premier plan.
 */
const EXTEND_MS = 30000;

async function windowClients() {
  return self.clients.matchAll({ type: "window", includeUncontrolled: true });
}

function formatClock(timestamp) {
  return new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(timestamp);
}

self.addEventListener("push", (event) => {
  let data = null;
  try {
    data = event.data?.json() ?? null;
  } catch {
    return;
  }

  if (data?.type === "rest-finished" && typeof data.title === "string") {
    event.waitUntil(showRestFinished(data));
  }
});

/** App sous les yeux : l'écran du minuteur s'en charge déjà. */
async function showRestFinished(data) {
  const windows = await windowClients();
  if (windows.some((client) => client.visibilityState === "visible")) {
    return;
  }

  await self.registration.showNotification(data.title, data.options ?? {});
}

async function updateRestAlarm(restId, update) {
  try {
    await fetch(`/api/rest-alarms/${encodeURIComponent(restId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(update),
    });
  } catch {
    // Hors ligne : la page reprendra la main à son réveil.
  }
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(onNotificationClick(event.action, event.notification));
});

async function onNotificationClick(action, notification) {
  const windows = await windowClients();
  const client = windows[0];
  const data = notification.data ?? {};

  if (action === "extend" || action === "skip") {
    client?.postMessage({ type: "rest-action", action });

    if (typeof data.restId !== "string") {
      return;
    }

    if (action === "skip") {
      await updateRestAlarm(data.restId, { type: "cancel" });
      return;
    }

    const endsAt = (typeof data.endsAt === "number" ? data.endsAt : Date.now()) + EXTEND_MS;
    await Promise.all([
      updateRestAlarm(data.restId, { type: "reschedule", endsAt }),
      self.registration.showNotification(`Repos jusqu'à ${formatClock(endsAt)}`, {
        body: notification.body,
        tag: notification.tag,
        icon: notification.icon,
        badge: notification.badge,
        silent: true,
        requireInteraction: true,
        actions: notification.actions,
        data: { ...data, endsAt },
      }),
    ]);
    return;
  }

  if (client) {
    await client.focus();
    return;
  }

  await self.clients.openWindow("/");
}
