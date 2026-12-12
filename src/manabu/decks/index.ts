import { parseDeck, type Deck } from "@/manabu/engine";
import radicals from "./zh-radicaux-kangxi.json";

function builtIn(raw: unknown): Deck {
  const result = parseDeck(raw);
  if (!result.ok) {
    // Un deck livré avec l'app est vérifié par les tests : on ne l'atteint qu'en cas de régression.
    throw new Error(`Deck intégré invalide : ${result.errors.join(" ")}`);
  }
  return result.deck;
}

/** Decks livrés avec l'app, toujours disponibles, jamais stockés ni exportés. */
export const BUILT_IN_DECKS: readonly Deck[] = [builtIn(radicals)];

/** Le deck proposé tant que l'utilisateur n'en a pas choisi un autre. */
export const DEFAULT_DECK_ID = "zh-radicaux-kangxi";

/** Retrouve un deck, intégré ou importé ; un deck importé ne remplace pas un deck intégré. */
export function findDeck(id: string | null, imported: readonly Deck[]): Deck | null {
  if (id === null) {
    return null;
  }
  return (
    BUILT_IN_DECKS.find((deck) => deck.id === id) ??
    imported.find((deck) => deck.id === id) ??
    null
  );
}
