"use client";

import { Sheet } from "@/components/Sheet";
import { WEEKDAYS } from "@/data/weekdays";
import { dayIndex, moveWorkout } from "@/lib/week-shift";
import type { Program, WeekdayId } from "@/lib/types";

export interface ShiftTarget {
  day: WeekdayId;
  workoutId: string;
}

interface ShiftSheetProps {
  program: Program;
  /** Jours de la semaine en cours, décalages déjà appliqués. */
  days: Record<WeekdayId, string[]>;
  target: ShiftTarget | null;
  today: WeekdayId;
  onShift: (to: WeekdayId) => void;
  onSkip: () => void;
  onClose: () => void;
}

function lower(day: WeekdayId): string {
  return WEEKDAYS.find((weekday) => weekday.id === day)!.label.toLowerCase();
}

/** Le jour lu comme on le dirait : aujourd'hui et demain parlent mieux qu'un nom. */
function relativeLabel(day: WeekdayId, today: WeekdayId): string | null {
  const offset = dayIndex(day) - dayIndex(today);
  return offset === 0 ? "Aujourd'hui" : offset === 1 ? "Demain" : null;
}

/**
 * Choix du nouveau jour d'une séance, pour cette semaine seulement. Chaque jour
 * annonce ce que le déplacement bousculerait, pour décider en un coup d'œil.
 */
export function ShiftSheet({
  program,
  days,
  target,
  today,
  onShift,
  onSkip,
  onClose,
}: ShiftSheetProps) {
  const nameOf = (id: string) =>
    program.workouts.find((workout) => workout.id === id)?.name ?? "Séance";

  const workoutName = target ? nameOf(target.workoutId) : "";
  // On ne s'entraîne pas dans le passé : seuls aujourd'hui et la suite comptent.
  const candidates = target
    ? WEEKDAYS.filter((weekday) => dayIndex(weekday.id) >= dayIndex(today)).filter(
        (weekday) => weekday.id !== target.day,
      )
    : [];
  // Le premier jour libre après la séance prévue : c'est le choix qui ne
  // dérange rien, on le met en avant.
  const suggested = candidates.find(
    (weekday) =>
      days[weekday.id].length === 0 && target && dayIndex(weekday.id) > dayIndex(target.day),
  )?.id;

  return (
    <Sheet open={target !== null} title={`Décaler ${workoutName}`} onClose={onClose}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-ink">Décaler « {workoutName} »</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Prévue {target ? lower(target.day) : ""}. Pour cette semaine seulement : ton
            programme ne change pas.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded-pill border border-line px-3 py-1.5 text-xs font-semibold text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
        >
          Fermer
        </button>
      </div>

      {candidates.length > 0 ? (
        <ul className="mt-5 flex flex-col gap-2">
          {target
            ? candidates.map((weekday) => {
                const occupants = days[weekday.id];
                const outcome = moveWorkout(days, target.day, weekday.id, target.workoutId);
                const relative = relativeLabel(weekday.id, today);
                const isSuggested = weekday.id === suggested;

                const consequence =
                  occupants.length === 0
                    ? "Jour libre"
                    : [
                        ...outcome.pushed.map(
                          (move) => `${nameOf(move.workoutId)} → ${lower(move.to)}`,
                        ),
                        ...outcome.dropped.map((id) => `${nameOf(id)} sort de la semaine`),
                      ].join(" · ");

                return (
                  <li key={weekday.id}>
                    <button
                      type="button"
                      onClick={() => onShift(weekday.id)}
                      className={`flex w-full items-center gap-3 rounded-card border px-4 py-3 text-left transition-colors ${
                        isSuggested
                          ? "border-accent/60 bg-accent-soft hover:border-accent"
                          : "border-line bg-surface-raised hover:border-accent/40"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`flex size-9 shrink-0 items-center justify-center rounded-pill text-sm font-bold ${
                          isSuggested ? "bg-accent text-accent-ink" : "bg-surface-hover text-ink"
                        }`}
                      >
                        {weekday.letter}
                      </span>

                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex items-baseline gap-2 text-sm font-semibold text-ink">
                          {weekday.label}
                          {relative ? (
                            <span className="text-xs font-medium text-ink-faint">{relative}</span>
                          ) : null}
                        </span>
                        <span
                          className={`truncate text-xs ${
                            outcome.dropped.length > 0 ? "text-negative" : "text-ink-faint"
                          }`}
                        >
                          {occupants.length > 0
                            ? `${occupants.map(nameOf).join(" + ")} · ${consequence}`
                            : consequence}
                        </span>
                      </span>

                      {isSuggested ? (
                        <span className="shrink-0 rounded-pill bg-accent px-2 py-0.5 text-xs font-bold text-accent-ink">
                          Conseillé
                        </span>
                      ) : (
                        <span aria-hidden="true" className="shrink-0 text-ink-faint">
                          ›
                        </span>
                      )}
                    </button>
                  </li>
                );
              })
            : null}
        </ul>
      ) : (
        <p className="mt-5 rounded-card border border-dashed border-line px-4 py-6 text-center text-sm text-ink-muted">
          Plus aucun jour disponible cette semaine.
        </p>
      )}

      <p className="mt-4 text-xs text-ink-faint">
        Un jour déjà pris fait glisser sa séance au lendemain, jusqu&apos;au premier jour libre.
      </p>

      <button
        type="button"
        onClick={onSkip}
        className="mt-4 w-full rounded-card border border-line py-2.5 text-sm font-semibold text-ink-muted transition-colors hover:border-negative/40 hover:text-negative"
      >
        Sauter cette séance cette semaine
      </button>
    </Sheet>
  );
}
