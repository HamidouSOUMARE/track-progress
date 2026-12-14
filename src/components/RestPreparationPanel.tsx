"use client";

import { motion, useReducedMotion } from "motion/react";
import type { RestPreparation } from "@/lib/rest-preparation";

interface RestPreparationPanelProps {
  preparation: RestPreparation | undefined;
}

/**
 * Les dernières secondes du repos : plus de carte, on se concentre sur la série
 * qui arrive, sa cible, ce qu'on a fait la dernière fois et sa consigne.
 */
export function RestPreparationPanel({ preparation }: RestPreparationPanelProps) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.section
      aria-label="Préparation de la série"
      initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="my-auto flex w-full flex-col gap-4 rounded-card border border-accent/40 bg-accent-soft p-5"
    >
      <span className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">
        Prépare ta série
      </span>

      {preparation ? (
        <>
          <div className="flex flex-col gap-1">
            <span className="text-xl font-bold text-balance text-ink">
              Série {preparation.setNumber} sur {preparation.targetSets}
            </span>
            <span className="text-sm text-ink-muted">{preparation.exerciseName}</span>
          </div>

          <dl className="grid grid-cols-2 gap-3">
            {preparation.targetReps ? (
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs text-ink-faint">Objectif</dt>
                <dd className="tabular text-lg font-bold text-ink">
                  {preparation.targetReps} reps
                </dd>
              </div>
            ) : null}
            {preparation.previous ? (
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs text-ink-faint">La dernière fois</dt>
                <dd className="tabular text-lg font-bold text-ink">{preparation.previous}</dd>
              </div>
            ) : null}
          </dl>

          {preparation.cue ? (
            <p className="border-l-2 border-accent pl-3 text-sm leading-relaxed text-ink">
              {preparation.cue}
            </p>
          ) : null}
        </>
      ) : (
        <span className="text-xl font-bold text-ink">Concentre-toi, ça repart</span>
      )}
    </motion.section>
  );
}
