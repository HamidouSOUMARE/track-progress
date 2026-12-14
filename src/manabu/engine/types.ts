/**
 * Moteur d'apprentissage Manabu. Ce dossier n'importe ni React, ni Next, ni le
 * reste de Track Progress : il doit pouvoir être extrait tel quel dans une app
 * autonome.
 */

/** Version du format des decks importés et exportés. */
export const DECK_FORMAT_VERSION = 1;

/** Carte recto/verso : on cherche la réponse, puis on retourne la carte. */
export interface FlashCard {
  id: string;
  kind: "flashcard";
  front: string;
  back: string;
  note?: string;
}

/** Carte QCM : une question, des choix, une seule bonne réponse. */
export interface McqCard {
  id: string;
  kind: "mcq";
  question: string;
  choices: string[];
  answerIndex: number;
  note?: string;
}

export type Card = FlashCard | McqCard;

export interface Deck {
  formatVersion: typeof DECK_FORMAT_VERSION;
  id: string;
  title: string;
  description?: string;
  /** Référence du contenu, pour pouvoir le vérifier. */
  source?: string;
  cards: Card[];
}

export type Box = 1 | 2 | 3 | 4 | 5;

/** Jour local au format AAAA-MM-JJ. */
export type Day = string;

/**
 * État d'apprentissage d'une carte, stocké à part du deck : réimporter un deck
 * ne remet pas la progression à zéro.
 */
export interface CardProgress {
  deckId: string;
  cardId: string;
  box: Box;
  /** Jour à partir duquel la carte est à réviser. */
  dueOn: Day;
  /** Jour où la carte a été vue pour la première fois. */
  introducedOn: Day;
  reviews: number;
  /** Nombre de retours en boîte 1. */
  lapses: number;
  /** Bonne réponse en boîte 5, sans erreur depuis. */
  mastered: boolean;
  /** Première fois que la carte a été maîtrisée (horodatage ISO). */
  masteredAt?: string;
  /** Dernière révision (horodatage ISO). */
  lastReviewedAt?: string;
  /** Bonnes réponses d'affilée en boîte 1, avant de passer en boîte 2. */
  learningStep?: number;
  /** En apprentissage, la carte ne revient pas avant cet instant (horodatage ISO). */
  readyAt?: string;
}

/**
 * Une révision. L'historique complet est conservé : il nourrit les preuves de
 * progression et permettra un jour de passer à FSRS.
 */
export interface Review {
  deckId: string;
  cardId: string;
  /** Horodatage ISO. */
  at: string;
  correct: boolean;
  /** Temps passé sur la carte. */
  durationMs: number;
}
