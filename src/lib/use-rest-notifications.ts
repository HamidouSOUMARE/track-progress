"use client";

import { useEffect, useRef } from "react";
import type { TimerPeriod } from "@/components/RestTimer";
import {
  cancelRestAlarm,
  createRestId,
  rescheduleRestAlarm,
  scheduleRestAlarm,
} from "@/lib/rest-alarm-client";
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

/** Alerte confiée au serveur pour le repos en cours. */
interface Alarm {
  /** Clé du repos à l'écran, pour reconnaître un nouveau repos d'un repos décalé. */
  key: number;
  restId: string;
  endsAt: number;
  /** Résolu à `true` une fois le serveur chargé de l'alerte. */
  scheduled: Promise<boolean>;
}

const EXTEND_SECONDS = 30;

/**
 * Relaie le repos dans les notifications quand l'app passe en arrière-plan :
 * l'heure de fin pendant le repos, puis une alerte quand il se termine.
 *
 * Chrome Android fige la page et son service worker écran verrouillé : seul
 * un push venu du serveur réveille le téléphone à temps. Le serveur reçoit
 * donc chaque repos, ses décalages et son annulation. Sans lui (hors ligne,
 * développement), la page fait de son mieux avec un minuteur.
 */
export function useRestNotifications({
  rest,
  enabled,
  onExtend,
  onSkip,
}: RestNotificationsOptions): void {
  const shownRef = useRef(false);
  const alarmRef = useRef<Alarm | null>(null);
  const handlersRef = useRef({ onExtend, onSkip });
  const countdown = rest?.kind === "rest" ? rest : null;

  useEffect(() => {
    handlersRef.current = { onExtend, onSkip };
  });

  // Alerte serveur : programmée au début du repos, décalée ou annulée ensuite.
  useEffect(() => {
    const previous = alarmRef.current;

    if (enabled && countdown && previous?.key === countdown.key) {
      if (previous.endsAt !== countdown.endsAt) {
        previous.endsAt = countdown.endsAt;
        // On attend que le serveur connaisse le repos avant de le décaler.
        void previous.scheduled.then((scheduled) => {
          if (scheduled) {
            void rescheduleRestAlarm(previous.restId, countdown.endsAt);
          }
        });
      }
      return;
    }

    // Repos passé avant la fin, ou alerte coupée : le push n'a plus lieu d'être.
    if (previous && previous.endsAt > Date.now()) {
      void previous.scheduled.then((scheduled) => {
        if (scheduled) {
          void cancelRestAlarm(previous.restId);
        }
      });
    }
    alarmRef.current = null;

    if (!enabled || !countdown || countdown.endsAt <= Date.now()) {
      return;
    }

    const restId = createRestId();
    alarmRef.current = {
      key: countdown.key,
      restId,
      endsAt: countdown.endsAt,
      scheduled: scheduleRestAlarm(restId, countdown.endsAt, countdown.caption),
    };
  }, [enabled, countdown]);

  // Sans serveur, la page sonne elle-même : fiable seulement app ouverte.
  useEffect(() => {
    const alarm = alarmRef.current;
    if (!enabled || !countdown || alarm?.key !== countdown.key) {
      return;
    }

    let live = true;
    let fallback: number | undefined;

    void alarm.scheduled.then((scheduled) => {
      if (scheduled || !live) {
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
      live = false;
      window.clearTimeout(fallback);
    };
  }, [enabled, countdown]);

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
        const restId =
          alarmRef.current?.key === countdown.key ? alarmRef.current.restId : undefined;
        shownRef.current = true;
        void showRestNotification(
          ongoingRestNotification(countdown.endsAt, countdown.caption, restId),
        );
      } else if (!countdown && shownRef.current) {
        // Repos passé ou terminé : on retire le décompte, pas l'alerte de fin.
        void closeRestNotification(true);
      }
    };

    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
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
