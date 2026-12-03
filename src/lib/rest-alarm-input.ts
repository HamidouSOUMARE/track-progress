/**
 * Validation des demandes d'alerte de fin de repos. La route est publique :
 * tout ce qui en sort part vers un service de push, on ne laisse donc passer
 * qu'une forme stricte et des services connus.
 */

/** Marge acceptée autour de l'instant présent : horloges décalées, réseau lent. */
const CLOCK_TOLERANCE_MS = 10_000;
/** Un repos va jusqu'à 10 min ; on laisse de la place aux +30 s répétés. */
const MAX_AHEAD_MS = 20 * 60_000;
const MAX_CAPTION_LENGTH = 120;

/** Services de push des navigateurs. Rien d'autre ne doit recevoir nos requêtes. */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^android\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/,
  /^web\.push\.apple\.com$/,
];

export interface PushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface RestAlarm {
  restId: string;
  subscription: PushSubscriptionInput;
  endsAt: number;
  caption: string;
}

export type RestAlarmUpdate = { type: "reschedule"; endsAt: number } | { type: "cancel" };

export function restAlarmToken(restId: string): string {
  return `rest:${restId}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isRestId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9-]{8,64}$/.test(value);
}

function isBase64Url(value: unknown, max: number): value is string {
  return typeof value === "string" && value.length <= max && /^[A-Za-z0-9_-]+=*$/.test(value);
}

export function parseSubscription(value: unknown): PushSubscriptionInput | null {
  if (!isRecord(value) || !isRecord(value.keys) || typeof value.endpoint !== "string") {
    return null;
  }

  let url: URL;
  try {
    url = new URL(value.endpoint);
  } catch {
    return null;
  }

  if (
    url.protocol !== "https:" ||
    value.endpoint.length > 1024 ||
    !PUSH_HOSTS.some((host) => host.test(url.hostname))
  ) {
    return null;
  }

  const { p256dh, auth } = value.keys;
  if (!isBase64Url(p256dh, 256) || !isBase64Url(auth, 64)) {
    return null;
  }

  return { endpoint: value.endpoint, keys: { p256dh, auth } };
}

export function parseEndsAt(value: unknown, now = Date.now()): number | null {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value > now - CLOCK_TOLERANCE_MS &&
    value < now + MAX_AHEAD_MS
    ? Math.round(value)
    : null;
}

/** Texte affiché tel quel dans la notification : court, sans caractères de contrôle. */
export function sanitizeCaption(value: unknown): string {
  return typeof value === "string"
    ? value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, MAX_CAPTION_LENGTH)
    : "";
}

export function parseRestAlarm(value: unknown, now = Date.now()): RestAlarm | null {
  if (!isRecord(value) || !isRestId(value.restId)) {
    return null;
  }

  const subscription = parseSubscription(value.subscription);
  const endsAt = parseEndsAt(value.endsAt, now);
  if (!subscription || endsAt === null) {
    return null;
  }

  return { restId: value.restId, subscription, endsAt, caption: sanitizeCaption(value.caption) };
}

export function parseRestAlarmUpdate(value: unknown, now = Date.now()): RestAlarmUpdate | null {
  if (!isRecord(value)) {
    return null;
  }

  if (value.type === "cancel") {
    return { type: "cancel" };
  }

  if (value.type === "reschedule") {
    const endsAt = parseEndsAt(value.endsAt, now);
    return endsAt === null ? null : { type: "reschedule", endsAt };
  }

  return null;
}
