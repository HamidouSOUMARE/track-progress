import { describe, expect, it } from "vitest";
import { buildRestPreparation } from "@/lib/rest-preparation";
import type { Exercise, Tracking } from "@/lib/types";

const exercise: Exercise = {
  id: "developpe-couche",
  name: "Développé couché",
  group: "pectoraux",
  unit: "kg",
  kind: "charge",
  goal: "up",
  custom: false,
  targetSets: 4,
  targetRepsMin: 8,
  targetRepsMax: 10,
  note: "  Omoplates serrées, pousse le banc  ",
};

const NOW = new Date("2026-12-12T18:00:00");

function trackingWith(date: string, series: { value: number; reps: number }[]): Tracking {
  return {
    exerciseId: exercise.id,
    reference: 50,
    referenceDate: "2026-11-01T10:00:00.000Z",
    entries: [{ id: "e1", value: 60, reps: null, sets: null, date, series }],
  };
}

describe("buildRestPreparation", () => {
  it("rappelle la même série à la dernière séance, la cible et la consigne", () => {
    const tracking = trackingWith("2026-12-08T18:00:00", [
      { value: 60, reps: 10 },
      { value: 60, reps: 8 },
    ]);

    expect(buildRestPreparation(exercise, 2, tracking, NOW)).toEqual({
      exerciseName: "Développé couché",
      setNumber: 2,
      targetSets: 4,
      targetReps: "8-10",
      previous: "60 kg × 8",
      cue: "Omoplates serrées, pousse le banc",
    });
  });

  it("reprend la dernière série faite quand celle de même rang n'existe pas", () => {
    const tracking = trackingWith("2026-12-08T18:00:00", [{ value: 62.5, reps: 6 }]);

    expect(buildRestPreparation(exercise, 3, tracking, NOW).previous).toBe("62,5 kg × 6");
  });

  it("ignore la séance du jour : on veut la fois d'avant", () => {
    const tracking = trackingWith("2026-12-12T17:30:00", [{ value: 70, reps: 5 }]);

    expect(buildRestPreparation(exercise, 2, tracking, NOW).previous).toBeNull();
  });

  it("s'accommode d'un exercice sans cible ni note", () => {
    const bare: Exercise = { ...exercise, targetRepsMin: undefined, targetRepsMax: 12, note: "  " };

    expect(buildRestPreparation(bare, 1, undefined, NOW)).toMatchObject({
      targetReps: "12",
      previous: null,
      cue: null,
    });
  });
});
