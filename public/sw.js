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

const CACHE = "track-progress-v1";
const FALLBACK = "/";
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

  event.respondWith(request.mode === "navigate" ? networkFirst(request) : cacheFirst(request));
});

/*
 * Notifications du repos.
 *
 * Chrome Android met en pause les minuteurs d'une page en arrière-plan : la fin
 * du repos est donc attendue ici, où le temps continue de passer. La page
 * envoie l'heure de fin et les notifications toutes prêtes ; `waitUntil` garde
 * le worker éveillé jusque-là (Chrome tolère environ cinq minutes).
 *
 * Les boutons +30 s et Passer agissent sur place, sans réveiller la page : elle
 * est peut-être en pause. On la prévient quand même, pour qu'elle se recale à
 * son réveil. Un appui sur la notification ramène l'app au premier plan.
 */
const EXTEND_MS = 30000;

/** Repos attendu : un seul à la fois, le suivant remplace le précédent. */
let pendingRest = null;

function cancelRest() {
  if (pendingRest) {
    clearTimeout(pendingRest.timer);
    pendingRest.release();
    pendingRest = null;
  }
}

function scheduleRest(rest) {
  cancelRest();

  return new Promise((release) => {
    const entry = { ...rest, release, timer: 0 };
    entry.timer = setTimeout(() => {
      pendingRest = null;
      finishRest(entry).finally(release);
    }, Math.max(0, rest.endsAt - Date.now()));
    pendingRest = entry;
  });
}

async function windowClients() {
  return self.clients.matchAll({ type: "window", includeUncontrolled: true });
}

/** App sous les yeux : l'écran du minuteur s'en charge déjà. */
async function finishRest(rest) {
  const windows = await windowClients();
  if (windows.some((client) => client.visibilityState === "visible")) {
    return;
  }

  await self.registration.showNotification(rest.finished.title, rest.finished.options);
}

function formatClock(timestamp) {
  return new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }).format(
    timestamp,
  );
}

function isNotificationSpec(spec) {
  return typeof spec === "object" && spec !== null && typeof spec.title === "string";
}

self.addEventListener("message", (event) => {
  const data = event.data;

  if (
    data?.type === "rest-schedule" &&
    typeof data.endsAt === "number" &&
    isNotificationSpec(data.ongoing) &&
    isNotificationSpec(data.finished)
  ) {
    event.waitUntil(
      scheduleRest({ endsAt: data.endsAt, ongoing: data.ongoing, finished: data.finished }),
    );
  } else if (data?.type === "rest-cancel") {
    cancelRest();
  }
});

self.addEventListener("notificationclick", (event) => {
  const action = event.action;
  event.notification.close();
  event.waitUntil(onNotificationClick(action));
});

async function onNotificationClick(action) {
  const windows = await windowClients();
  const client = windows[0];

  if (action === "extend" || action === "skip") {
    const rest = pendingRest;
    client?.postMessage({ type: "rest-action", action });

    if (action === "skip" || !rest) {
      cancelRest();
      return;
    }

    const endsAt = rest.endsAt + EXTEND_MS;
    await self.registration.showNotification(
      `Repos jusqu'à ${formatClock(endsAt)}`,
      rest.ongoing.options,
    );
    await scheduleRest({ ...rest, endsAt });
    return;
  }

  if (client) {
    await client.focus();
    return;
  }

  await self.clients.openWindow("/");
}
