/** En dessous de cette durée de repos, on a à peine le temps d'une carte : on n'en propose pas. */
export const MIN_REST_SECONDS_FOR_CARDS = 60;

/** Fin du repos réservée à la préparation de la série : aucune carte ne démarre. */
export const PREPARATION_SECONDS = 10;

export type RestPhase = "cards" | "preparation";

/** Les cartes accompagnent ce repos-là : Manabu actif, repos assez long, et non masqué. */
export function cardsAllowed({
  restSeconds,
  enabled,
  hidden,
}: {
  restSeconds: number;
  enabled: boolean;
  hidden: boolean;
}): boolean {
  return enabled && !hidden && restSeconds >= MIN_REST_SECONDS_FOR_CARDS;
}

/** Ce qu'affiche l'écran de repos selon le temps restant. */
export function restPhase(remainingSeconds: number): RestPhase {
  return remainingSeconds > PREPARATION_SECONDS ? "cards" : "preparation";
}
