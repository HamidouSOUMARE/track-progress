import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Le service worker vit dans public/ et n'est pas compilé avec l'app. On charge
 * donc le fichier réel dans une portée simulée : tester une copie de sa logique
 * laisserait les deux diverger sans prévenir.
 */
const SOURCE = readFileSync("public/sw.js", "utf8");
const ORIGIN = "https://track-progress.test";

function absolute(key: string | { url: string }): string {
  return new URL(typeof key === "string" ? key : key.url, ORIGIN).href;
}

function fakeCaches() {
  const stores = new Map<string, Map<string, Response>>();

  const open = async (name: string) => {
    const store = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, store);

    return {
      addAll: async (urls: string[]) => {
        for (const url of urls) {
          store.set(absolute(url), new Response("coquille"));
        }
      },
      put: async (request: { url: string }, response: Response) => {
        store.set(absolute(request), response);
      },
    };
  };

  return {
    stores,
    api: {
      open,
      match: async (key: string | { url: string }) => {
        for (const store of stores.values()) {
          const hit = store.get(absolute(key));
          if (hit) {
            return hit;
          }
        }
        return undefined;
      },
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
    },
  };
}

interface Handlers {
  install?: (event: { waitUntil: (task: Promise<unknown>) => void }) => void;
  activate?: (event: { waitUntil: (task: Promise<unknown>) => void }) => void;
  fetch?: (event: { request: unknown; respondWith: (task: Promise<Response>) => void }) => void;
  message?: (event: { data: unknown; waitUntil: (task: Promise<unknown>) => void }) => void;
  notificationclick?: (event: {
    action: string;
    notification: { close: () => void };
    waitUntil: (task: Promise<unknown>) => void;
  }) => void;
}

interface FakeWindow {
  postMessage: ReturnType<typeof vi.fn>;
  focus: ReturnType<typeof vi.fn>;
  visibilityState?: DocumentVisibilityState;
}

function load(fetchImpl: typeof fetch, windows: FakeWindow[] = []) {
  const handlers: Handlers = {};
  const skipWaiting = vi.fn();
  const claim = vi.fn();
  const caches = fakeCaches();

  const self = {
    addEventListener: (type: keyof Handlers, handler: never) => {
      handlers[type] = handler;
    },
    skipWaiting,
    registration: { showNotification: vi.fn(async () => undefined) },
    clients: {
      claim,
      matchAll: vi.fn(async () => windows),
      openWindow: vi.fn(async () => undefined),
    },
    location: { origin: ORIGIN },
  };

  new Function("self", "caches", "fetch", SOURCE)(self, caches.api, fetchImpl);

  return {
    handlers,
    skipWaiting,
    claim,
    caches,
    clients: self.clients,
    showNotification: self.registration.showNotification,
  };
}

function request(url: string, options: { method?: string; mode?: string } = {}) {
  return { url, method: options.method ?? "GET", mode: options.mode ?? "no-cors" };
}

async function run(
  handler: ((event: { waitUntil: (task: Promise<unknown>) => void }) => void) | undefined,
) {
  const tasks: Promise<unknown>[] = [];
  handler?.({ waitUntil: (task) => tasks.push(task) });
  await Promise.all(tasks);
}

async function respond(handlers: Handlers, target: ReturnType<typeof request>) {
  let responded: Promise<Response> | null = null;
  handlers.fetch?.({ request: target, respondWith: (task) => (responded = task) });

  return responded as Promise<Response> | null;
}

let online: ReturnType<typeof vi.fn>;

beforeEach(() => {
  online = vi.fn(async () => new Response("depuis le réseau"));
});

describe("installation", () => {
  it("met la coquille en cache et prend la main aussitôt", async () => {
    const { handlers, skipWaiting, caches } = load(online as never);

    await run(handlers.install);

    const cached = await caches.api.match("/");
    expect(await cached?.text()).toBe("coquille");
    expect(skipWaiting).toHaveBeenCalled();
  });
});

describe("activation", () => {
  it("supprime les caches des versions précédentes", async () => {
    const { handlers, claim, caches } = load(online as never);
    await caches.api.open("track-progress-v0");
    await caches.api.open("track-progress-v1");

    await run(handlers.activate);

    expect(await caches.api.keys()).toEqual(["track-progress-v1"]);
    expect(claim).toHaveBeenCalled();
  });
});

describe("navigation", () => {
  it("sert la version du réseau et la garde de côté", async () => {
    const { handlers, caches } = load(online as never);

    const response = await respond(handlers, request(`${ORIGIN}/`, { mode: "navigate" }));

    expect(await response?.text()).toBe("depuis le réseau");
    expect(online).toHaveBeenCalled();
    expect(await (await caches.api.match("/"))?.text()).toBe("depuis le réseau");
  });

  it("bascule sur le cache quand le réseau manque", async () => {
    const offline = vi.fn(async () => {
      throw new Error("hors ligne");
    });
    const { handlers } = load(offline as never);
    await run(handlers.install).catch(() => undefined);

    const response = await respond(handlers, request(`${ORIGIN}/`, { mode: "navigate" }));

    expect(await response?.text()).toBe("coquille");
  });

  it("retombe sur l'accueil pour une page jamais visitée", async () => {
    const offline = vi.fn(async () => {
      throw new Error("hors ligne");
    });
    const { handlers, caches } = load(offline as never);
    const cache = await caches.api.open("track-progress-v1");
    await cache.addAll(["/"]);

    const response = await respond(handlers, request(`${ORIGIN}/inconnu`, { mode: "navigate" }));

    expect(await response?.text()).toBe("coquille");
  });
});

