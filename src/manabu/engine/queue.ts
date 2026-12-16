import { isDue, isReady } from "./leitner";
import type { Box, Card, CardProgress, Day, Deck } from "./types";

/** Nouvelles cartes par jour, tant que l'utilisateur n'a pas réglé la sienne. */
export const DEFAULT_NEW_PER_DAY = 10;

/** Progression d'un deck, indexée par identifiant de carte. */
export type DeckProgress = Readonly<Record<string, CardProgress>>;

export interface NextCard {
  card: Card;
  /** Première apparition : la carte n'a encore aucune progression. */
  isNew: boolean;
}

export interface QueueOptions {
  today: Day;
  newPerDay?: number;
  /** Instant présent (horodatage ISO) : une carte en apprentissage attend son écart. */
  now?: string;
  /**
   * Carte qu'on vient de répondre : elle passe après toutes les autres, pour
   * qu'une erreur ne la fasse pas revenir aussitôt. Seule disponible, elle revient.
   */
  justAnswered?: string;
}

/**
 * Carte à montrer maintenant : d'abord les cartes dues, de la boîte la plus
 * basse à la plus haute, puis une nouvelle carte si le quota du jour le permet.
 * Entre deux cartes de la même boîte, la moins récemment vue passe en premier :
 * une erreur ne fait pas revenir la même carte aussitôt.
 */
export function nextCard(
  deck: Deck,
  progress: DeckProgress,
  { today, newPerDay = DEFAULT_NEW_PER_DAY, now, justAnswered }: QueueOptions,
): NextCard | null {
  const due = deck.cards
    .map((card, order) => ({ card, order, state: progress[card.id] }))
    .filter(
      (item): item is { card: Card; order: number; state: CardProgress } =>
        item.state !== undefined && isDue(item.state, today) && isReady(item.state, now),
    )
    .sort(
      (a, b) =>
        a.state.box - b.state.box ||
        compareLastReview(a.state, b.state) ||
        a.order - b.order,
    );

  const first = due.find((item) => item.card.id !== justAnswered);
  if (first) {
    return { card: first.card, isNew: false };
  }

  const fresh =
    introducedOn(progress, today) < newPerDay
      ? deck.cards.find((card) => progress[card.id] === undefined)
      : undefined;
  if (fresh) {
    return { card: fresh, isNew: true };
  }

  const repeat = due[0];
  return repeat ? { card: repeat.card, isNew: false } : null;
}

/** Jamais vue avant l'autre, puis la plus ancienne révision d'abord. */
function compareLastReview(a: CardProgress, b: CardProgress): number {
  if (a.lastReviewedAt === b.lastReviewedAt) {
    return 0;
  }
  if (a.lastReviewedAt === undefined) {
    return -1;
  }
  if (b.lastReviewedAt === undefined) {
    return 1;
  }
  return a.lastReviewedAt < b.lastReviewedAt ? -1 : 1;
}

/**
 * Prochain retour d'une carte en apprentissage qui attend son écart, pour dire
 * « une carte revient dans 2 min » plutôt que « rien à réviser ».
 */
export function nextReadyAt(
  deck: Deck,
  progress: DeckProgress,
  { today, now }: { today: Day; now: string },
): string | null {
  const waiting = deck.cards.flatMap((card) => {
    const state = progress[card.id];
    return state?.readyAt && isDue(state, today) && !isReady(state, now) ? [state.readyAt] : [];
  });
  return waiting.sort()[0] ?? null;
}

/**
 * Révision libre, une fois le programme du jour terminé : les cartes déjà vues,
 * les plus fragiles d'abord. Elle ne touche pas aux boîtes. `practiced` liste,
 * dans l'ordre, les cartes revues pendant cette révision : on fait le tour de
 * toutes les cartes, puis un nouveau tour commence, sans jamais redonner deux
 * fois de suite la même carte.
 */
export function practiceCard(
  deck: Deck,
  progress: DeckProgress,
  practiced: readonly string[],
): Card | null {
  const seen = deck.cards
    .map((card, order) => ({ card, order, state: progress[card.id] }))
    .filter(
      (item): item is { card: Card; order: number; state: CardProgress } => item.state !== undefined,
    )
    .sort(
      (a, b) =>
        a.state.box - b.state.box || compareLastReview(a.state, b.state) || a.order - b.order,
    );

  if (seen.length === 0) {
    return null;
  }

  // Seules comptent les cartes revues depuis le début du tour en cours.
  const seenIds = new Set(seen.map((item) => item.card.id));
  const relevant = practiced.filter((id) => seenIds.has(id));
  const round = new Set(relevant.slice(relevant.length - (relevant.length % seen.length)));
  const last = relevant.at(-1);

  const pick =
    seen.find((item) => !round.has(item.card.id) && item.card.id !== last) ??
    seen.find((item) => !round.has(item.card.id)) ??
    seen[0];
  return pick?.card ?? null;
}

/** Nombre de cartes découvertes ce jour-là. */
export function introducedOn(progress: DeckProgress, day: Day): number {
  return Object.values(progress).filter((state) => state.introducedOn === day).length;
}

export interface DeckStats {
  total: number;
  /** Cartes déjà vues au moins une fois. */
  seen: number;
  mastered: number;
  due: number;
  /** Cartes par boîte, maîtrisées comprises en boîte 5. */
  boxes: Record<Box, number>;
}

/**
 * Chiffres de progression d'un deck. Seules les cartes encore présentes dans le
 * deck comptent : une carte retirée à la réimportation ne fausse pas le total.
 */
export function deckStats(deck: Deck, progress: DeckProgress, today: Day): DeckStats {
  const stats: DeckStats = {
    total: deck.cards.length,
    seen: 0,
    mastered: 0,
    due: 0,
    boxes: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  };

  for (const card of deck.cards) {
    const state = progress[card.id];
    if (!state) {
      continue;
    }

    stats.seen += 1;
    stats.boxes[state.box] += 1;
    if (state.mastered) {
      stats.mastered += 1;
    }
    if (isDue(state, today)) {
      stats.due += 1;
    }
  }

  return stats;
}
