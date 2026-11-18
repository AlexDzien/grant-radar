import { eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { leads } from "../../../../db/schema";

export const runtime = "edge";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId)) {
    return Response.json({ error: "Nieprawidłowe ID" }, { status: 400 });
  }

  const payload = (await request.json()) as { stage?: string; consentStatus?: string };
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
  return Response.json({ lead: row });
}
