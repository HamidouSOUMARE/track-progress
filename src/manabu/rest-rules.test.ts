import { describe, expect, it } from "vitest";
import { MIN_REST_SECONDS_FOR_CARDS, PREPARATION_SECONDS, cardsAllowed, restPhase } from "./rest-rules";

describe("cardsAllowed", () => {
  it("propose des cartes à partir de 60 s de repos", () => {
    expect(MIN_REST_SECONDS_FOR_CARDS).toBe(60);
    expect(cardsAllowed({ restSeconds: 60, enabled: true, hidden: false })).toBe(true);
    expect(cardsAllowed({ restSeconds: 59, enabled: true, hidden: false })).toBe(false);
  });

  it("n'en propose pas si Manabu est désactivé ou masqué pour ce repos", () => {
    expect(cardsAllowed({ restSeconds: 120, enabled: false, hidden: false })).toBe(false);
    expect(cardsAllowed({ restSeconds: 120, enabled: true, hidden: true })).toBe(false);
  });
});

describe("restPhase", () => {
  it("réserve les 10 dernières secondes à la préparation de la série", () => {
    expect(PREPARATION_SECONDS).toBe(10);
    expect(restPhase(10.2)).toBe("cards");
    expect(restPhase(10)).toBe("preparation");
    expect(restPhase(0)).toBe("preparation");
  });
});
