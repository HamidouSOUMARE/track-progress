import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { DEFAULT_DECK_ID } from "@/manabu/decks";
import {
  SNAPSHOT_VERSION,
  clampNewPerDay,
  emptySnapshot,
  mergeSnapshots,
  recordReview,
  removeDeck,
  sanitizeSnapshot,
  upsertDeck,
  type Deck,
  type ManabuSnapshot,
  type ReviewInput,
} from "@/manabu/engine";

/** Clé distincte de celle de Track Progress : les deux formats évoluent séparément. */
export const MANABU_STORAGE_KEY = "manabu";

interface ManabuActions {
  /** Enregistre une réponse à une carte. */
  review: (input: ReviewInput) => void;
  setActiveDeck: (deckId: string) => void;
  setEnabled: (enabled: boolean) => void;
  setNewPerDay: (count: number) => void;
  /** Ajoute un deck importé (ou sa nouvelle version) et le rend actif. */
  importDeck: (deck: Deck) => void;
  /** Retire un deck importé ; sa progression est gardée pour une réimportation. */
  removeDeck: (deckId: string) => void;
  /** Restauration à l'identique depuis une sauvegarde. */
  replaceManabu: (snapshot: ManabuSnapshot) => void;
  /** Fusion avec une sauvegarde, sans rien supprimer. */
  mergeManabu: (snapshot: ManabuSnapshot) => void;
}

export type ManabuState = ManabuSnapshot & ManabuActions;

export const useManabuStore = create<ManabuState>()(
  persist(
    (set) => ({
      ...emptySnapshot(DEFAULT_DECK_ID),

      review: (input) => set((state) => recordReview(pickSnapshot(state), input)),

      setActiveDeck: (deckId) => set({ activeDeckId: deckId }),

      setEnabled: (enabled) => set((state) => ({ settings: { ...state.settings, enabled } })),

      setNewPerDay: (count) =>
        set((state) => ({ settings: { ...state.settings, newPerDay: clampNewPerDay(count) } })),

      importDeck: (deck) =>
        set((state) => ({ ...upsertDeck(pickSnapshot(state), deck), activeDeckId: deck.id })),

      removeDeck: (deckId) =>
        set((state) => removeDeck(pickSnapshot(state), deckId, DEFAULT_DECK_ID)),

      replaceManabu: (snapshot) => set(snapshot),

      mergeManabu: (snapshot) => set((state) => mergeSnapshots(pickSnapshot(state), snapshot)),
    }),
    {
      name: MANABU_STORAGE_KEY,
      version: SNAPSHOT_VERSION,
      storage: createJSONStorage(() => localStorage),
      partialize: (state: ManabuState): ManabuSnapshot => pickSnapshot(state),
      // Des données abîmées ne doivent jamais empêcher l'app de démarrer.
      merge: (persisted: unknown, current: ManabuState): ManabuState => ({
        ...current,
        ...(sanitizeSnapshot(persisted) ?? emptySnapshot(DEFAULT_DECK_ID)),
      }),
    },
  ),
);

/** Les seules données à stocker et exporter, sans les actions. */
export function pickSnapshot(state: ManabuSnapshot): ManabuSnapshot {
  return {
    version: state.version,
    activeDeckId: state.activeDeckId,
    settings: state.settings,
    decks: state.decks,
    progress: state.progress,
    reviews: state.reviews,
  };
}
