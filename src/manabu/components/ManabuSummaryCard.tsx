"use client";

import { useState } from "react";
import { ManabuSheet } from "./ManabuSheet";
import { MilestoneBar } from "./MilestoneBar";
import { useManabuSummary } from "./use-manabu-summary";

/**
 * Résumé de l'apprentissage, posé dans la vue Séance et la bibliothèque : le
 * paquet en cours et le bilan du jour. Il ouvre la feuille Manabu.
 */
export function ManabuSummaryCard() {
  const summary = useManabuSummary();
  const [open, setOpen] = useState(false);

  if (!summary) {
    return null;
  }

  const { today, progress } = summary;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full flex-col gap-3 rounded-card border border-line bg-surface px-4 py-3 text-left transition-colors hover:border-ink-faint/40 hover:bg-surface-raised"
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate text-xs font-semibold tracking-[0.2em] text-ink-faint uppercase">
            Manabu · {summary.deck.title}
          </span>
          <span className="shrink-0 text-xs font-semibold text-accent">Voir</span>
        </span>
        <MilestoneBar milestone={progress.milestone} compact />
        <span className="text-xs text-ink-faint">
          {today.reviews > 0
            ? `Aujourd'hui pendant tes repos : ${today.reviews} révision${today.reviews > 1 ? "s" : ""}, ${today.minutes} min · ${progress.learned} apprises sur ${progress.total}`
            : `${progress.learned} cartes apprises sur ${progress.total} · les cartes arrivent pendant tes repos`}
        </span>
      </button>

      <ManabuSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}
