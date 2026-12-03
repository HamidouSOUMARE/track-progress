/**
 * Côté téléphone : abonnement push et programmation de l'alerte de fin de
 * repos sur le serveur, seul capable de réveiller un Android verrouillé.
 */

const ENDPOINT = "/api/rest-alarms";

/** La clé publique VAPID arrive en base64url ; `subscribe()` la veut en octets. */
export function decodeVapidKey(key: string): Uint8Array<ArrayBuffer> {
  const padded = `${key}${"=".repeat((4 - (key.length % 4)) % 4)}`
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) {
    bytes[index] = raw.charCodeAt(index);
  }
  return bytes;
}

/** L'abonnement existant, ou un nouveau : l'autorisation suffit, pas besoin d'un geste. */
export async function pushSubscription(): Promise<PushSubscriptionJSON | null> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!publicKey || !("serviceWorker" in navigator)) {
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration?.pushManager) {
      return null;
    }

    const subscription =
      (await registration.pushManager.getSubscription()) ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeVapidKey(publicKey),
      }));
    return subscription.toJSON();
  } catch {
    return null;
  }
}

export function createRestId(): string {
  return crypto.randomUUID();
}

/** Renvoie `false` quand l'alerte ne peut pas être confiée au serveur (hors ligne…). */
export async function scheduleRestAlarm(
  restId: string,
  endsAt: number,
  caption: string,
): Promise<boolean> {
  const subscription = await pushSubscription();
  if (!subscription) {
    return false;
  }

  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restId, subscription, endsAt, caption }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/** Absolu plutôt que relatif : rejouer la demande ne décale pas deux fois. */
export async function rescheduleRestAlarm(restId: string, endsAt: number): Promise<void> {
  await updateRestAlarm(restId, { type: "reschedule", endsAt });
}

export async function cancelRestAlarm(restId: string): Promise<void> {
  await updateRestAlarm(restId, { type: "cancel" });
}

async function updateRestAlarm(restId: string, update: object): Promise<void> {
  try {
    await fetch(`${ENDPOINT}/${encodeURIComponent(restId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(update),
      // Part même si la page se ferme dans la foulée.
      keepalive: true,
    });
  } catch {
    // Hors ligne : l'alerte sonnera peut-être pour rien, l'écran reste la référence.
  }
}
