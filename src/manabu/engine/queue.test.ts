import { describe, expect, it } from "vitest";
import { introduce } from "./leitner";
import {
  deckStats,
  introducedOn,
  nextCard,
  nextReadyAt,
  practiceCard,
  type DeckProgress,
} from "./queue";
import { DECK_FORMAT_VERSION, type Box, type CardProgress, type Deck } from "./types";

const TODAY = "2026-12-12";

function deckOf(...ids: string[]): Deck {
  return {
    formatVersion: DECK_FORMAT_VERSION,
    id: "deck",
    title: "Deck",
    cards: ids.map((id) => ({ id, kind: "flashcard", front: id, back: id })),
  };
}

function state(cardId: string, box: Box, extra: Partial<CardProgress> = {}): CardProgress {
  return { ...introduce("deck", cardId, "2026-11-01"), box, dueOn: TODAY, ...extra };
}

function progressOf(...states: CardProgress[]): DeckProgress {
  return Object.fromEntries(states.map((item) => [item.cardId, item]));
}

describe("nextCard", () => {
  it("propose d'abord les cartes dues, de la boîte la plus basse à la plus haute", () => {
    const deck = deckOf("a", "b", "c");
    const progress = progressOf(state("a", 3), state("b", 1), state("c", 2));

    expect(nextCard(deck, progress, { today: TODAY })).toEqual({
      card: deck.cards[1],
      isNew: false,
    });
  });

  it("dans une même boîte, la carte vue il y a le plus longtemps passe d'abord", () => {
    const deck = deckOf("a", "b");
    const progress = progressOf(
      state("a", 1, { lastReviewedAt: "2026-12-12T10:05:00.000Z" }),
      state("b", 1, { lastReviewedAt: "2026-12-12T10:01:00.000Z" }),
    );

    expect(nextCard(deck, progress, { today: TODAY })?.card.id).toBe("b");
  });

  it("ignore les cartes pas encore dues", () => {
    const deck = deckOf("a", "b");
    const progress = progressOf(state("a", 2, { dueOn: "2026-12-13" }), state("b", 4));

    expect(nextCard(deck, progress, { today: TODAY })?.card.id).toBe("b");
  });

  it("sans carte due, propose la première carte jamais vue, dans l'ordre du deck", () => {
    const deck = deckOf("a", "b", "c");
    const progress = progressOf(state("a", 2, { dueOn: "2026-12-20" }));

    expect(nextCard(deck, progress, { today: TODAY })).toEqual({
      card: deck.cards[1],
      isNew: true,
    });
  });

  it("s'arrête quand le quota de nouvelles cartes du jour est atteint", () => {
    const deck = deckOf("a", "b", "c");
    const progress = progressOf(
      state("a", 2, { introducedOn: TODAY, dueOn: "2026-12-13" }),
      state("b", 2, { introducedOn: TODAY, dueOn: "2026-12-13" }),
    );

    expect(nextCard(deck, progress, { today: TODAY, newPerDay: 2 })).toBeNull();
    expect(nextCard(deck, progress, { today: TODAY, newPerDay: 3 })?.card.id).toBe("c");
  });

  it("les cartes dues passent même quand le quota de nouvelles est atteint", () => {
    const deck = deckOf("a", "b");
    const progress = progressOf(state("a", 1, { introducedOn: TODAY }));

    expect(nextCard(deck, progress, { today: TODAY, newPerDay: 1 })?.card.id).toBe("a");
  });

  it("ne renvoie rien quand tout est vu et rien n'est dû", () => {
    const deck = deckOf("a");
    const progress = progressOf(state("a", 3, { dueOn: "2026-12-20" }));

    expect(nextCard(deck, progress, { today: TODAY })).toBeNull();
  });

  it("ignore la progression d'une carte retirée du deck", () => {
    const deck = deckOf("a");
    const progress = progressOf(state("retiree", 1), state("a", 2, { dueOn: "2026-12-20" }));

    expect(nextCard(deck, progress, { today: TODAY })).toBeNull();
  });
});

describe("nextCard après une réponse", () => {
  it("fait passer la carte qu'on vient de répondre après les autres, nouvelles comprises", () => {
    const deck = deckOf("a", "b");
    const progress = progressOf(state("a", 1, { lastReviewedAt: "2026-12-12T10:00:00.000Z" }));

    expect(nextCard(deck, progress, { today: TODAY, justAnswered: "a" })?.card.id).toBe("b");
  });

  it("la redonne quand c'est la seule carte disponible", () => {
    const deck = deckOf("a");
    const progress = progressOf(state("a", 1));

    expect(nextCard(deck, progress, { today: TODAY, justAnswered: "a" })).toEqual({
      card: deck.cards[0],
      isNew: false,
    });
  });
});

