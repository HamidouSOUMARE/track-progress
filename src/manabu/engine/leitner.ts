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

/**
 * Bonnes réponses à enchaîner en boîte 1 avant de passer en boîte 2 : une
 * notion nouvelle se retient mieux revue plusieurs fois dans la journée.
 */
export const LEARNING_STEPS = 2;

/** Écart minimal entre deux passages d'une carte en apprentissage : environ un repos. */
export const LEARNING_GAP_MS = 2 * 60 * 1000;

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
 * erreur la renvoie en boîte 1. En boîte 1, il faut enchaîner LEARNING_STEPS
 * bonnes réponses, espacées d'au moins LEARNING_GAP_MS, pour passer en boîte 2.
 * Une bonne réponse en boîte 5 marque la carte comme maîtrisée. Toute la
 * planification passe par cette fonction : passer à FSRS revient à la remplacer.
 */
export function schedule(
  progress: CardProgress,
  correct: boolean,
  now: { today: Day; at: string },
): CardProgress {
  const learningStep = progress.learningStep ?? 0;
  const reviewed = {
    ...withoutLearning(progress),
    reviews: progress.reviews + 1,
    lastReviewedAt: now.at,
  };
  const later = new Date(Date.parse(now.at) + LEARNING_GAP_MS).toISOString();

  if (!correct) {
    return {
      ...reviewed,
      box: 1,
      dueOn: now.today,
      // Rater une carte encore en apprentissage n'est pas un oubli.
      lapses: progress.box > 1 ? progress.lapses + 1 : progress.lapses,
      mastered: false,
      learningStep: 0,
      readyAt: later,
    };
  }

  if (progress.box === 1 && learningStep + 1 < LEARNING_STEPS) {
    return {
      ...reviewed,
      dueOn: now.today,
      learningStep: learningStep + 1,
      readyAt: later,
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

/** L'étape d'apprentissage et son délai ne survivent pas à la sortie de la boîte 1. */
function withoutLearning(progress: CardProgress): CardProgress {
  const copy = { ...progress };
  delete copy.learningStep;
  delete copy.readyAt;
  return copy;
}

export function isDue(progress: CardProgress, today: Day): boolean {
  // Le format AAAA-MM-JJ se compare correctement comme une chaîne.
  return progress.dueOn <= today;
}

/** Une carte en apprentissage attend son écart avant de revenir. */
export function isReady(progress: CardProgress, now: string | undefined): boolean {
  return now === undefined || progress.readyAt === undefined || progress.readyAt <= now;
}
