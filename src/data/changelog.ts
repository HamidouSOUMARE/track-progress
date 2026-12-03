export type ReleaseNoteKind = "nouveau" | "ameliore";

export interface ReleaseNote {
  kind: ReleaseNoteKind;
  title: string;
  description: string;
}

export interface Release {
  /** Repère de version, comparé à la dernière version vue. */
  id: string;
  /** Jour de mise en ligne, au format ISO. */
  date: string;
  notes: readonly ReleaseNote[];
}

/**
 * Nouveautés annoncées à l'ouverture, de la plus récente à la plus ancienne.
 * Écrites pour l'utilisateur, pas recopiées des commits : trois ou quatre
 * points par version, ce qui change pour lui et où le trouver.
 */
export const RELEASES: readonly Release[] = [
  {
    id: "2026-12-03-alerte-fiable",
    date: "2026-12-03",
    notes: [
      {
        kind: "ameliore",
        title: "L'alerte de fin de repos arrive vraiment",
        description:
          "Téléphone verrouillé, la notification « À toi ! Repos terminé » sonne et vibre à l'heure, même quand Android met l'app en pause. L'heure de fin s'affiche maintenant à la seconde.",
      },
    ],
  },
  {
    id: "2026-12-03-notifications-repos",
    date: "2026-12-03",
    notes: [
      {
        kind: "nouveau",
        title: "Prévenu à la fin du repos",
        description:
          "Active l'alerte depuis l'écran du repos : téléphone verrouillé ou app en arrière-plan, une notification sonne quand c'est à toi.",
      },
      {
        kind: "nouveau",
        title: "Le repos dans tes notifications",
        description:
          "Pendant le repos, une notification discrète affiche l'heure de fin, avec « +30 s » et « Passer » sans rouvrir l'app. La pastille « Alerte » en haut de l'écran du repos la coupe ou la rallume.",
      },
    ],
  },
  {
    id: "2026-12-03-chrono-global",
    date: "2026-12-03",
    notes: [
      {
        kind: "nouveau",
        title: "Un chrono toujours sous la main",
        description:
          "La pastille « Chrono » en bas à droite le lance d'un tap. Ouvert en grand : pause, « Repartir de 0 » entre deux séries. Réduit, il continue de tourner pendant que tu notes ta série.",
      },
      {
        kind: "ameliore",
        title: "De l'échauffement au chrono",
        description:
          "À la fin de l'échauffement, « Fin, repos au chrono » lance le chrono libre pour gérer ton repos comme tu veux. L'échauffement se lance désormais depuis la carte d'avancement de la séance, plus depuis chaque exercice.",
      },
    ],
  },
  {
    id: "2026-12-03-decaler-seance",
    date: "2026-12-03",
    notes: [
      {
        kind: "nouveau",
        title: "Décale une séance ratée",
        description:
          "Un jour sans ? Appuie sur « Décaler » à côté de la séance et choisis un autre jour : la suite glisse toute seule si la place est prise. Ça ne vaut que pour la semaine, ton programme reprend lundi.",
      },
      {
        kind: "nouveau",
        title: "Rattrapage en un tap",
        description:
          "Une séance passée sans aucune série s'affiche sur la journée du jour, avec « La faire aujourd'hui ». « Revenir au programme » sous la semaine annule tous les décalages.",
      },
    ],
  },
  {
    id: "2026-10-27-echauffement-libre",
    date: "2026-10-27",
    notes: [
      {
        kind: "ameliore",
        title: "Échauffement à ton rythme",
        description:
          "Plus de durée à choisir : un chrono compte, et tu appuies sur « Fin de l'échauffement » quand tu es prêt. Le repos d'après se règle sur ce même écran.",
      },
    ],
  },
  {
    id: "2026-10-27-repos-echauffement",
    date: "2026-10-27",
    notes: [
      {
        kind: "ameliore",
        title: "Un repos après l'échauffement",
        description:
          "Une fois échauffé, un court repos s'enchaîne avant ta première série. Sa durée se règle avec celle de l'échauffement.",
      },
    ],
  },
  {
    id: "2026-10-27",
    date: "2026-10-27",
    notes: [
      {
        kind: "nouveau",
        title: "Programmes tout prêts",
        description:
          "Dix programmes, de Débuter au Split par muscle, de 2 à 5 jours par semaine, posés sur les jours de ton choix. À retrouver dans Mes programmes.",
      },
      {
        kind: "nouveau",
        title: "Échauffement minuté",
        description:
          "Avant la séance ou avant un exercice, un minuteur qui ne compte pas dans ta séance.",
      },
      {
        kind: "ameliore",
        title: "Repos sur mesure",
        description:
          "Choisis ta propre durée de repos dans la fiche d'un exercice, à la seconde près.",
      },
      {
        kind: "nouveau",
        title: "Groupe Fessiers",
        description: "Les fessiers ont désormais leur propre filtre dans tes suivis.",
      },
    ],
  },
];

/** Au-delà, on résume : personne ne lit six mois de nouveautés d'un coup. */
const MAX_ANNOUNCED = 3;

/**
 * Versions à annoncer. Sans repère, seul quelqu'un qui a déjà un historique
 * découvre la dernière version : un nouvel utilisateur n'a rien à redécouvrir.
 */
export function unseenReleases(
  releases: readonly Release[],
  lastSeen: string | null,
  hasHistory: boolean,
): Release[] {
  if (lastSeen === null) {
    return hasHistory ? releases.slice(0, 1) : [];
  }

  const index = releases.findIndex((release) => release.id === lastSeen);
  // Repère inconnu, d'une version retirée par exemple : on montre la dernière.
  const count = index === -1 ? 1 : index;
  return releases.slice(0, Math.min(count, MAX_ANNOUNCED));
}
