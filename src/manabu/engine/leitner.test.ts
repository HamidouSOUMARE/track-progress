import { describe, expect, it } from "vitest";
import { addDays, isDay, toDay } from "./day";
import {
  LEARNING_GAP_MS,
  MASTERED_INTERVAL_DAYS,
  introduce,
  isDue,
  isReady,
  schedule,
} from "./leitner";
import type { Box, CardProgress } from "./types";

const TODAY = "2026-12-12";
const AT = "2026-12-12T10:00:00.000Z";
const now = { today: TODAY, at: AT };

function inBox(box: Box, extra: Partial<CardProgress> = {}): CardProgress {
  return { ...introduce("deck", "c1", "2026-11-01"), box, ...extra };
}

describe("jours", () => {
  it("formate un instant en jour local, mois et jour sur deux chiffres", () => {
    expect(toDay(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });

  it("ajoute des jours en franchissant les fins de mois et d'année", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("ne glisse pas d'un jour au passage à l'heure d'été ou d'hiver", () => {
    expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
    expect(addDays("2026-10-24", 1)).toBe("2026-10-25");
  });

  it("refuse un jour mal formé ou inexistant", () => {
    expect(() => addDays("12/12/2026", 1)).toThrow();
    expect(isDay("2026-02-30")).toBe(false);
    expect(isDay("2026-12-12")).toBe(true);
  });
});

describe("introduce", () => {
  it("place une nouvelle carte en boîte 1, à réviser le jour même", () => {
    expect(introduce("deck", "c1", TODAY)).toEqual({
      deckId: "deck",
      cardId: "c1",
      box: 1,
      dueOn: TODAY,
      introducedOn: TODAY,
      reviews: 0,
      lapses: 0,
      mastered: false,
    });
  });
});

describe("schedule", () => {
  it.each([
    [2, 3, "2026-12-15"],
    [3, 4, "2026-12-19"],
    [4, 5, "2026-12-26"],
  ] as const)("une bonne réponse fait passer de la boîte %i à la boîte %i", (from, to, dueOn) => {
    const next = schedule(inBox(from), true, now);

    expect(next.box).toBe(to);
    expect(next.dueOn).toBe(dueOn);
    expect(next.mastered).toBe(false);
  });

  it("une nouvelle carte reste en boîte 1 après une première bonne réponse, et revient plus tard", () => {
    const next = schedule(inBox(1), true, now);

    expect(next).toMatchObject({ box: 1, learningStep: 1, dueOn: TODAY });
    expect(Date.parse(next.readyAt ?? "")).toBe(Date.parse(AT) + LEARNING_GAP_MS);
  });

  it("passe en boîte 2 à la deuxième bonne réponse et oublie son étape d'apprentissage", () => {
    const next = schedule(inBox(1, { learningStep: 1, readyAt: AT }), true, now);

    expect(next.box).toBe(2);
    expect(next.dueOn).toBe("2026-12-13");
    expect(next.learningStep).toBeUndefined();
    expect(next.readyAt).toBeUndefined();
  });

  it("une erreur en apprentissage repart de zéro sans compter d'oubli", () => {
    const next = schedule(inBox(1, { learningStep: 1, lapses: 0 }), false, now);

    expect(next).toMatchObject({ box: 1, learningStep: 0, lapses: 0 });
    expect(next.readyAt).toBeDefined();
  });

  it("une bonne réponse en boîte 5 marque la carte maîtrisée", () => {
    const next = schedule(inBox(5), true, now);

    expect(next.box).toBe(5);
    expect(next.mastered).toBe(true);
    expect(next.masteredAt).toBe(AT);
    expect(next.dueOn).toBe(addDays(TODAY, MASTERED_INTERVAL_DAYS));
  });

  it("garde la date de la première maîtrise", () => {
    const first = "2026-10-01T10:00:00.000Z";
    const next = schedule(inBox(5, { mastered: true, masteredAt: first }), true, now);

    expect(next.masteredAt).toBe(first);
  });

  it("une erreur renvoie en boîte 1, à revoir le jour même, et compte un oubli", () => {
    const next = schedule(inBox(4, { lapses: 2 }), false, now);

    expect(next.box).toBe(1);
    expect(next.dueOn).toBe(TODAY);
    expect(next.lapses).toBe(3);
  });

  it("une erreur retire la maîtrise sans effacer sa première date", () => {
    const first = "2026-10-01T10:00:00.000Z";
    const next = schedule(inBox(5, { mastered: true, masteredAt: first }), false, now);

    expect(next.mastered).toBe(false);
    expect(next.masteredAt).toBe(first);
  });

  it("compte chaque révision et note son heure, sans modifier l'état reçu", () => {
    const before = inBox(2, { reviews: 4 });
    const next = schedule(before, true, now);

    expect(next.reviews).toBe(5);
    expect(next.lastReviewedAt).toBe(AT);
    expect(before.reviews).toBe(4);
    expect(before.box).toBe(2);
  });
});

describe("isReady", () => {
  it("attend l'écart d'apprentissage, sauf sans heure de référence", () => {
    const state = inBox(1, { readyAt: "2026-12-12T10:02:00.000Z" });

    expect(isReady(state, "2026-12-12T10:01:00.000Z")).toBe(false);
    expect(isReady(state, "2026-12-12T10:02:00.000Z")).toBe(true);
    expect(isReady(state, undefined)).toBe(true);
    expect(isReady(inBox(2), "2026-12-12T10:01:00.000Z")).toBe(true);
  });
});

describe("isDue", () => {
  it("est due le jour prévu et après, pas avant", () => {
    const state = inBox(2, { dueOn: TODAY });

    expect(isDue(state, "2026-12-11")).toBe(false);
    expect(isDue(state, TODAY)).toBe(true);
    expect(isDue(state, "2027-01-01")).toBe(true);
  });
});
