import { create } from "zustand";
import type { Day } from "@/manabu/engine";

/**
 * Choix faits pendant la séance du jour, une fois le programme terminé :
 * quelques nouvelles cartes en plus, ou la révision libre. Rien n'est stocké :
 * le lendemain, tout repart du programme normal.
 */
interface RestSessionState {
  day: Day | null;
  /** Nouvelles cartes ajoutées au quota du jour. */
  bonusNew: number;
  practicing: boolean;
  /** Cartes déjà revues pendant la révision libre. */
  practiced: string[];
  addNewCards: (day: Day, count: number) => void;
  startPractice: (day: Day) => void;
  markPracticed: (day: Day, cardId: string) => void;
}

const FRESH = { bonusNew: 0, practicing: false, practiced: [] as string[] };

/** Les choix d'un autre jour ne comptent plus. */
function today(state: RestSessionState, day: Day) {
  return state.day === day ? state : { ...FRESH, day };
}

export const useRestSession = create<RestSessionState>()((set) => ({
  day: null,
  ...FRESH,

  addNewCards: (day, count) =>
    set((state) => {
      const current = today(state, day);
      return { ...current, bonusNew: current.bonusNew + count, practicing: false };
    }),

  startPractice: (day) =>
    set((state) => ({ ...today(state, day), practicing: true, practiced: [] })),

  markPracticed: (day, cardId) =>
    set((state) => {
      const current = today(state, day);
      return { ...current, practiced: [...current.practiced, cardId] };
    }),
}));
