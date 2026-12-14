import { isDay, toDay } from "./day";
import { introduce, schedule } from "./leitner";
import { DEFAULT_NEW_PER_DAY } from "./queue";
import type { Box, CardProgress, Deck, Review } from "./types";
import { parseDeck } from "./validate";

/** Version du format des données Manabu, stockées et exportées. */
export const SNAPSHOT_VERSION = 1;
export const MIN_NEW_PER_DAY = 1;
export const MAX_NEW_PER_DAY = 50;
/** Une carte laissée ouverte plus longtemps ne dit rien du temps passé à apprendre. */
export const MAX_REVIEW_DURATION_MS = 10 * 60 * 1000;

export interface ManabuSettings {
  /** Cartes proposées pendant les repos ; désactivable sans rien perdre. */
  enabled: boolean;
  newPerDay: number;
}

/** Toutes les données Manabu : ce qui est stocké, exporté et réimporté. */
export interface ManabuSnapshot {
  version: typeof SNAPSHOT_VERSION;
  activeDeckId: string | null;
  settings: ManabuSettings;
  /** Decks importés par l'utilisateur ; les decks livrés avec l'app n'y figurent pas. */
  decks: Deck[];
  /** Progression par deck, puis par carte. */
  progress: Record<string, Record<string, CardProgress>>;
  /** Historique complet des révisions, dans l'ordre où elles ont eu lieu. */
  reviews: Review[];
}

export function emptySnapshot(activeDeckId: string | null = null): ManabuSnapshot {
  return {
    version: SNAPSHOT_VERSION,
    activeDeckId,
    settings: { enabled: true, newPerDay: DEFAULT_NEW_PER_DAY },
    decks: [],
    progress: {},
    reviews: [],
  };
}

export interface ReviewInput {
  deckId: string;
  cardId: string;
  correct: boolean;
  durationMs: number;
  now: Date;
}

/** Enregistre une réponse : la carte change de boîte et la révision rejoint l'historique. */
export function recordReview(snapshot: ManabuSnapshot, input: ReviewInput): ManabuSnapshot {
  const today = toDay(input.now);
  const at = input.now.toISOString();
  const deckProgress = snapshot.progress[input.deckId] ?? {};
  const current = deckProgress[input.cardId] ?? introduce(input.deckId, input.cardId, today);

  return {
    ...snapshot,
    progress: {
      ...snapshot.progress,
      [input.deckId]: {
        ...deckProgress,
        [input.cardId]: schedule(current, input.correct, { today, at }),
      },
    },
    reviews: [
      ...snapshot.reviews,
      {
        deckId: input.deckId,
        cardId: input.cardId,
        at,
        correct: input.correct,
        durationMs: clampDuration(input.durationMs),
      },
    ],
  };
}

/**
 * Fusionne une sauvegarde importée avec les données locales, sans rien
 * supprimer : pour chaque carte, l'état le plus récemment révisé l'emporte, les
 * historiques s'additionnent sans doublon, et un deck déjà présent reste tel quel.
 */
export function mergeSnapshots(local: ManabuSnapshot, incoming: ManabuSnapshot): ManabuSnapshot {
  const progress: ManabuSnapshot["progress"] = { ...local.progress };
  for (const [deckId, cards] of Object.entries(incoming.progress)) {
    const merged = { ...progress[deckId] };
    for (const [cardId, state] of Object.entries(cards)) {
      const existing = merged[cardId];
      merged[cardId] = existing && !isMoreRecent(state, existing) ? existing : state;
    }
    progress[deckId] = merged;
  }

  const seen = new Set(local.reviews.map(reviewKey));
  const reviews = [
    ...local.reviews,
    ...incoming.reviews.filter((review) => !seen.has(reviewKey(review))),
  ].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));

  const deckIds = new Set(local.decks.map((deck) => deck.id));

  return {
    ...local,
    activeDeckId: local.activeDeckId ?? incoming.activeDeckId,
    decks: [...local.decks, ...incoming.decks.filter((deck) => !deckIds.has(deck.id))],
    progress,
    reviews,
  };
}

function isMoreRecent(candidate: CardProgress, existing: CardProgress): boolean {
  return (candidate.lastReviewedAt ?? "") > (existing.lastReviewedAt ?? "");
}

function reviewKey(review: Review): string {
  return `${review.deckId}|${review.cardId}|${review.at}`;
}

