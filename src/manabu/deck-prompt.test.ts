import { describe, expect, it } from "vitest";
import { parseDeck } from "@/manabu/engine";
import { EXAMPLE_DECK, TOPIC_PLACEHOLDER, deckPrompt, exampleDeckJson } from "./deck-prompt";

describe("deck d'exemple", () => {
  it("passe la validation de l'import, tel quel", () => {
    expect(parseDeck(JSON.parse(exampleDeckJson()))).toEqual({ ok: true, deck: EXAMPLE_DECK });
  });

  it("montre les deux types de cartes", () => {
    expect(new Set(EXAMPLE_DECK.cards.map((card) => card.kind))).toEqual(new Set(["flashcard", "mcq"]));
  });
});

describe("deckPrompt", () => {
  it("reprend le sujet et le modèle JSON", () => {
    const prompt = deckPrompt("  les verbes irréguliers anglais ");

    expect(prompt).toContain("Crée un deck de révision sur : les verbes irréguliers anglais.");
    expect(prompt).toContain(exampleDeckJson());
  });

  it("laisse un emplacement à remplir quand le sujet est vide", () => {
    expect(deckPrompt("")).toContain(TOPIC_PLACEHOLDER);
  });
});