describe("cartes en apprentissage", () => {
  const NOW = "2026-12-12T10:01:00.000Z";
  const LATER = "2026-12-12T10:02:00.000Z";

  it("attend l'écart avant de revenir, et laisse passer une nouvelle carte entre-temps", () => {
    const deck = deckOf("a", "b");
    const progress = progressOf(state("a", 1, { learningStep: 1, readyAt: LATER }));

    expect(nextCard(deck, progress, { today: TODAY, now: NOW })?.card.id).toBe("b");
    expect(nextCard(deck, progress, { today: TODAY, now: LATER })?.card.id).toBe("a");
  });

  it("dit quand revient la prochaine carte en attente", () => {
    const deck = deckOf("a", "b", "c");
    const progress = progressOf(
      state("a", 1, { readyAt: "2026-12-12T10:05:00.000Z" }),
      state("b", 1, { readyAt: LATER }),
      state("c", 2, { dueOn: "2026-12-13" }),
    );

    expect(nextReadyAt(deck, progress, { today: TODAY, now: NOW })).toBe(LATER);
    expect(nextReadyAt(deck, progress, { today: TODAY, now: "2026-12-12T11:00:00.000Z" })).toBeNull();
  });
});

describe("practiceCard", () => {
  it("propose les cartes vues, les plus fragiles d'abord, sans repasser deux fois", () => {
    const deck = deckOf("a", "b", "c", "jamais-vue");
    const progress = progressOf(
      state("a", 3, { dueOn: "2026-12-20" }),
      state("b", 2, { dueOn: "2026-12-20" }),
      state("c", 2, { dueOn: "2026-12-20", lastReviewedAt: "2026-12-12T09:00:00.000Z" }),
    );

    expect(practiceCard(deck, progress, [])?.id).toBe("b");
    expect(practiceCard(deck, progress, ["b"])?.id).toBe("c");
    expect(practiceCard(deck, progress, ["b", "c"])?.id).toBe("a");
  });

  it("recommence un tour complet une fois toutes les cartes revues, sans boucler sur une seule", () => {
    const deck = deckOf("a", "b", "c");
    const progress = progressOf(state("a", 1), state("b", 2), state("c", 3));
    const practiced: string[] = [];

    for (let index = 0; index < 9; index += 1) {
      const card = practiceCard(deck, progress, practiced);
      practiced.push(card!.id);
    }

    // Trois tours, chacun passe par les trois cartes.
    expect(practiced.slice(0, 3).sort()).toEqual(["a", "b", "c"]);
    expect(practiced.slice(3, 6).sort()).toEqual(["a", "b", "c"]);
    expect(practiced.slice(6, 9).sort()).toEqual(["a", "b", "c"]);
    // Jamais deux fois de suite la même carte, même au passage d'un tour à l'autre.
    expect(practiced.every((id, index) => id !== practiced[index - 1])).toBe(true);
  });

  it("redonne la seule carte vue, et rien sans carte vue", () => {
    const deck = deckOf("a");

    expect(practiceCard(deck, progressOf(state("a", 2)), ["a", "a"])?.id).toBe("a");
    expect(practiceCard(deck, {}, [])).toBeNull();
  });
});

describe("introducedOn", () => {
  it("compte les cartes découvertes ce jour-là", () => {
    const progress = progressOf(
      state("a", 1, { introducedOn: TODAY }),
      state("b", 1, { introducedOn: "2026-12-11" }),
    );

    expect(introducedOn(progress, TODAY)).toBe(1);
  });
});

describe("deckStats", () => {
  it("compte les cartes vues, maîtrisées, dues et par boîte", () => {
    const deck = deckOf("a", "b", "c", "d");
    const progress = progressOf(
      state("a", 1),
      state("b", 5, { mastered: true, dueOn: "2027-01-11" }),
      state("c", 3, { dueOn: "2026-12-14" }),
      state("retiree", 2),
    );

    expect(deckStats(deck, progress, TODAY)).toEqual({
      total: 4,
      seen: 3,
      mastered: 1,
      due: 1,
      boxes: { 1: 1, 2: 0, 3: 1, 4: 0, 5: 1 },
    });
  });
});
