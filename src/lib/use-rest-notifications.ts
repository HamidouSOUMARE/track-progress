"use client";

import { useEffect, useRef } from "react";
import type { TimerPeriod } from "@/components/RestTimer";
import {
  closeRestNotification,
  finishedRestNotification,
  isRestActionMessage,
  notificationsSupported,
  ongoingRestNotification,
  showRestNotification,
} from "@/lib/rest-notifications";

interface RestNotificationsOptions {
  rest: TimerPeriod | null;
  enabled: boolean;
  onExtend: (seconds: number) => void;
  onSkip: () => void;
}

const EXTEND_SECONDS = 30;

/**
 * Relaie le repos dans les notifications quand l'app passe en arrière-plan :
 * l'heure de fin pendant le repos, puis une alerte quand il se termine. App
 * visible, l'écran du minuteur suffit et les notifications s'effacent.
 */
export function useRestNotifications({
  rest,
  enabled,
  onExtend,
  onSkip,
}: RestNotificationsOptions): void {
  const shownRef = useRef<"ongoing" | "finished" | null>(null);
  const handlersRef = useRef({ onExtend, onSkip });
  const countdown = rest?.kind === "rest" ? rest : null;

  useEffect(() => {
    handlersRef.current = { onExtend, onSkip };
  });

  // Repos en cours : posé au passage en arrière-plan, remis à jour s'il change.
  useEffect(() => {
    if (!enabled) {
      if (shownRef.current) {
        shownRef.current = null;
        void closeRestNotification();
      }
      return;
    }

    const sync = () => {
      if (document.visibilityState === "visible") {
        if (shownRef.current) {
          shownRef.current = null;
          void closeRestNotification();
        }
        return;
      }

      if (countdown && countdown.endsAt > Date.now()) {
        shownRef.current = "ongoing";
        void showRestNotification(ongoingRestNotification(countdown.endsAt, countdown.caption));
      } else if (!countdown && shownRef.current === "ongoing") {
        // Repos passé depuis la notification : il n'y a plus rien à suivre.
        shownRef.current = null;
        void closeRestNotification();
      }
    };

    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [enabled, countdown]);

  // Fin du repos : l'alerte qui sonne, seulement si l'app n'est pas sous les yeux.
  useEffect(() => {
    if (!enabled || !countdown) {
      return;
    }

    const delay = countdown.endsAt - Date.now();
    if (delay <= 0) {
      return;
    }

    const id = window.setTimeout(() => {
      if (document.visibilityState === "hidden") {
        shownRef.current = "finished";
        void showRestNotification(finishedRestNotification(countdown.caption));
      }
    }, delay);

    return () => window.clearTimeout(id);
  }, [enabled, countdown]);

  // Boutons de la notification, relayés par le service worker.
  useEffect(() => {
    if (!notificationsSupported()) {
      return;
    }

    const onMessage = (event: MessageEvent) => {
      if (!isRestActionMessage(event.data)) {
        return;
      }

      if (event.data.action === "extend") {
        handlersRef.current.onExtend(EXTEND_SECONDS);
      } else {
        handlersRef.current.onSkip();
      }
    };

    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, []);
}