describe("fichiers statiques", () => {
  it("ne redemande pas au réseau ce qu'il a déjà", async () => {
    const { handlers } = load(online as never);
    const asset = request(`${ORIGIN}/_next/static/chunks/abc123.js`);

    await respond(handlers, asset);
    await respond(handlers, asset);

    expect(online).toHaveBeenCalledTimes(1);
  });
});

describe("requêtes laissées de côté", () => {
  it("ne touche pas aux autres domaines", async () => {
    const { handlers } = load(online as never);

    expect(await respond(handlers, request("https://autre.test/script.js"))).toBeNull();
  });

  it("ne touche pas aux requêtes qui modifient l'état", async () => {
    const { handlers } = load(online as never);

    expect(await respond(handlers, request(`${ORIGIN}/`, { method: "POST" }))).toBeNull();
  });
});

describe("notifications du repos", () => {
  const ongoing = { title: "Repos jusqu'à 14:32", options: { body: "Squat", tag: "rest" } };
  const finished = { title: "À toi ! Repos terminé", options: { body: "Squat", tag: "rest" } };

  function fakeWindow(visibilityState: DocumentVisibilityState = "hidden"): FakeWindow {
    return { postMessage: vi.fn(), focus: vi.fn(async () => undefined), visibilityState };
  }

  /** Lance un message sans attendre sa fin : le worker reste éveillé jusqu'au repos. */
  function send(handlers: Handlers, data: unknown) {
    const tasks: Promise<unknown>[] = [];
    handlers.message?.({ data, waitUntil: (task) => tasks.push(task) });
    return tasks;
  }

  function click(handlers: Handlers, action: string) {
    const close = vi.fn();
    const tasks: Promise<unknown>[] = [];
    handlers.notificationclick?.({
      action,
      notification: { close },
      waitUntil: (task) => tasks.push(task),
    });
    return { close, tasks };
  }

  async function flush() {
    await vi.advanceTimersByTimeAsync(0);
  }

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("sonne la fin du repos alors que la page est en pause", async () => {
    const { handlers, showNotification } = load(online as never, [fakeWindow("hidden")]);

    const tasks = send(handlers, {
      type: "rest-schedule",
      endsAt: Date.now() + 90_000,
      ongoing,
      finished,
    });

    expect(tasks).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(89_000);
    expect(showNotification).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1_000);
    expect(showNotification).toHaveBeenCalledWith(finished.title, finished.options);
    await Promise.all(tasks);
  });

  it("reste muet quand l'app est sous les yeux", async () => {
    const { handlers, showNotification } = load(online as never, [fakeWindow("visible")]);

    send(handlers, { type: "rest-schedule", endsAt: Date.now() + 1_000, ongoing, finished });
    await vi.advanceTimersByTimeAsync(1_000);

    expect(showNotification).not.toHaveBeenCalled();
  });

  it("oublie un repos annulé", async () => {
    const { handlers, showNotification } = load(online as never, [fakeWindow()]);

    const tasks = send(handlers, {
      type: "rest-schedule",
      endsAt: Date.now() + 1_000,
      ongoing,
      finished,
    });
    send(handlers, { type: "rest-cancel" });
    await vi.advanceTimersByTimeAsync(5_000);

    expect(showNotification).not.toHaveBeenCalled();
    // Le worker n'a plus de raison de rester éveillé.
    await Promise.all(tasks);
  });

  it("ignore un message mal formé", () => {
    const { handlers } = load(online as never);

    expect(send(handlers, { type: "rest-schedule", endsAt: "bientôt" })).toHaveLength(0);
  });

  it("allonge le repos de 30 s sans réveiller la page", async () => {
    const page = fakeWindow();
    const { handlers, showNotification } = load(online as never, [page]);
    const endsAt = new Date("2026-12-03T14:32:00").getTime();
    vi.setSystemTime(endsAt - 60_000);
    send(handlers, { type: "rest-schedule", endsAt, ongoing, finished });

    const { close } = click(handlers, "extend");
    await flush();

    expect(close).toHaveBeenCalled();
    expect(page.postMessage).toHaveBeenCalledWith({ type: "rest-action", action: "extend" });
    expect(showNotification).toHaveBeenCalledWith("Repos jusqu'à 14:32", ongoing.options);
    expect(page.focus).not.toHaveBeenCalled();

    // La fin prévue est repoussée : rien à 14:32:00, l'alerte à 14:32:30.
    showNotification.mockClear();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(showNotification).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(showNotification).toHaveBeenCalledWith(finished.title, finished.options);
  });

  it("passe le repos : plus d'alerte de fin, et la page est prévenue", async () => {
    const page = fakeWindow();
    const { handlers, showNotification } = load(online as never, [page]);
    send(handlers, { type: "rest-schedule", endsAt: Date.now() + 10_000, ongoing, finished });

    click(handlers, "skip");
    await vi.advanceTimersByTimeAsync(20_000);

    expect(page.postMessage).toHaveBeenCalledWith({ type: "rest-action", action: "skip" });
    expect(showNotification).not.toHaveBeenCalled();
  });

  it("ramène l'app au premier plan quand on touche la notification", async () => {
    const page = fakeWindow();
    const { handlers } = load(online as never, [page]);

    await Promise.all(click(handlers, "").tasks);

    expect(page.focus).toHaveBeenCalled();
  });

  it("rouvre l'app si elle a été fermée", async () => {
    const { handlers, clients } = load(online as never, []);

    await Promise.all(click(handlers, "").tasks);

    expect(clients.openWindow).toHaveBeenCalledWith("/");
  });
});
