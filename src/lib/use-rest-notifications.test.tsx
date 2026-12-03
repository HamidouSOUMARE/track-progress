import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { TimerPeriod } from "@/components/RestTimer";
import { useRestNotifications } from "@/lib/use-rest-notifications";

let visibility: DocumentVisibilityState = "visible";
const showNotification = vi.fn(async () => undefined);
const close = vi.fn();
const getNotifications = vi.fn(async () => [{ close, data: { kind: "ongoing" } }]);
const subscription = {
  toJSON: () => ({
    endpoint: "https://fcm.googleapis.com/fcm/send/abc",
    keys: { p256dh: "cle", auth: "secret" },
  }),
};
let pushManager: { getSubscription: () => Promise<unknown>; subscribe: () => Promise<unknown> } | undefined;
let onMessage: ((event: MessageEvent) => void) | null = null;
let fetchMock: ReturnType<typeof vi.fn>;

function setVisibility(state: DocumentVisibilityState) {
  visibility = state;
  document.dispatchEvent(new Event("visibilitychange"));
}

/** Requêtes envoyées au serveur d'alertes, dans l'ordre. */
function calls(): { url: string; method: string; body: Record<string, unknown> }[] {
  return fetchMock.mock.calls.map(([url, init]) => ({
    url: url as string,
    method: (init as RequestInit).method ?? "GET",
    body: JSON.parse((init as RequestInit).body as string) as Record<string, unknown>,
  }));
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQ");
  visibility = "visible";
  showNotification.mockClear();
  close.mockClear();
  fetchMock = vi.fn(async () => new Response("{}", { status: 201 }));
  vi.stubGlobal("fetch", fetchMock);
  pushManager = {
    getSubscription: async () => subscription,
    subscribe: async () => subscription,
  };
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => visibility,
  });
  Object.defineProperty(window, "Notification", {
    configurable: true,
    value: { permission: "granted" },
  });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: {
      getRegistration: async () => ({ showNotification, getNotifications, pushManager }),
      addEventListener: (_type: string, listener: (event: MessageEvent) => void) => {
        onMessage = listener;
      },
      removeEventListener: () => {
        onMessage = null;
      },
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function restEnding(inSeconds: number, key = 1): Extract<TimerPeriod, { kind: "rest" }> {
  return {
    key,
    kind: "rest",
    endsAt: Date.now() + inSeconds * 1000,
    seconds: inSeconds,
    message: "Souffle",
    caption: "Série 2 sur 4 · Squat",
  };
}

function setup(rest: TimerPeriod | null, enabled = true) {
  const onExtend = vi.fn();
  const onSkip = vi.fn();
  const hook = renderHook(
    (props: { rest: TimerPeriod | null }) =>
      useRestNotifications({ rest: props.rest, enabled, onExtend, onSkip }),
    { initialProps: { rest } },
  );
  return { ...hook, onExtend, onSkip };
}

describe("alerte serveur", () => {
  it("confie la fin du repos au serveur dès le début du repos", async () => {
    const rest = restEnding(90);
    setup(rest);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [request] = calls();
    expect(request).toMatchObject({ url: "/api/rest-alarms", method: "POST" });
    expect(request!.body).toMatchObject({
      endsAt: rest.endsAt,
      caption: "Série 2 sur 4 · Squat",
      subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/abc" },
    });
    expect(request!.body.restId).toEqual(expect.any(String));
  });

  it("transmet un +30 s comme nouvelle heure de fin", async () => {
    const rest = restEnding(90);
    const { rerender } = setup(rest);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    rerender({ rest: { ...rest, endsAt: rest.endsAt + 30_000, seconds: 120 } });

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const [start, update] = calls();
    expect(update).toMatchObject({
      url: `/api/rest-alarms/${start!.body.restId as string}`,
      method: "PATCH",
      body: { type: "reschedule", endsAt: rest.endsAt + 30_000 },
    });
  });

  it("annule l'alerte quand le repos est passé avant la fin", async () => {
    const { rerender } = setup(restEnding(90));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    rerender({ rest: null });

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(calls()[1]).toMatchObject({ method: "PATCH", body: { type: "cancel" } });
  });

  it("n'annule rien quand le repos est allé à son terme", async () => {
    const { rerender } = setup(restEnding(30));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    await act(async () => {
      vi.advanceTimersByTime(31_000);
    });
    rerender({ rest: null });

    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("programme une nouvelle alerte pour le repos suivant", async () => {
    const { rerender } = setup(restEnding(30, 1));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    await act(async () => {
      vi.advanceTimersByTime(31_000);
    });
    rerender({ rest: restEnding(60, 2) });

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const [first, second] = calls();
    expect(second!.method).toBe("POST");
    expect(second!.body.restId).not.toBe(first!.body.restId);
  });

  it("ne contacte pas le serveur quand l'alerte est coupée", async () => {
    setup(restEnding(30), false);

    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("notifications de la page", () => {
  it("pose le repos en cours, à la seconde, quand l'app passe en arrière-plan", async () => {
    setup(restEnding(90));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());

    act(() => setVisibility("hidden"));

    await waitFor(() => expect(showNotification).toHaveBeenCalledTimes(1));
    const [title, options] = showNotification.mock.calls[0] as unknown as [
      string,
      NotificationOptions,
    ];
    expect(title).toMatch(/^Repos jusqu'à \d\d:\d\d:\d\d$/);
    expect(options).toMatchObject({ body: "Série 2 sur 4 · Squat", silent: true });
    // Le service worker en a besoin pour +30 s et Passer.
    expect(options.data).toMatchObject({ restId: calls()[0]!.body.restId });
  });

  it("laisse le serveur sonner la fin, sans doublon de la page", async () => {
    setup(restEnding(30));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    act(() => setVisibility("hidden"));

    await act(async () => {
      vi.advanceTimersByTime(31_000);
    });

    expect(showNotification).not.toHaveBeenCalledWith("À toi ! Repos terminé", expect.anything());
  });

  it("sonne elle-même quand le serveur est injoignable", async () => {
    fetchMock.mockRejectedValue(new Error("hors ligne"));
    setup(restEnding(30));
    act(() => setVisibility("hidden"));

    await act(async () => {
      vi.advanceTimersByTime(31_000);
    });

    await waitFor(() =>
      expect(showNotification).toHaveBeenLastCalledWith(
        "À toi ! Repos terminé",
        expect.objectContaining({ renotify: true }),
      ),
    );
  });

  it("efface la notification au retour dans l'app", async () => {
    setup(restEnding(90));
    act(() => setVisibility("hidden"));
    await waitFor(() => expect(showNotification).toHaveBeenCalled());

    act(() => setVisibility("visible"));

    await waitFor(() => expect(close).toHaveBeenCalled());
  });

  it("relaie les boutons +30 s et Passer de la notification", () => {
    const { onExtend, onSkip } = setup(restEnding(90));

    act(() => onMessage?.({ data: { type: "rest-action", action: "extend" } } as MessageEvent));
    act(() => onMessage?.({ data: { type: "rest-action", action: "skip" } } as MessageEvent));

    expect(onExtend).toHaveBeenCalledWith(30);
    expect(onSkip).toHaveBeenCalled();
  });
});
