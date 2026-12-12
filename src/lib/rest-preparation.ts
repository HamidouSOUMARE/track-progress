import { formatWithUnit } from "@/lib/format";
import { entrySeries, lastPerformance, targetSets } from "@/lib/session";
import type { Exercise, Tracking } from "@/lib/types";

/**
 * Ce qu'on relit juste avant de reprendre : voir sa performance précédente et
 * une consigne de technique aide à mieux réussir la série qui arrive.
 */
export interface RestPreparation {
  exerciseName: string;
  /** Numéro de la série qui arrive. */
  setNumber: number;
  targetSets: number;
  /** Répétitions visées (« 8-10 »), quand l'exercice en a. */
  targetReps: string | null;
  /** La même série à la dernière séance (« 60 kg × 8 »). */
  previous: string | null;
  /** La note libre de l'exercice : réglages, consigne de technique. */
  cue: string | null;
}

export function buildRestPreparation(
  exercise: Exercise,
  setNumber: number,
  tracking: Tracking | undefined,
  now: Date,
): RestPreparation {
  const sets = targetSets(exercise);
  const last = lastPerformance(tracking, now);
  const lastSeries = last ? entrySeries(last) : [];
  // La série de même rang si elle existe, sinon la dernière faite ce jour-là.
  const same = lastSeries[setNumber - 1] ?? lastSeries.at(-1);

  return {
    exerciseName: exercise.name,
    setNumber,
    targetSets: sets,
    targetReps: formatTargetReps(exercise),
    previous: same ? `${formatWithUnit(same.value, exercise.unit)} × ${same.reps}` : null,
    cue: exercise.note?.trim() || null,
  };
}

function formatTargetReps({ targetRepsMin: min, targetRepsMax: max }: Exercise): string | null {
  if (min && max && min !== max) {
    return `${min}-${max}`;
  }
  const single = max ?? min;
  return single ? String(single) : null;
}
