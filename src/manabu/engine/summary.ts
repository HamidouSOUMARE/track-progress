import { toDay } from "./day";
import type { DeckProgress } from "./queue";
import type { Box, CardProgress, Day, Deck, Review } from "./types";

/** Taille d'un jalon : un objectif proche motive plus qu'une barre sur tout le deck. */
export const MILESTONE_SIZE = 20;

export interface Milestone {
  /** Numéro du paquet en cours, à partir de 1. */
  index: number;
  count: number;
  /** Cartes du paquet en cours (le dernier peut être plus petit). */
  size: number;
  done: number;
  /** Tout le deck est appris. */
  complete: boolean;
}

export interface DeckSummary {
  total: number;
  seen: number;
  /** Sorties de la boîte 1 : la carte a tenu au-delà de la journée de découverte. */
  learned: number;
  mastered: number;
  /** Cartes par boîte ; les jamais vues à part. */
  boxes: Record<Box, number>;
  unseen: number;
  milestone: Milestone;
}

/** Une carte compte comme apprise dès qu'elle a quitté la boîte 1. */
export function isLearned(state: CardProgress): boolean {
  return state.box >= 2 || state.mastered;
}

export function summarizeDeck(deck: Deck, progress: DeckProgress): DeckSummary {
  const boxes: Record<Box, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let seen = 0;
  let learned = 0;
  let mastered = 0;

  for (const card of deck.cards) {
    const state = progress[card.id];
    if (!state) {
      continue;
    }
    seen += 1;
    boxes[state.box] += 1;
    if (isLearned(state)) {
      learned += 1;
    }
    if (state.mastered) {
      mastered += 1;
    }
  }

  const total = deck.cards.length;
  return {
    total,
    seen,
    learned,
    mastered,
    boxes,
    unseen: total - seen,
    milestone: milestoneOf(learned, total),
  };
}

export function milestoneOf(learned: number, total: number): Milestone {
  const count = Math.max(1, Math.ceil(total / MILESTONE_SIZE));
  const index = Math.min(Math.floor(learned / MILESTONE_SIZE), count - 1) + 1;
  const start = (index - 1) * MILESTONE_SIZE;

  return {
    index,
    count,
    size: Math.min(MILESTONE_SIZE, total - start),
    done: Math.min(learned - start, MILESTONE_SIZE),
    complete: total > 0 && learned >= total,
  };
}

export interface ActivitySummary {
  reviews: number;
  correct: number;
  /** Temps passé sur les cartes, arrondi à la minute inférieure. */
  minutes: number;
  /** Jours avec au moins une révision : la régularité, sans compteur qui retombe à zéro. */
  days: number;
}

/**
 * Activité d'apprentissage, pour un deck et éventuellement un seul jour.
 * Seules les révisions comptent : la révision libre n'est pas enregistrée.
 */
export function summarizeActivity(
  reviews: readonly Review[],
  { deckId, day }: { deckId?: string; day?: Day } = {},
): ActivitySummary {
  const days = new Set<Day>();
  let count = 0;
  let correct = 0;
  let durationMs = 0;

  for (const review of reviews) {
    if (deckId !== undefined && review.deckId !== deckId) {
      continue;
    }
    const reviewDay = toDay(new Date(review.at));
    if (day !== undefined && reviewDay !== day) {
      continue;
    }

    days.add(reviewDay);
    count += 1;
    durationMs += review.durationMs;
    if (review.correct) {
      correct += 1;
    }
  }

  return { reviews: count, correct, minutes: Math.floor(durationMs / 60_000), days: days.size };
}
