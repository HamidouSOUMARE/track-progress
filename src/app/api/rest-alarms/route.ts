import { start } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { parseRestAlarm, restAlarmToken } from "@/lib/rest-alarm-input";
import { restAlarm } from "@/workflows/rest-alarm";

/** Programme l'alerte de fin d'un repos. Rejouer la demande ne crée pas de doublon. */
export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Corps JSON attendu" }, { status: 400 });
  }

  const alarm = parseRestAlarm(body);
  if (!alarm) {
    return Response.json({ error: "Demande d'alerte invalide" }, { status: 400 });
  }

  try {
    await start(restAlarm, [alarm], {
      experimental_hook: { token: restAlarmToken(alarm.restId) },
      // Rien à garder une fois l'alerte partie.
      experimental_retention: 0,
    });
    return Response.json({ scheduled: true }, { status: 201 });
  } catch (error) {
    if (HookConflictError.is(error)) {
      return Response.json({ scheduled: true });
    }

    console.error("Programmation de l'alerte de repos impossible", error);
    return Response.json({ error: "Programmation impossible" }, { status: 502 });
  }
}
