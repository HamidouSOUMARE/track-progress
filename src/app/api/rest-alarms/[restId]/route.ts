import { resumeHook } from "workflow/api";
import { HookNotFoundError } from "workflow/errors";
import { isRestId, parseRestAlarmUpdate, restAlarmToken } from "@/lib/rest-alarm-input";

/** Décale (+30 s) ou annule (Passer) l'alerte d'un repos en cours. */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ restId: string }> },
): Promise<Response> {
  const { restId } = await params;
  if (!isRestId(restId)) {
    return Response.json({ error: "Repos inconnu" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Corps JSON attendu" }, { status: 400 });
  }

  const update = parseRestAlarmUpdate(body);
  if (!update) {
    return Response.json({ error: "Mise à jour invalide" }, { status: 400 });
  }

  try {
    await resumeHook(restAlarmToken(restId), update);
    return Response.json({ updated: true });
  } catch (error) {
    // Alerte déjà partie ou annulée : rien à faire, ce n'est pas une erreur.
    if (HookNotFoundError.is(error)) {
      return Response.json({ updated: false }, { status: 404 });
    }

    console.error("Mise à jour de l'alerte de repos impossible", error);
    return Response.json({ error: "Mise à jour impossible" }, { status: 502 });
  }
}
