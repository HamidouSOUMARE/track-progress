import { WEEKDAYS, localStamp } from "@/data/weekdays";
import { isDoneOn } from "@/lib/session";
import type { Exercise, Program, Tracking, WeekdayId } from "@/lib/types";

type Week = Record<WeekdayId, string[]>;

/**
 * Ajustements de la semaine en cours : une séance ratée se décale sans toucher
 * au programme. La semaine suivante, tout revient au plan habituel.
 */
export interface WeekPlan {
  /** Lundi de la semaine concernée, en repère de journée locale. */
  week: string;
  programId: string;
  days: Week;
}

/** Où atterrit une séance déplacée, et ce que ça bouscule derrière elle. */
export interface ShiftOutcome {
  days: Week;
  /** Séances poussées plus loin pour faire de la place, jour d'arrivée compris. */
  pushed: { workoutId: string; to: WeekdayId }[];
  /** Séances poussées au-delà du dimanche : elles sautent pour cette semaine. */
  dropped: string[];
}

export function dayIndex(day: WeekdayId): number {
  return WEEKDAYS.findIndex((weekday) => weekday.id === day);
}

/** Date du jour donné dans la semaine de `now`, semaine commençant le lundi. */
export function dateOfWeekday(day: WeekdayId, now = new Date()): Date {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const offset = dayIndex(day) - (now.getDay() + 6) % 7;
  date.setDate(date.getDate() + offset);
  return date;
}

export function weekStamp(now = new Date()): string {
  return localStamp(dateOfWeekday("lundi", now));
}

function copyWeek(days: Week): Week {
  return WEEKDAYS.reduce((week, day) => ({ ...week, [day.id]: [...days[day.id]] }), {} as Week);
}

/** Le plan ne vaut que pour sa semaine et son programme ; sinon c'est le programme qui parle. */
export function isPlanCurrent(
  plan: WeekPlan | null | undefined,
  program: Program,
  now = new Date(),
): plan is WeekPlan {
  return plan?.programId === program.id && plan.week === weekStamp(now);
}

/** Les jours tels qu'ils se présentent cette semaine, décalages compris. */
export function effectiveDays(
  program: Program,
  plan: WeekPlan | null | undefined,
  now = new Date(),
): Week {
  if (!isPlanCurrent(plan, program, now)) {
    return program.days;
  }

  // Une séance supprimée du programme entre-temps ne doit pas survivre ici.
  const known = new Set(program.workouts.map((workout) => workout.id));
  return WEEKDAYS.reduce(
    (week, day) => ({
      ...week,
      [day.id]: (plan.days[day.id] ?? []).filter((id) => known.has(id)),
    }),
    {} as Week,
  );
}

/** Jours dont le contenu diffère du programme habituel. */
export function shiftedDays(program: Program, days: Week): Set<WeekdayId> {
  return new Set(
    WEEKDAYS.filter(
      (day) => days[day.id].join("|") !== program.days[day.id].join("|"),
    ).map((day) => day.id),
  );
}

/**
 * Déplace une séance vers un autre jour. Si la place est prise, la séance qui
 * l'occupait glisse au jour suivant, et ainsi de suite jusqu'au premier jour
 * libre : rien n'est écrasé, et l'ordre de la semaine est conservé.
 */
export function moveWorkout(
  source: Week,
  from: WeekdayId,
  to: WeekdayId,
  workoutId: string,
): ShiftOutcome {
  const days = copyWeek(source);
  const pushed: ShiftOutcome["pushed"] = [];

  if (from === to || !days[from].includes(workoutId)) {
    return { days, pushed, dropped: [] };
  }

  days[from] = days[from].filter((id) => id !== workoutId);

  let carry = [workoutId];
  for (let index = dayIndex(to); index < WEEKDAYS.length; index += 1) {
    const day = WEEKDAYS[index]!.id;
    const occupants = days[day];
    days[day] = carry;

    if (index !== dayIndex(to)) {
      pushed.push(...carry.map((id) => ({ workoutId: id, to: day })));
    }

    if (occupants.length === 0) {
      return { days, pushed, dropped: [] };
    }
    carry = occupants;
  }

  return { days, pushed, dropped: carry };
}

/** Rien n'est fait si aucun exercice de la séance n'est terminé ce jour-là. */
export function isWorkoutDone(
  exerciseIds: string[],
  exercises: Map<string, Exercise>,
  trackings: Record<string, Tracking>,
  date: Date,
): boolean {
  return exerciseIds.some(
    (id) => exercises.get(id)?.archived !== true && isDoneOn(trackings[id], date),
  );
}

export interface MissedWorkout {
  day: WeekdayId;
  workoutId: string;
}

/** Séances prévues plus tôt dans la semaine et restées sans aucune série. */
export function missedWorkouts(
  program: Program,
  days: Week,
  exercises: Map<string, Exercise>,
  trackings: Record<string, Tracking>,
  now = new Date(),
): MissedWorkout[] {
  const today = (now.getDay() + 6) % 7;

  return WEEKDAYS.slice(0, today).flatMap((weekday) => {
    const date = dateOfWeekday(weekday.id, now);

    return days[weekday.id].flatMap((workoutId) => {
      const workout = program.workouts.find((item) => item.id === workoutId);
      const missed =
        workout !== undefined &&
        workout.exercises.length > 0 &&
        !isWorkoutDone(workout.exercises, exercises, trackings, date);

      return missed ? [{ day: weekday.id, workoutId }] : [];
    });
  });
}
