import { FatalError, createHook, sleep } from "workflow";
import { sendNotification } from "web-push";
import { finishedRestNotification } from "@/lib/rest-notifications";
import {
  restAlarmToken,
  type RestAlarm,
  type RestAlarmUpdate,
} from "@/lib/rest-alarm-input";

/**
 * Le réveil serveur s'arrête un peu avant la fin : la reprise du workflow et
 * l'envoi prennent un temps variable, le dernier bout se compte à la
 * milliseconde dans l'étape d'envoi.
 */
const WAKE_AHEAD_MS = 2_500;
/** Temps moyen pour qu'un push en priorité haute atteigne le téléphone. */
const DELIVERY_LEAD_MS = 250;
/** Garde-fou : un repos n'a pas de raison d'être décalé des dizaines de fois. */
const MAX_UPDATES = 60;

/**
 * Attend la fin d'un repos et réveille le téléphone par un push. Les +30 s et
 * Passer arrivent par le hook du repos, ouvert dès le démarrage du run.
 */
export async function restAlarm(alarm: RestAlarm) {
  "use workflow";

  const updates = createHook<RestAlarmUpdate>({ token: restAlarmToken(alarm.restId) });
  let endsAt = alarm.endsAt;

  for (let received = 0; received <= MAX_UPDATES; received += 1) {
    const outcome = await Promise.race([
      updates.then((update) => update),
      sleep(new Date(Math.max(0, endsAt - WAKE_AHEAD_MS))).then(() => "due" as const),
    ]);

    if (outcome === "due") {
      await sendRestFinished(alarm, endsAt);
      return { status: "sent" as const };
    }

    if (outcome.type === "cancel") {
      return { status: "cancelled" as const };
    }

    endsAt = outcome.endsAt;
  }

  return { status: "abandoned" as const };
}

export async function sendRestFinished(alarm: RestAlarm, endsAt: number) {
  "use step";

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) {
    throw new FatalError("Clés VAPID manquantes");
  }

  // Le dernier bout d'attente, à la milliseconde : c'est lui qui rend l'alerte précise.
  const wait = endsAt - DELIVERY_LEAD_MS - Date.now();
  if (wait > 0) {
    await new Promise((resolve) => setTimeout(resolve, wait));
  }

  const notification = finishedRestNotification(alarm.caption);

  try {
    await sendNotification(
      alarm.subscription,
      JSON.stringify({ type: "rest-finished", restId: alarm.restId, ...notification }),
      {
        vapidDetails: { subject, publicKey, privateKey },
        // Priorité haute : réveille un Android en veille profonde.
        urgency: "high",
        // Arrivée trop tard, l'alerte n'a plus de sens.
        TTL: 60,
      },
    );
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    // Abonnement expiré ou révoqué : inutile de réessayer.
    if (status === 404 || status === 410) {
      throw new FatalError(`Abonnement push expiré (${status})`);
    }
    throw error;
  }
}
