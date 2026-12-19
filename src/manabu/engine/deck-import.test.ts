import { describe, expect, it } from "vitest";
import { MAX_DECK_TEXT_LENGTH, diffDeck, readDeckText, removeDeck, upsertDeck } from "./deck-import";
import { introduce } from "./leitner";
import { emptySnapshot } from "./snapshot";
import { DECK_FORMAT_VERSION, type Deck } from "./types";

function deck(id: string, cardIds: string[], title = id): Deck {
  return {
    formatVersion: DECK_FORMAT_VERSION,
    id,
    title,
    cards: cardIds.map((cardId) => ({ id: cardId, kind: "flashcard", front: cardId, back: cardId })),
  };
}

const json = (value: unknown) => JSON.stringify(value, null, 2);

describe("readDeckText", () => {
  it("lit un deck valide", () => {
    const result = readDeckText(json(deck("capitales", ["c1", "c2"])), []);

    expect(result).toMatchObject({ ok: true, deck: { id: "capitales" } });
  });

  it("accepte la réponse d'une IA entourée d'un bloc de code", () => {
    const result = readDeckText("```json\n" + json(deck("capitales", ["c1"])) + "\n```", []);

    expect(result.ok).toBe(true);
  });

  it("explique quand le texte n'est pas du JSON", () => {
    const result = readDeckText('{ "id": "coupé"', []);

    expect(result).toEqual({ ok: false, errors: [expect.stringMatching(/pas du JSON valide/)] });
  });

  it("demande un contenu quand rien n'a été collé", () => {
    expect(readDeckText("   ", [])).toEqual({
      ok: false,
      errors: [expect.stringMatching(/colle le JSON/i)],
    });
  });

  it("refuse un texte démesuré sans le lire", () => {
    const result = readDeckText(" ".repeat(MAX_DECK_TEXT_LENGTH + 1), []);

    expect(result).toEqual({ ok: false, errors: [expect.stringMatching(/trop long/)] });
  });

  it("transmet les erreurs de validation du deck", () => {
    const result = readDeckText(json({ ...deck("capitales", ["c1"]), formatVersion: 2 }), []);

    expect(result).toEqual({ ok: false, errors: [expect.stringMatching(/formatVersion/)] });
  });

  it("refuse l'identifiant d'un deck livré avec l'app", () => {
    const result = readDeckText(json(deck("zh-radicaux-kangxi", ["c1"])), ["zh-radicaux-kangxi"]);

    expect(result).toEqual({ ok: false, errors: [expect.stringMatching(/livré avec l'app/)] });
  });
});

describe("diffDeck", () => {
  it("compte les cartes ajoutées, retirées et gardées", () => {
    expect(diffDeck(deck("d", ["a", "b", "c"]), deck("d", ["b", "c", "d", "e"]))).toEqual({
      added: 2,
      removed: 1,
      kept: 2,
    });
  });
});

describe("upsertDeck", () => {
  it("ajoute un nouveau deck à la suite", () => {
    const snapshot = upsertDeck(
      { ...emptySnapshot(), decks: [deck("a", ["1"])] },
      deck("b", ["1"]),
    );

    expect(snapshot.decks.map((item) => item.id)).toEqual(["a", "b"]);
  });

  it("remplace la version précédente à sa place, sans toucher à la progression", () => {
    const progress = { b: { "1": introduce("b", "1", "2026-12-12") } };
    const snapshot = upsertDeck(
      { ...emptySnapshot(), decks: [deck("a", ["1"]), deck("b", ["1"], "Ancien")], progress },
      deck("b", ["1", "2"], "Nouveau"),
    );

    expect(snapshot.decks.map((item) => item.title)).toEqual(["a", "Nouveau"]);
    expect(snapshot.progress).toBe(progress);
  });
});

describe("removeDeck", () => {
  it("retire le deck mais garde sa progression et son historique", () => {
    const progress = { b: { "1": introduce("b", "1", "2026-12-12") } };
    const snapshot = removeDeck(
      { ...emptySnapshot("a"), decks: [deck("b", ["1"])], progress },
      "b",
      "a",
    );

    expect(snapshot.decks).toEqual([]);
    expect(snapshot.progress).toBe(progress);
    expect(snapshot.activeDeckId).toBe("a");
  });

  it("revient au deck par défaut quand le deck actif est retiré", () => {
    const snapshot = removeDeck({ ...emptySnapshot("b"), decks: [deck("b", ["1"])] }, "b", "a");

    expect(snapshot.activeDeckId).toBe("a");
  });
});
