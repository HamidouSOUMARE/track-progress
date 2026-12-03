import { describe, expect, it } from "vitest";
import { emptyWeek } from "@/data/weekdays";
import {
  dateOfWeekday,
  effectiveDays,
  missedWorkouts,
  moveWorkout,
  shiftedDays,
  weekStamp,
  type WeekPlan,
} from "@/lib/week-shift";
import type { Exercise, Program, Tracking } from "@/lib/types";

// Jeudi 3 décembre 2026.
const now = new Date("2026-12-03T10:00:00");

function week(entries: Partial<Record<keyof ReturnType<typeof emptyWeek>, string[]>>) {
  return { ...emptyWeek(), ...entries };
}

const program: Program = {
  id: "p",
  name: "Split 5 jours",
  workouts: [
    { id: "push", name: "Push", exercises: ["dc"] },
    { id: "pull", name: "Pull", exercises: ["traction"] },
    { id: "legs", name: "Jambes", exercises: ["squat"] },
    { id: "haut", name: "Haut", exercises: ["dc"] },
    { id: "bas", name: "Bas", exercises: ["squat"] },
  ],
  days: week({
    lundi: ["push"],
    mardi: ["pull"],
    mercredi: ["legs"],
    jeudi: ["haut"],
    vendredi: ["bas"],
  }),
};

describe("dateOfWeekday", () => {
  it("place les jours dans la semaine qui commence le lundi", () => {
    expect(dateOfWeekday("lundi", now).getDate()).toBe(30);
    expect(dateOfWeekday("dimanche", now).getDate()).toBe(6);
    expect(weekStamp(now)).toBe("2026-11-30");
  });

  it("rattache le dimanche à la semaine qui se termine", () => {
    expect(weekStamp(new Date("2026-12-06T22:00:00"))).toBe("2026-11-30");
  });
});

describe("moveWorkout", () => {
  it("pose la séance sur un jour libre sans rien bousculer", () => {
    const result = moveWorkout(program.days, "mercredi", "samedi", "legs");

    expect(result.days.mercredi).toEqual([]);
    expect(result.days.samedi).toEqual(["legs"]);
    expect(result.pushed).toEqual([]);
    expect(result.dropped).toEqual([]);
  });

  it("décale la suite jusqu'au premier jour libre", () => {
    const result = moveWorkout(program.days, "mercredi", "jeudi", "legs");

    expect(result.days.mercredi).toEqual([]);
    expect(result.days.jeudi).toEqual(["legs"]);
    expect(result.days.vendredi).toEqual(["haut"]);
    expect(result.days.samedi).toEqual(["bas"]);
    expect(result.pushed).toEqual([
      { workoutId: "haut", to: "vendredi" },
      { workoutId: "bas", to: "samedi" },
    ]);
  });

  it("signale les séances poussées au-delà du dimanche", () => {
    const full = week({ ...program.days, samedi: ["x"], dimanche: ["y"] });
    const result = moveWorkout(full, "mercredi", "jeudi", "legs");

    expect(result.days.dimanche).toEqual(["x"]);
    expect(result.dropped).toEqual(["y"]);
  });

  it("réutilise le jour libéré quand on avance une séance", () => {
    const result = moveWorkout(program.days, "vendredi", "jeudi", "bas");

    expect(result.days.jeudi).toEqual(["bas"]);
    expect(result.days.vendredi).toEqual(["haut"]);
    expect(result.dropped).toEqual([]);
  });

  it("ne touche qu'à la séance choisie quand le jour en a plusieurs", () => {
    const doubled = week({ lundi: ["push", "pull"] });
    const result = moveWorkout(doubled, "lundi", "mardi", "pull");

    expect(result.days.lundi).toEqual(["push"]);
    expect(result.days.mardi).toEqual(["pull"]);
  });

  it("ne modifie pas la semaine d'origine", () => {
    moveWorkout(program.days, "mercredi", "jeudi", "legs");
    expect(program.days.mercredi).toEqual(["legs"]);
  });
});

describe("effectiveDays", () => {
  const shifted = moveWorkout(program.days, "mercredi", "jeudi", "legs").days;
  const plan: WeekPlan = { week: "2026-11-30", programId: "p", days: shifted };

  it("applique les décalages de la semaine en cours", () => {
    expect(effectiveDays(program, plan, now).jeudi).toEqual(["legs"]);
    expect([...shiftedDays(program, shifted)]).toEqual(["mercredi", "jeudi", "vendredi", "samedi"]);
  });

  it("revient au programme la semaine suivante", () => {
    expect(effectiveDays(program, plan, new Date("2026-12-07T08:00:00"))).toBe(program.days);
  });

  it("ignore un plan posé sur un autre programme", () => {
    expect(effectiveDays(program, { ...plan, programId: "autre" }, now)).toBe(program.days);
  });

  it("oublie les séances supprimées du programme entre-temps", () => {
    const trimmed = { ...program, workouts: program.workouts.filter((w) => w.id !== "legs") };
    expect(effectiveDays(trimmed, plan, now).jeudi).toEqual([]);
  });
});

describe("missedWorkouts", () => {
  const exercises = new Map<string, Exercise>(
    ["dc", "traction", "squat"].map((id) => [
      id,
      { id, name: id, group: "autres", unit: "kg", kind: "charge", goal: "up", custom: false },
    ]),
  );
  const doneOn = (iso: string): Tracking => ({
    exerciseId: "",
    reference: 0,
    referenceDate: iso,
    entries: [{ id: iso, value: 50, date: iso }],
  });

  it("repère les séances passées restées sans série", () => {
    const trackings = {
      dc: doneOn("2026-11-30T18:00:00"),
      traction: doneOn("2026-12-01T18:00:00"),
    };

    expect(missedWorkouts(program, program.days, exercises, trackings, now)).toEqual([
      { day: "mercredi", workoutId: "legs" },
    ]);
  });

  it("ne compte ni le jour même ni les jours à venir", () => {
    const trackings = {
      dc: doneOn("2026-11-30T18:00:00"),
      traction: doneOn("2026-12-01T18:00:00"),
      squat: doneOn("2026-12-02T18:00:00"),
    };

    expect(missedWorkouts(program, program.days, exercises, trackings, now)).toEqual([]);
  });
});
