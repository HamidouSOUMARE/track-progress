// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sendNotification = vi.fn();
vi.mock("web-push", () => ({ sendNotification }));

const { sendRestFinished } = await import("@/workflows/rest-alarm");

const alarm = {
  restId: "4f1c2d3e-aaaa-bbbb",
  subscription: {
    endpoint: "https://fcm.googleapis.com/fcm/send/abc",
    keys: { p256dh: "cle", auth: "secret" },
  },
  endsAt: 0,
  caption: "Série 2 sur 4 · Squat",
};

beforeEach(() => {
  vi.useFakeTimers();
  sendNotification.mockReset();
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "publique");
  vi.stubEnv("VAPID_PRIVATE_KEY", "privee");
  vi.stubEnv("VAPID_SUBJECT", "https://exemple.test");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("sendRestFinished", () => {
  it("attend la fin exacte du repos avant d'envoyer, en priorité haute", async () => {
    const endsAt = Date.now() + 2_000;
    const sending = sendRestFinished({ ...alarm, endsAt }, endsAt);

    await vi.advanceTimersByTimeAsync(1_500);
    expect(sendNotification).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(500);
    await sending;

    expect(sendNotification).toHaveBeenCalledTimes(1);
    const [subscription, payload, options] = sendNotification.mock.calls[0]!;
    expect(subscription).toEqual(alarm.subscription);
    expect(JSON.parse(payload as string)).toMatchObject({
      type: "rest-finished",
      restId: alarm.restId,
      title: "À toi ! Repos terminé",
      options: { body: alarm.caption },
    });
    expect(options).toMatchObject({ urgency: "high" });
  });

  it("ne réessaie pas un abonnement révoqué", async () => {
    sendNotification.mockRejectedValue(Object.assign(new Error("Gone"), { statusCode: 410 }));

    await expect(sendRestFinished(alarm, Date.now())).rejects.toThrow(/expiré/);
  });

  it("refuse d'envoyer sans clés VAPID", async () => {
    vi.stubEnv("VAPID_PRIVATE_KEY", "");

    await expect(sendRestFinished(alarm, Date.now())).rejects.toThrow(/VAPID/);
    expect(sendNotification).not.toHaveBeenCalled();
  });
});
