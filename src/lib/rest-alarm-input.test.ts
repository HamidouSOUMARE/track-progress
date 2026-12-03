import { describe, expect, it } from "vitest";
import {
  parseRestAlarm,
  parseRestAlarmUpdate,
  parseSubscription,
  sanitizeCaption,
} from "@/lib/rest-alarm-input";

const now = new Date("2026-12-03T14:30:00").getTime();
const subscription = {
  endpoint: "https://fcm.googleapis.com/fcm/send/abc123",
  keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" },
};

describe("parseRestAlarm", () => {
  it("accepte une demande bien formée", () => {
    const alarm = parseRestAlarm(
      { restId: "4f1c2d3e-aaaa-bbbb", subscription, endsAt: now + 90_000, caption: "Squat" },
      now,
    );

    expect(alarm).toEqual({
      restId: "4f1c2d3e-aaaa-bbbb",
      subscription,
      endsAt: now + 90_000,
      caption: "Squat",
    });
  });

  it("refuse une fin de repos trop lointaine ou déjà passée", () => {
    const base = { restId: "4f1c2d3e-aaaa-bbbb", subscription, caption: "" };

    expect(parseRestAlarm({ ...base, endsAt: now + 60 * 60_000 }, now)).toBeNull();
    expect(parseRestAlarm({ ...base, endsAt: now - 60_000 }, now)).toBeNull();
    expect(parseRestAlarm({ ...base, endsAt: "bientôt" }, now)).toBeNull();
  });

  it("refuse un identifiant de repos farfelu", () => {
    expect(
      parseRestAlarm({ restId: "../../x", subscription, endsAt: now + 1_000 }, now),
    ).toBeNull();
  });
});

describe("parseSubscription", () => {
  it("n'écrit qu'aux services de push connus", () => {
    expect(parseSubscription({ ...subscription, endpoint: "https://evil.test/push" })).toBeNull();
    expect(
      parseSubscription({ ...subscription, endpoint: "http://fcm.googleapis.com/fcm/send/abc" }),
    ).toBeNull();
    expect(parseSubscription(subscription)).toEqual(subscription);
  });

  it("refuse des clés mal formées", () => {
    expect(parseSubscription({ ...subscription, keys: { p256dh: "a b", auth: "x" } })).toBeNull();
    expect(parseSubscription({ endpoint: subscription.endpoint })).toBeNull();
  });
});

describe("sanitizeCaption", () => {
  it("coupe les textes trop longs et retire les caractères de contrôle", () => {
    expect(sanitizeCaption("Série 2\n· Squat")).toBe("Série 2 · Squat");
    expect(sanitizeCaption("x".repeat(500))).toHaveLength(120);
    expect(sanitizeCaption(42)).toBe("");
  });
});

describe("parseRestAlarmUpdate", () => {
  it("reconnaît un décalage et une annulation", () => {
    expect(parseRestAlarmUpdate({ type: "cancel" }, now)).toEqual({ type: "cancel" });
    expect(parseRestAlarmUpdate({ type: "reschedule", endsAt: now + 30_000 }, now)).toEqual({
      type: "reschedule",
      endsAt: now + 30_000,
    });
  });

  it("refuse le reste", () => {
    expect(parseRestAlarmUpdate({ type: "reschedule" }, now)).toBeNull();
    expect(parseRestAlarmUpdate({ type: "supprimer" }, now)).toBeNull();
    expect(parseRestAlarmUpdate(null, now)).toBeNull();
  });
});
