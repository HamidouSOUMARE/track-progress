/**
 * Nom de l'app selon l'environnement : une version de test installée sur le
 * téléphone ne doit pas se confondre avec l'app de tous les jours. Vercel fixe
 * VERCEL_ENV au build ; en local, c'est le nom de production.
 */
export function appNames(env: string | undefined = process.env.VERCEL_ENV): {
  name: string;
  shortName: string;
} {
  return env === "preview"
    ? { name: "TrackProgress (test)", shortName: "TP Test" }
    : { name: "TrackProgress", shortName: "TrackProgress" };
}
