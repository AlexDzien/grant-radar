import { desc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { ensureSeedData } from "../../../db/seed";
import { leads } from "../../../db/schema";
import type { ImportResponse, LeadListResponse } from "../contracts";

export const runtime = "edge";

type ImportLead = Partial<typeof leads.$inferInsert> & {
  companyName?: string;
  projectName?: string;
  projectRef?: string;
};

export async function GET() {
  try {
    await ensureSeedData();
    const rows = await getDb()
      .select()
      .from(leads)
      .orderBy(desc(leads.score), desc(leads.discoveredAt));
    return Response.json({ leads: rows } satisfies LeadListResponse);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Nie udało się pobrać leadów";
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as { leads?: ImportLead[] };
    const incoming = (payload.leads ?? []).slice(0, 250);
    if (!incoming.length) {
      return Response.json({ error: "Brak rekordów do importu" }, { status: 400 });
    }

    const db = getDb();
    let imported = 0;
    for (const item of incoming) {
      if (!item.companyName || !item.projectName || !item.projectRef) continue;
      await db
        .insert(leads)
        .values({
          companyName: item.companyName,
          nip: item.nip ?? null,
          email: item.email ?? null,
          emailStatus: item.email ? item.emailStatus ?? "publiczny" : "brak",
          website: item.website ?? null,
          projectName: item.projectName,
          projectRef: item.projectRef,
          program: item.program ?? "Fundusze Europejskie 2021–2027",
          grantAmount: Number(item.grantAmount ?? 0),
          currency: item.currency ?? "PLN",
          source: item.source ?? "Fundusze Europejskie",
          sourceUrl:
            item.sourceUrl ??
            "https://funduszeeuropejskie.gov.pl/raporty-i-analizy-lista-projektow-realizowanych-z-funduszy-europejskich-w-polsce-w-latach-2021-2027/",
          emailSourceUrl: item.emailSourceUrl ?? null,
          region: item.region ?? "Polska",
          topic: item.topic ?? "AI / cyfryzacja",
          score: Math.max(0, Math.min(100, Number(item.score ?? 55))),
          stage: item.stage ?? "nowy",
          consentStatus: item.consentStatus ?? "niezweryfikowana",
        })
        .onConflictDoUpdate({
          target: [leads.source, leads.projectRef, leads.nip],
          set: {
            email: item.email ?? null,
            emailStatus: item.email ? item.emailStatus ?? "publiczny" : "brak",
            website: item.website ?? null,
            grantAmount: Number(item.grantAmount ?? 0),
            score: Math.max(0, Math.min(100, Number(item.score ?? 55))),
            updatedAt: new Date().toISOString(),
          },
        });
      imported += 1;
    }

    const rows = await db.select().from(leads).where(eq(leads.stage, "nowy"));
    return Response.json({ imported, newLeads: rows.length } satisfies ImportResponse, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Import nie powiódł się";
    return Response.json({ error: message }, { status: 500 });
  }
}
