import { eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { leads } from "../../../../db/schema";
import type { LeadUpdateResponse } from "../../contracts";

export const runtime = "edge";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const payload = (await request.json().catch(() => null)) as
    | { stage?: string; consentStatus?: string }
    | null;
  const numericId = Number(id);
  if (!Number.isInteger(numericId)) {
    return Response.json({ error: "Nieprawidłowe ID" }, { status: 400 });
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return Response.json({ error: "Nieprawidłowe dane zmiany" }, { status: 400 });
  }
  const allowedStages = ["nowy", "do weryfikacji", "zakwalifikowany", "archiwalny"];
  const allowedConsents = ["niezweryfikowana", "zgoda potwierdzona", "sprzeciw", "brak kontaktu"];
  const update: Partial<typeof leads.$inferInsert> = { updatedAt: new Date().toISOString() };
  if (payload.stage && allowedStages.includes(payload.stage)) update.stage = payload.stage;
  if (payload.consentStatus && allowedConsents.includes(payload.consentStatus)) {
    update.consentStatus = payload.consentStatus;
  }

  const [row] = await getDb()
    .update(leads)
    .set(update)
    .where(eq(leads.id, numericId))
    .returning();
  if (!row) {
    return Response.json({ error: "Nie znaleziono leada" }, { status: 404 });
  }
  return Response.json({ lead: row } satisfies LeadUpdateResponse);
}
