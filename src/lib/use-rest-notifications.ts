"use client";

import { useEffect, useRef } from "react";
import type { TimerPeriod } from "@/components/RestTimer";
import {
  cancelRestInWorker,
  closeRestNotification,
  finishedRestNotification,
  isRestActionMessage,
  notificationsSupported,
  ongoingRestNotification,
  scheduleRestInWorker,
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
 *
 * La fin du repos est attendue par le service worker : Chrome Android met en
 * pause les minuteurs d'une page en arrière-plan, un minuteur ici sonnerait au
 * retour dans l'app, trop tard.
 */
export function useRestNotifications({
  rest,
  enabled,
  onExtend,
  onSkip,
}: RestNotificationsOptions): void {
  const shownRef = useRef(false);
  const handlersRef = useRef({ onExtend, onSkip });
  const countdown = rest?.kind === "rest" ? rest : null;

  useEffect(() => {
    handlersRef.current = { onExtend, onSkip };
  });

  // Repos en cours : posé au passage en arrière-plan, remis à jour s'il change.
  useEffect(() => {
    if (!enabled) {
      if (shownRef.current) {
        shownRef.current = false;
        void closeRestNotification();
      }
      return;
    }

    const sync = () => {
      if (document.visibilityState === "visible") {
        if (shownRef.current) {
          shownRef.current = false;
          void closeRestNotification();
        }
        return;
      }

      if (countdown && countdown.endsAt > Date.now()) {
        shownRef.current = true;
        void showRestNotification(ongoingRestNotification(countdown.endsAt, countdown.caption));
      } else if (!countdown && shownRef.current) {
        // Repos passé ou terminé : on retire le décompte, pas l'alerte de fin.
        void closeRestNotification(true);
      }
    };

    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [enabled, countdown]);

  // Fin du repos : confiée au service worker, ou à la page faute de mieux.
  useEffect(() => {
    if (!enabled || !countdown || countdown.endsAt <= Date.now()) {
      return;
    }

    let current = true;
    let fallback: number | undefined;

    void scheduleRestInWorker(countdown.endsAt, countdown.caption).then((delegated) => {
      if (delegated || !current) {
        return;
      }

      fallback = window.setTimeout(() => {
        if (document.visibilityState === "hidden") {
          shownRef.current = true;
          void showRestNotification(finishedRestNotification(countdown.caption));
        }
      }, countdown.endsAt - Date.now());
    });

    return () => {
      current = false;
      window.clearTimeout(fallback);
      void cancelRestInWorker();
    };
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
