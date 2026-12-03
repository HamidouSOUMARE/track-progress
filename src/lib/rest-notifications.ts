/**
 * Notifications du repos. Sur Android, Chrome refuse `new Notification()` : tout
 * passe par le service worker, qui sait aussi relayer les boutons +30 s et
 * Passer vers la page.
 */

/** Une seule notification de repos à la fois : la suivante remplace la précédente. */
export const REST_TAG = "rest";

/** Message posté par le service worker quand on touche un bouton de la notification. */
export const REST_ACTION_MESSAGE = "rest-action";

export type RestAction = "extend" | "skip";

/** Choix de l'utilisateur ; `null` tant qu'on ne lui a rien proposé. */
export type RestNotificationSetting = "on" | "off" | null;

export interface RestNotificationSpec {
  title: string;
  options: NotificationOptions & {
    actions?: { action: RestAction; title: string }[];
    renotify?: boolean;
    vibrate?: number[];
  };
}

const ICON = "/icon-192.png";
const BADGE = "/badge-96.png";

/** L'heure de fin plutôt qu'un décompte : elle reste juste sans être mise à jour. */
export function formatClock(timestamp: number): string {
  return new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }).format(
    timestamp,
  );
}

export function ongoingRestNotification(endsAt: number, caption: string): RestNotificationSpec {
  return {
    title: `Repos jusqu'à ${formatClock(endsAt)}`,
    options: {
      body: caption,
      tag: REST_TAG,
      icon: ICON,
      badge: BADGE,
      // Posée en silence : on la consulte, elle ne doit pas sonner.
      silent: true,
      renotify: false,
      requireInteraction: true,
      actions: [
        { action: "extend", title: "+30 s" },
        { action: "skip", title: "Passer" },
      ],
      data: { kind: "ongoing" },
    },
  };
}

export function finishedRestNotification(caption: string): RestNotificationSpec {
  return {
    title: "À toi ! Repos terminé",
    options: {
      body: caption,
      tag: REST_TAG,
      icon: ICON,
      badge: BADGE,
      // Même étiquette que le repos en cours : sans `renotify`, le remplacement
      // passerait inaperçu.
      renotify: true,
      silent: false,
      vibrate: [300, 120, 300],
      data: { kind: "finished" },
    },
  };
}

export function notificationsSupported(): boolean {
  return (
    typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator
  );
}

export function notificationsGranted(): boolean {
  return notificationsSupported() && Notification.permission === "granted";
}

/**
 * Le service worker n'existe qu'en production. Sans lui (développement, ordinateur),
 * on retombe sur l'API de page, que les navigateurs de bureau acceptent.
 */
export async function showRestNotification(spec: RestNotificationSpec): Promise<void> {
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (registration) {
      await registration.showNotification(spec.title, spec.options);
      return;
    }

    new Notification(spec.title, spec.options);
  } catch {
    // Refus ou API absente : le minuteur à l'écran reste la référence.
  }
}

/**
 * Ferme la notification du repos. `onlyOngoing` épargne l'alerte de fin : un
 * repos qui vient de se terminer doit rester signalé.
 */
export async function closeRestNotification(onlyOngoing = false): Promise<void> {
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const shown = (await registration?.getNotifications({ tag: REST_TAG })) ?? [];
    for (const notification of shown) {
      const kind = (notification.data as { kind?: unknown } | null)?.kind;
      if (!onlyOngoing || kind === "ongoing") {
        notification.close();
      }
    }
  } catch {
    // Rien à fermer.
  }
}

/**
 * Confie la fin du repos au service worker, qui continue de compter quand
 * Chrome met la page en pause. Renvoie `false` sans worker actif.
 */
export async function scheduleRestInWorker(endsAt: number, caption: string): Promise<boolean> {
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const worker = registration?.active;
    if (!worker) {
      return false;
    }

    worker.postMessage({
      type: "rest-schedule",
      endsAt,
      ongoing: ongoingRestNotification(endsAt, caption),
      finished: finishedRestNotification(caption),
    });
    return true;
  } catch {
    return false;
  }
}

export async function cancelRestInWorker(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    registration?.active?.postMessage({ type: "rest-cancel" });
  } catch {
    // Pas de worker : rien n'était confié.
  }
}

export function isRestActionMessage(
  data: unknown,
): data is { type: typeof REST_ACTION_MESSAGE; action: RestAction } {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { type?: unknown }).type === REST_ACTION_MESSAGE &&
    ["extend", "skip"].includes((data as { action?: unknown }).action as string)
  );
}
