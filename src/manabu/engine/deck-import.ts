import type { ManabuSnapshot } from "./snapshot";
import type { Deck } from "./types";
import { parseDeck, type DeckParseResult } from "./validate";

/** Au-delà, ce n'est plus un deck de révision : on refuse avant de lire. */
export const MAX_DECK_TEXT_LENGTH = 2_000_000;

// Une IA entoure souvent sa réponse d'un bloc de code Markdown : on l'enlève.
const CODE_FENCE = /^```[a-z]*\s*\n?([\s\S]*?)\n?```$/i;

/**
 * Lit un deck collé ou chargé depuis un fichier. `reservedIds` liste les decks
 * livrés avec l'app : un deck importé ne peut pas prendre leur place.
 */
export function readDeckText(text: string, reservedIds: readonly string[]): DeckParseResult {
  if (text.length > MAX_DECK_TEXT_LENGTH) {
    return { ok: false, errors: ["Ce texte est trop long pour un deck (2 Mo au plus)."] };
  }

  const trimmed = text.trim();
  if (trimmed === "") {
    return { ok: false, errors: ["Colle le JSON du deck ou choisis un fichier."] };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(trimmed.replace(CODE_FENCE, "$1"));
  } catch {
    return {
      ok: false,
      errors: [
        "Ce n'est pas du JSON valide. Vérifie que tout le texte a été copié, du premier { au dernier }.",
      ],
    };
  }

  const result = parseDeck(raw);
  if (result.ok && reservedIds.includes(result.deck.id)) {
    return {
      ok: false,
      errors: [
        `L'identifiant "${result.deck.id}" est celui d'un deck livré avec l'app : choisis-en un autre.`,
      ],
    };
  }
  return result;
}

export interface DeckDiff {
  /** Cartes absentes de la version précédente. */
  added: number;
  /** Cartes retirées : leur progression est gardée mais ne compte plus. */
  removed: number;
  /** Cartes gardées, progression comprise. */
  kept: number;
}

/** Ce que change la nouvelle version d'un deck, carte par carte (par identifiant). */
export function diffDeck(previous: Deck, next: Deck): DeckDiff {
  const before = new Set(previous.cards.map((card) => card.id));
  const after = new Set(next.cards.map((card) => card.id));
  const kept = [...after].filter((id) => before.has(id)).length;

  return { added: after.size - kept, removed: before.size - kept, kept };
}

/**
 * Ajoute un deck importé, ou remplace la version du même identifiant. La
 * progression est rangée à part : elle survit à la mise à jour.
 */
export function upsertDeck(snapshot: ManabuSnapshot, deck: Deck): ManabuSnapshot {
  const index = snapshot.decks.findIndex((existing) => existing.id === deck.id);
  const decks =
    index === -1
      ? [...snapshot.decks, deck]
      : snapshot.decks.map((existing, position) => (position === index ? deck : existing));

  return { ...snapshot, decks };
}

/**
 * Retire un deck importé. Sa progression et son historique restent : le
 * réimporter reprend là où on en était. Si c'était le deck actif, on revient à
 * `fallbackDeckId`.
 */
export function removeDeck(
  snapshot: ManabuSnapshot,
  deckId: string,
  fallbackDeckId: string | null,
): ManabuSnapshot {
  return {
    ...snapshot,
    decks: snapshot.decks.filter((deck) => deck.id !== deckId),
    activeDeckId: snapshot.activeDeckId === deckId ? fallbackDeckId : snapshot.activeDeckId,
  };
}