/**
 * Nettoie des données venues du stockage ou d'un fichier. Comme pour le reste
 * de Track Progress, une entrée abîmée est écartée plutôt que de faire échouer
 * toute la restauration. Renvoie `null` si ce n'est pas du tout une sauvegarde Manabu.
 */
export function sanitizeSnapshot(raw: unknown): ManabuSnapshot | null {
  if (!isRecord(raw) || raw.version !== SNAPSHOT_VERSION) {
    return null;
  }

  const settings = isRecord(raw.settings) ? raw.settings : {};
  const decks = Array.isArray(raw.decks)
    ? raw.decks.flatMap((deck: unknown) => {
        const result = parseDeck(deck);
        return result.ok ? [result.deck] : [];
      })
    : [];

  return {
    version: SNAPSHOT_VERSION,
    activeDeckId: typeof raw.activeDeckId === "string" ? raw.activeDeckId : null,
    settings: {
      enabled: typeof settings.enabled === "boolean" ? settings.enabled : true,
      newPerDay: clampNewPerDay(settings.newPerDay),
    },
    decks: uniqueById(decks),
    progress: sanitizeProgress(raw.progress),
    reviews: Array.isArray(raw.reviews) ? raw.reviews.flatMap(sanitizeReview) : [],
  };
}

export function clampNewPerDay(raw: unknown): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    return DEFAULT_NEW_PER_DAY;
  }
  return Math.min(MAX_NEW_PER_DAY, Math.max(MIN_NEW_PER_DAY, Math.round(raw)));
}

function clampDuration(ms: number): number {
  if (!Number.isFinite(ms)) {
    return 0;
  }
  return Math.min(MAX_REVIEW_DURATION_MS, Math.max(0, Math.round(ms)));
}

function sanitizeProgress(raw: unknown): ManabuSnapshot["progress"] {
  if (!isRecord(raw)) {
    return {};
  }

  const progress: ManabuSnapshot["progress"] = {};
  for (const [deckId, cards] of Object.entries(raw)) {
    if (!isRecord(cards)) {
      continue;
    }

    const clean: Record<string, CardProgress> = {};
    for (const [cardId, state] of Object.entries(cards)) {
      const card = sanitizeCardProgress(state, deckId, cardId);
      if (card) {
        clean[cardId] = card;
      }
    }
    progress[deckId] = clean;
  }
  return progress;
}

function sanitizeCardProgress(raw: unknown, deckId: string, cardId: string): CardProgress | null {
  if (
    !isRecord(raw) ||
    raw.deckId !== deckId ||
    raw.cardId !== cardId ||
    !isBox(raw.box) ||
    !isDayString(raw.dueOn) ||
    !isDayString(raw.introducedOn) ||
    !isCount(raw.reviews) ||
    !isCount(raw.lapses) ||
    typeof raw.mastered !== "boolean"
  ) {
    return null;
  }

  const card: CardProgress = {
    deckId,
    cardId,
    box: raw.box,
    dueOn: raw.dueOn,
    introducedOn: raw.introducedOn,
    reviews: raw.reviews,
    lapses: raw.lapses,
    mastered: raw.mastered,
  };
  if (isTimestamp(raw.masteredAt)) {
    card.masteredAt = raw.masteredAt;
  }
  if (isTimestamp(raw.lastReviewedAt)) {
    card.lastReviewedAt = raw.lastReviewedAt;
  }
  if (isCount(raw.learningStep) && raw.learningStep > 0) {
    card.learningStep = raw.learningStep;
  }
  if (isTimestamp(raw.readyAt)) {
    card.readyAt = raw.readyAt;
  }
  return card;
}

function sanitizeReview(raw: unknown): Review[] {
  if (
    !isRecord(raw) ||
    typeof raw.deckId !== "string" ||
    typeof raw.cardId !== "string" ||
    !isTimestamp(raw.at) ||
    typeof raw.correct !== "boolean" ||
    typeof raw.durationMs !== "number"
  ) {
    return [];
  }

  return [
    {
      deckId: raw.deckId,
      cardId: raw.cardId,
      at: raw.at,
      correct: raw.correct,
      durationMs: clampDuration(raw.durationMs),
    },
  ];
}

function uniqueById(decks: Deck[]): Deck[] {
  const seen = new Set<string>();
  return decks.filter((deck) => {
    if (seen.has(deck.id)) {
      return false;
    }
    seen.add(deck.id);
    return true;
  });
}

function isBox(value: unknown): value is Box {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5;
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isDayString(value: unknown): value is string {
  return typeof value === "string" && isDay(value);
}

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
