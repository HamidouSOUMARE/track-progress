"use client";

import { useMemo, useState } from "react";
import { findDeck } from "@/manabu/decks";
import {
  summarizeActivity,
  summarizeDeck,
  toDay,
  type ActivitySummary,
  type Deck,
  type DeckSummary,
} from "@/manabu/engine";
import { useManabuStore } from "@/manabu/store/manabu-store";

export interface ManabuSummary {
  deck: Deck;
  progress: DeckSummary;
  /** Depuis le début, sur ce deck. */
  overall: ActivitySummary;
  /** Aujourd'hui : le bilan de la séance. */
  today: ActivitySummary;
}

/** Chiffres de progression du deck actif, recalculés quand une révision arrive. */
export function useManabuSummary(): ManabuSummary | null {
  const activeDeckId = useManabuStore((state) => state.activeDeckId);
  const decks = useManabuStore((state) => state.decks);
  const progress = useManabuStore((state) => state.progress);
  const reviews = useManabuStore((state) => state.reviews);
  const [today] = useState(() => toDay(new Date()));

  return useMemo(() => {
    const deck = findDeck(activeDeckId, decks);
    if (!deck) {
      return null;
    }

    return {
      deck,
      progress: summarizeDeck(deck, progress[deck.id] ?? {}),
      overall: summarizeActivity(reviews, { deckId: deck.id }),
      today: summarizeActivity(reviews, { deckId: deck.id, day: today }),
    };
  }, [activeDeckId, decks, progress, reviews, today]);
}
