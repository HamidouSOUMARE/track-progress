import { describe, expect, it } from "vitest";
import {
  REST_TAG,
  finishedRestNotification,
  formatClock,
  isRestActionMessage,
  ongoingRestNotification,
} from "@/lib/rest-notifications";

describe("notifications du repos", () => {
  const endsAt = new Date("2026-12-03T14:32:10").getTime();

  it("annonce l'heure de fin plutôt qu'un décompte figé", () => {
    expect(formatClock(endsAt)).toBe("14:32:10");

    const spec = ongoingRestNotification(endsAt, "Série 3 sur 4 · Squat", "repos-1");
    expect(spec.title).toBe("Repos jusqu'à 14:32:10");
    // Le service worker décale ou annule l'alerte à partir de ces données.
    expect(spec.options.data).toMatchObject({ kind: "ongoing", restId: "repos-1", endsAt });
    expect(spec.options.body).toBe("Série 3 sur 4 · Squat");
  });

  it("reste silencieuse pendant le repos et propose +30 s et Passer", () => {
    const spec = ongoingRestNotification(endsAt, "Squat");

    expect(spec.options.silent).toBe(true);
    expect(spec.options.actions?.map((action) => action.action)).toEqual(["extend", "skip"]);
  });

  it("remplace la notification du repos et sonne à la fin", () => {
    const ongoing = ongoingRestNotification(endsAt, "Squat");
    const finished = finishedRestNotification("Squat");

    expect(finished.options.tag).toBe(REST_TAG);
    expect(ongoing.options.tag).toBe(REST_TAG);
    expect(finished.options.renotify).toBe(true);
    expect(finished.options.silent).toBe(false);
    expect(finished.options.vibrate?.length).toBeGreaterThan(0);
  });

  it("ne reconnaît que les gestes attendus venant du service worker", () => {
    expect(isRestActionMessage({ type: "rest-action", action: "extend" })).toBe(true);
    expect(isRestActionMessage({ type: "rest-action", action: "skip" })).toBe(true);
    expect(isRestActionMessage({ type: "rest-action", action: "supprimer" })).toBe(false);
    expect(isRestActionMessage({ type: "autre", action: "skip" })).toBe(false);
    expect(isRestActionMessage(null)).toBe(false);
  });
});
