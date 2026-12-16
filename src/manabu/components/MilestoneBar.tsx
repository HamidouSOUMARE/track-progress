"use client";

import { motion } from "motion/react";
import type { Milestone } from "@/manabu/engine";

interface MilestoneBarProps {
  milestone: Milestone;
  /** Version réduite, pour l'écran de repos et la carte résumé. */
  compact?: boolean;
}

/** « Paquet 2 · 12 / 20 » : le prochain objectif, toujours à portée. */
export function milestoneLabel(milestone: Milestone): string {
  return milestone.complete
    ? "Deck terminé"
    : `Paquet ${milestone.index} · ${milestone.done} / ${milestone.size}`;
}

export function MilestoneBar({ milestone, compact = false }: MilestoneBarProps) {
  const ratio = milestone.size > 0 ? milestone.done / milestone.size : 0;

  return (
    // Des span plutôt que des div : la barre se pose aussi dans un bouton.
    <span className="flex flex-col gap-1.5">
      <span className="flex items-baseline justify-between gap-3">
        <span className={`font-bold text-ink ${compact ? "text-sm" : "text-lg"}`}>
          {milestoneLabel(milestone)}
        </span>
        {!compact && !milestone.complete ? (
          <span className="text-xs text-ink-faint">
            sur {milestone.count} paquet{milestone.count > 1 ? "s" : ""}
          </span>
        ) : null}
      </span>
      <span
        role="progressbar"
        aria-label={`Paquet ${milestone.index}`}
        aria-valuemin={0}
        aria-valuemax={milestone.size}
        aria-valuenow={milestone.done}
        className={`block overflow-hidden rounded-pill bg-line ${compact ? "h-1.5" : "h-2.5"}`}
      >
        <motion.span
          className="block h-full rounded-pill bg-accent"
          initial={false}
          animate={{ width: `${ratio * 100}%` }}
          transition={{ type: "spring", stiffness: 260, damping: 32 }}
        />
      </span>
    </span>
  );
}
