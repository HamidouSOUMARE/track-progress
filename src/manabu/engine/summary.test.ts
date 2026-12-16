import { describe, expect, it } from "vitest";
import { introduce } from "./leitner";
import { MILESTONE_SIZE, milestoneOf, summarizeActivity, summarizeDeck } from "./summary";
import { DECK_FORMAT_VERSION, type Box, type CardProgress, type Deck, type Review } from "./types";

function deckOf(count: number): Deck {
  return {
    formatVersion: DECK_FORMAT_VERSION,
    id: "d",
    title: "Deck",
    cards: Array.from({ length: count }, (_, index) => ({
      id: `c${index}`,
      kind: "flashcard",
      front: "a",
      back: "b",
    })),
  };
}

function state(cardId: string, box: Box, extra: Partial<CardProgress> = {}): CardProgress {
  return { ...introduce("d", cardId, "2026-12-01"), box, ...extra };
}

function review(at: string, extra: Partial<Review> = {}): Review {
  return { deckId: "d", cardId: "c0", at, correct: true, durationMs: 30_000, ...extra };
}

describe("milestoneOf", () => {
  it("découpe le deck en paquets de 20 cartes", () => {
    expect(MILESTONE_SIZE).toBe(20);
    expect(milestoneOf(0, 214)).toEqual({ index: 1, count: 11, size: 20, done: 0, complete: false });
    expect(milestoneOf(32, 214)).toEqual({ index: 2, count: 11, size: 20, done: 12, complete: false });
  });

  it("le dernier paquet est plus petit, et le deck se termine", () => {
    expect(milestoneOf(205, 214)).toMatchObject({ index: 11, size: 14, done: 5 });
    expect(milestoneOf(214, 214)).toMatchObject({ index: 11, size: 14, done: 14, complete: true });
  });
});

describe("summarizeDeck", () => {
  it("compte les cartes apprises dès la sortie de la boîte 1, et les maîtrisées à part", () => {
    const progress = {
      c0: state("c0", 1, { learningStep: 1 }),
      c1: state("c1", 2),
      c2: state("c2", 5, { mastered: true }),
      autre: state("autre", 3),
    };

    expect(summarizeDeck(deckOf(4), progress)).toMatchObject({
      total: 4,
      seen: 3,
      learned: 2,
      mastered: 1,
      unseen: 1,
      boxes: { 1: 1, 2: 1, 3: 0, 4: 0, 5: 1 },
      milestone: { index: 1, done: 2, size: 4 },
    });
  });
});

describe("summarizeActivity", () => {
  const reviews = [
    review("2026-12-10T10:00:00.000Z"),
    review("2026-12-12T09:00:00.000Z", { correct: false, durationMs: 45_000 }),
    review("2026-12-12T09:05:00.000Z", { durationMs: 60_000 }),
    review("2026-12-12T09:06:00.000Z", { deckId: "autre" }),
  ];

  it("totalise révisions, réussites, minutes et jours actifs d'un deck", () => {
    expect(summarizeActivity(reviews, { deckId: "d" })).toEqual({
      reviews: 3,
      correct: 2,
      minutes: 2,
      days: 2,
    });
  });

  it("se restreint à un jour pour le bilan de la séance", () => {
    expect(summarizeActivity(reviews, { deckId: "d", day: "2026-12-12" })).toEqual({
      reviews: 2,
      correct: 1,
      minutes: 1,
      days: 1,
    });
  });
});
