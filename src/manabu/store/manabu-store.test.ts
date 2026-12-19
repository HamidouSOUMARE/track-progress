import { beforeEach, describe, expect, it } from "vitest";
import { BUILT_IN_DECKS, DEFAULT_DECK_ID, findDeck } from "@/manabu/decks";
import { DECK_FORMAT_VERSION, emptySnapshot, type Deck } from "@/manabu/engine";
import { MANABU_STORAGE_KEY, pickSnapshot, useManabuStore } from "./manabu-store";

const store = () => useManabuStore.getState();
const NOW = new Date(2026, 11, 12, 10, 0, 0);

beforeEach(() => {
  localStorage.clear();
  useManabuStore.setState(emptySnapshot(DEFAULT_DECK_ID));
});

describe("useManabuStore", () => {
  it("propose le deck des radicaux par défaut", () => {
    expect(store().activeDeckId).toBe("zh-radicaux-kangxi");
    expect(store().settings).toEqual({ enabled: true, newPerDay: 10 });
  });

  it("enregistre une réponse et la stocke sous sa propre clé", () => {
    store().review({ deckId: DEFAULT_DECK_ID, cardId: "r001", correct: true, durationMs: 2000, now: NOW });

    expect(store().progress[DEFAULT_DECK_ID]?.r001?.learningStep).toBe(1);
    expect(store().reviews).toHaveLength(1);

    const stored = JSON.parse(localStorage.getItem(MANABU_STORAGE_KEY) ?? "{}");
    expect(stored.state.reviews).toHaveLength(1);
    expect(stored.state.review).toBeUndefined();
  });

  it("importe un deck, le rend actif, puis le retire sans perdre la progression", () => {
    const imported: Deck = {
      formatVersion: DECK_FORMAT_VERSION,
      id: "capitales",
      title: "Capitales",
      cards: [{ id: "c1", kind: "flashcard", front: "France", back: "Paris" }],
    };

    store().importDeck(imported);
    expect(store().decks).toEqual([imported]);
    expect(store().activeDeckId).toBe("capitales");

    store().review({ deckId: "capitales", cardId: "c1", correct: true, durationMs: 1, now: NOW });
    store().importDeck({ ...imported, title: "Capitales d'Europe" });
    expect(store().decks.map((deck) => deck.title)).toEqual(["Capitales d'Europe"]);
    expect(store().progress.capitales?.c1).toBeDefined();

    store().removeDeck("capitales");
    expect(store().decks).toEqual([]);
    expect(store().activeDeckId).toBe(DEFAULT_DECK_ID);
    expect(store().progress.capitales?.c1).toBeDefined();
  });

  it("borne le nombre de nouvelles cartes par jour", () => {
    store().setNewPerDay(0);
    expect(store().settings.newPerDay).toBe(1);

    store().setNewPerDay(12.4);
    expect(store().settings.newPerDay).toBe(12);
  });

  it("se désactive sans rien perdre", () => {
    store().review({ deckId: DEFAULT_DECK_ID, cardId: "r001", correct: true, durationMs: 1, now: NOW });
    store().setEnabled(false);

    expect(store().settings.enabled).toBe(false);
    expect(store().reviews).toHaveLength(1);
  });

  it("remplace ou fusionne avec une sauvegarde", () => {
    store().review({ deckId: DEFAULT_DECK_ID, cardId: "r001", correct: true, durationMs: 1, now: NOW });
    const saved = pickSnapshot(store());

    store().replaceManabu(emptySnapshot("autre"));
    expect(store().reviews).toHaveLength(0);
    expect(store().activeDeckId).toBe("autre");

    store().mergeManabu(saved);
    expect(store().reviews).toHaveLength(1);
    expect(store().activeDeckId).toBe("autre");
  });

  it("repart de zéro si le stockage contient des données illisibles", async () => {
    localStorage.setItem(MANABU_STORAGE_KEY, JSON.stringify({ state: { version: 99 }, version: 1 }));
    await useManabuStore.persist.rehydrate();

    expect(pickSnapshot(store())).toEqual(emptySnapshot(DEFAULT_DECK_ID));
  });
});

describe("findDeck", () => {
  const imported: Deck = {
    formatVersion: DECK_FORMAT_VERSION,
    id: "mon-deck",
    title: "Mon deck",
    cards: [{ id: "a", kind: "flashcard", front: "a", back: "b" }],
  };

  it("trouve un deck intégré ou importé", () => {
    expect(findDeck(DEFAULT_DECK_ID, [])).toBe(BUILT_IN_DECKS[0]);
    expect(findDeck("mon-deck", [imported])).toBe(imported);
    expect(findDeck("inconnu", [imported])).toBeNull();
    expect(findDeck(null, [imported])).toBeNull();
  });

  it("ne laisse pas un deck importé remplacer un deck intégré", () => {
    expect(findDeck(DEFAULT_DECK_ID, [{ ...imported, id: DEFAULT_DECK_ID }])).toBe(BUILT_IN_DECKS[0]);
  });
});
