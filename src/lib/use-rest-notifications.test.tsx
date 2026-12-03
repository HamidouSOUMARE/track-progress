import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { TimerPeriod } from "@/components/RestTimer";
import { useRestNotifications } from "@/lib/use-rest-notifications";

let visibility: DocumentVisibilityState = "visible";
const showNotification = vi.fn(async () => undefined);
const close = vi.fn();
const getNotifications = vi.fn(async () => [{ close }]);
let onMessage: ((event: MessageEvent) => void) | null = null;

function setVisibility(state: DocumentVisibilityState) {
  visibility = state;
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  visibility = "visible";
  showNotification.mockClear();
  close.mockClear();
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
      getRegistration: async () => ({ showNotification, getNotifications }),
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
});

function restEnding(inSeconds: number): TimerPeriod {
  return {
    key: 1,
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

describe("useRestNotifications", () => {
  it("n'affiche rien tant que l'app est sous les yeux", async () => {
    setup(restEnding(90));

    await act(async () => {
      vi.advanceTimersByTime(91_000);
    });

    expect(showNotification).not.toHaveBeenCalled();
  });

  it("pose le repos en cours quand l'app passe en arrière-plan", async () => {
    setup(restEnding(90));

    act(() => setVisibility("hidden"));

    await waitFor(() => expect(showNotification).toHaveBeenCalledTimes(1));
    expect(showNotification.mock.calls[0]).toEqual([
      expect.stringMatching(/^Repos jusqu'à \d\d:\d\d$/),
      expect.objectContaining({ body: "Série 2 sur 4 · Squat", silent: true }),
    ]);
  });

  it("prévient à la fin du repos, téléphone verrouillé", async () => {
    setup(restEnding(60));
    act(() => setVisibility("hidden"));

    await act(async () => {
      vi.advanceTimersByTime(60_000);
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

  it("garde l'alerte de fin quand l'écran du repos se retire seul", async () => {
    const { rerender } = setup(restEnding(30));
    act(() => setVisibility("hidden"));
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });

    rerender({ rest: null });

    expect(close).not.toHaveBeenCalled();
  });

  it("relaie les boutons +30 s et Passer de la notification", () => {
    const { onExtend, onSkip } = setup(restEnding(90));

    act(() => onMessage?.({ data: { type: "rest-action", action: "extend" } } as MessageEvent));
    act(() => onMessage?.({ data: { type: "rest-action", action: "skip" } } as MessageEvent));

    expect(onExtend).toHaveBeenCalledWith(30);
    expect(onSkip).toHaveBeenCalled();
  });

  it("confie la fin du repos au service worker quand il est actif", async () => {
    const postMessage = vi.fn();
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        getRegistration: async () => ({
          showNotification,
          getNotifications,
          active: { postMessage },
        }),
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      },
    });
    const rest = restEnding(60);
    const { rerender } = setup(rest);

    await waitFor(() =>
      expect(postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "rest-schedule",
          endsAt: rest.kind === "rest" ? rest.endsAt : 0,
          finished: expect.objectContaining({ title: "À toi ! Repos terminé" }),
        }),
      ),
    );

    // Le worker sonne : la page, elle, ne double pas l'alerte.
    act(() => setVisibility("hidden"));
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(showNotification).not.toHaveBeenCalledWith("À toi ! Repos terminé", expect.anything());

    rerender({ rest: null });
    await waitFor(() => expect(postMessage).toHaveBeenLastCalledWith({ type: "rest-cancel" }));
  });

  it("reste muet quand l'alerte est coupée", async () => {
    setup(restEnding(30), false);
    act(() => setVisibility("hidden"));
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });

    expect(showNotification).not.toHaveBeenCalled();
  });
});
