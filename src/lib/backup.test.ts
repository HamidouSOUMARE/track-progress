import { describe, expect, it } from "vitest";
import { parseSnapshot, readSnapshot, serializeSnapshot } from "@/lib/backup";
import { emptySnapshot, recordReview } from "@/manabu/engine";

const v1File = JSON.stringify({
  version: 1,
  exportedAt: "2026-08-01T10:00:00.000Z",
  exercises: [{ id: "squat", name: "Squat", group: "jambes", unit: "kg", custom: false }],
  trackings: {
    squat: {
      exerciseId: "squat",
      reference: 100,
      referenceDate: "2026-02-01T10:00:00.000Z",
      entries: [],
    },
  },
});

describe("parseSnapshot", () => {
  it("refuse un fichier qui n'est pas une sauvegarde", () => {
    expect(() => parseSnapshot("[]")).toThrow(/format/i);
    expect(() => parseSnapshot('{"exercises":[]}')).toThrow(/format/i);
  });

  it("refuse un contenu illisible", () => {
    expect(() => parseSnapshot('"texte"')).toThrow(/illisible/i);
  });

  it("migre un fichier exporté avant les mensurations", () => {
    const snapshot = parseSnapshot(v1File);
    const squat = snapshot.exercises.find((exercise) => exercise.id === "squat");

    expect(squat?.kind).toBe("charge");
    expect(squat?.goal).toBe("up");
    expect(snapshot.exercises.some((exercise) => exercise.kind === "mesure")).toBe(true);
  });

  it("préserve l'historique du fichier importé", () => {
    expect(parseSnapshot(v1File).trackings.squat?.reference).toBe(100);
  });

  it("conserve les programmes du fichier importé", () => {
    const withProgram = JSON.stringify({
      version: 3,
      exercises: [],
      trackings: {},
      programs: [
        {
          id: "ppl",
          name: "PPL",
          days: {
            lundi: ["squat"],
            mardi: [],
            mercredi: [],
            jeudi: [],
            vendredi: [],
            samedi: [],
            dimanche: [],
          },
        },
      ],
      activeProgramId: "ppl",
    });

    const snapshot = parseSnapshot(withProgram);

    expect(snapshot.programs).toHaveLength(1);
    const [workout] = snapshot.programs[0]?.workouts ?? [];
    expect(workout?.exercises).toEqual(["squat"]);
    expect(snapshot.programs[0]?.days.lundi).toEqual([workout?.id]);
    expect(snapshot.activeProgramId).toBe("ppl");
  });

  it("accepte un fichier sans programmes", () => {
    expect(parseSnapshot(v1File).programs).toEqual([]);
  });
});

describe("progression Manabu dans la sauvegarde", () => {
  const tracker = parseSnapshot(v1File);
  const manabu = recordReview(emptySnapshot("zh-radicaux-kangxi"), {
    deckId: "zh-radicaux-kangxi",
    cardId: "r001",
    correct: true,
    durationMs: 3000,
    now: new Date("2026-12-12T10:00:00.000Z"),
  });

  it("voyage dans le même fichier et se relit à l'identique", () => {
    const file = serializeSnapshot(tracker, new Date("2026-12-12T11:00:00.000Z"), manabu);

    expect(JSON.parse(file).manabu.reviews).toHaveLength(1);
    expect(readSnapshot(file).manabu).toEqual(manabu);
  });

  it("est absente des fichiers exportés avant le module", () => {
    expect(readSnapshot(v1File).manabu).toBeNull();
    expect(JSON.parse(serializeSnapshot(tracker)).manabu).toBeUndefined();
  });

  it("une progression illisible n'empêche pas d'importer le reste", () => {
    const file = JSON.stringify({ ...JSON.parse(v1File), manabu: { version: 42 } });
    const report = readSnapshot(file);

    expect(report.manabu).toBeNull();
    expect(report.snapshot.trackings.squat?.reference).toBe(100);
  });
});
