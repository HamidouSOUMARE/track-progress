import { addDays } from "./day";
import type { Box, CardProgress, Day } from "./types";

/** Délai avant la prochaine révision, selon la boîte où se trouve la carte. */
export const BOX_INTERVAL_DAYS: Readonly<Record<Box, number>> = {
  1: 0,
  2: 1,
  3: 3,
  4: 7,
  5: 14,
};

/** Délai entre deux révisions d'une carte maîtrisée. */
export const MASTERED_INTERVAL_DAYS = 30;

/** Une carte vue pour la première fois entre en boîte 1, à réviser le jour même. */
export function introduce(deckId: string, cardId: string, today: Day): CardProgress {
  return {
    deckId,
    cardId,
    box: 1,
    dueOn: today,
    introducedOn: today,
    reviews: 0,
    lapses: 0,
    mastered: false,
  };
}

/**
 * Règles de Leitner : une bonne réponse fait monter la carte d'une boîte, une
 * erreur la renvoie en boîte 1. Une bonne réponse en boîte 5 la marque comme
 * maîtrisée. Toute la planification passe par cette fonction : passer à FSRS
 * revient à la remplacer.
 */
export function schedule(
  progress: CardProgress,
  correct: boolean,
  now: { today: Day; at: string },
): CardProgress {
  const reviewed = {
    ...progress,
    reviews: progress.reviews + 1,
    lastReviewedAt: now.at,
  };

  if (!correct) {
    return {
      ...reviewed,
      box: 1,
      dueOn: addDays(now.today, BOX_INTERVAL_DAYS[1]),
      lapses: progress.lapses + 1,
      mastered: false,
    };
  }

  if (progress.box === 5) {
    return {
      ...reviewed,
      dueOn: addDays(now.today, MASTERED_INTERVAL_DAYS),
      mastered: true,
      masteredAt: progress.masteredAt ?? now.at,
    };
  }

  const box = (progress.box + 1) as Box;
  return {
    ...reviewed,
    box,
    dueOn: addDays(now.today, BOX_INTERVAL_DAYS[box]),
  };
}

export function isDue(progress: CardProgress, today: Day): boolean {
  // Le format AAAA-MM-JJ se compare correctement comme une chaîne.
  return progress.dueOn <= today;
}
