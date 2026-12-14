import { describe, expect, it } from "vitest";
import { introduce } from "./leitner";
import {
  MAX_NEW_PER_DAY,
  MAX_REVIEW_DURATION_MS,
  emptySnapshot,
  mergeSnapshots,
  recordReview,
  sanitizeSnapshot,
  type ManabuSnapshot,
} from "./snapshot";
import { DECK_FORMAT_VERSION, type CardProgress, type Deck, type Review } from "./types";

const NOW = new Date(2026, 11, 12, 10, 0, 0);

function deck(id: string): Deck {
  return {
    formatVersion: DECK_FORMAT_VERSION,
    id,
    title: id,
    cards: [{ id: "c1", kind: "flashcard", front: "a", back: "b" }],
  };
}

function card(cardId: string, lastReviewedAt?: string, extra: Partial<CardProgress> = {}): CardProgress {
  return { ...introduce("d", cardId, "2026-12-01"), lastReviewedAt, ...extra };
}

function review(cardId: string, at: string): Review {
  return { deckId: "d", cardId, at, correct: true, durationMs: 4000 };
}

describe("recordReview", () => {
  it("fait entrer une carte jamais vue, la fait monter et garde la révision", () => {
    const next = recordReview(emptySnapshot("d"), {
      deckId: "d",
      cardId: "c1",
      correct: true,
      durationMs: 3500,
      now: NOW,
    });

    expect(next.progress.d?.c1).toMatchObject({
      box: 1,
      learningStep: 1,
      introducedOn: "2026-12-12",
      dueOn: "2026-12-12",
      reviews: 1,
    });
    expect(next.reviews).toEqual([
      { deckId: "d", cardId: "c1", at: NOW.toISOString(), correct: true, durationMs: 3500 },
    ]);
  });

  it("borne la durée d'une révision", () => {
    const input = { deckId: "d", cardId: "c1", correct: false, now: NOW };

    expect(recordReview(emptySnapshot(), { ...input, durationMs: -5 }).reviews[0]?.durationMs).toBe(0);
    expect(
      recordReview(emptySnapshot(), { ...input, durationMs: 3_600_000 }).reviews[0]?.durationMs,
    ).toBe(MAX_REVIEW_DURATION_MS);
  });

  it("ne modifie pas les données reçues", () => {
    const before = emptySnapshot("d");
    recordReview(before, { deckId: "d", cardId: "c1", correct: true, durationMs: 1, now: NOW });

    expect(before.progress).toEqual({});
    expect(before.reviews).toEqual([]);
  });
});

describe("mergeSnapshots", () => {
  it("garde, pour chaque carte, l'état révisé le plus récemment", () => {
    const local: ManabuSnapshot = {
      ...emptySnapshot("d"),
      progress: { d: { c1: card("c1", "2026-12-10T10:00:00.000Z", { box: 3 }), c2: card("c2") } },
    };
    const incoming: ManabuSnapshot = {
      ...emptySnapshot("d"),
      progress: {
        d: { c1: card("c1", "2026-12-11T10:00:00.000Z", { box: 4 }) },
        autre: { x: card("x") },
      },
    };

    const merged = mergeSnapshots(local, incoming);

    expect(merged.progress.d?.c1?.box).toBe(4);
    expect(merged.progress.d?.c2).toBeDefined();
    expect(merged.progress.autre?.x).toBeDefined();
  });

  it("additionne les historiques sans doublon, dans l'ordre chronologique", () => {
    const local = { ...emptySnapshot(), reviews: [review("a", "2026-12-10T10:00:00.000Z")] };
    const incoming = {
      ...emptySnapshot(),
      reviews: [review("a", "2026-12-10T10:00:00.000Z"), review("b", "2026-12-09T10:00:00.000Z")],
    };

    expect(mergeSnapshots(local, incoming).reviews.map((item) => item.cardId)).toEqual(["b", "a"]);
  });

  it("ajoute les decks absents et garde la version locale d'un deck déjà là", () => {
    const localDeck = { ...deck("d1"), title: "Local" };
    const merged = mergeSnapshots(
      { ...emptySnapshot(), decks: [localDeck] },
      { ...emptySnapshot("d2"), decks: [{ ...deck("d1"), title: "Fichier" }, deck("d2")] },
    );

    expect(merged.decks.map((item) => item.title)).toEqual(["Local", "d2"]);
    expect(merged.activeDeckId).toBe("d2");
  });
});

describe("sanitizeSnapshot", () => {
  it("relit à l'identique des données saines", () => {
    const snapshot: ManabuSnapshot = {
      ...emptySnapshot("d"),
      settings: { enabled: false, newPerDay: 15 },
      decks: [deck("d")],
      progress: {
        d: {
          c1: card("c1", "2026-12-10T10:00:00.000Z"),
          c2: card("c2", "2026-12-10T10:00:00.000Z", {
            learningStep: 1,
            readyAt: "2026-12-10T10:02:00.000Z",
          }),
        },
      },
      reviews: [review("c1", "2026-12-10T10:00:00.000Z")],
    };

    expect(sanitizeSnapshot(JSON.parse(JSON.stringify(snapshot)))).toEqual(snapshot);
  });

  it("refuse ce qui n'est pas une sauvegarde Manabu", () => {
    expect(sanitizeSnapshot(undefined)).toBeNull();
    expect(sanitizeSnapshot({ version: 2 })).toBeNull();
  });

  it("écarte les entrées abîmées sans perdre le reste", () => {
    const result = sanitizeSnapshot({
      version: 1,
      activeDeckId: 42,
      settings: { enabled: "oui", newPerDay: 999 },
      decks: [deck("ok"), { id: "cassé" }],
      progress: {
        d: {
          c1: card("c1"),
          c2: { ...card("c2"), box: 7 },
          c3: { ...card("autre-id") },
        },
      },
      reviews: [review("c1", "2026-12-10T10:00:00.000Z"), { deckId: "d" }],
    });

    expect(result).toMatchObject({
      activeDeckId: null,
      settings: { enabled: true, newPerDay: MAX_NEW_PER_DAY },
    });
    expect(result?.decks.map((item) => item.id)).toEqual(["ok"]);
    expect(Object.keys(result?.progress.d ?? {})).toEqual(["c1"]);
    expect(result?.reviews).toHaveLength(1);
  });
});
