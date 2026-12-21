import { desc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { ensureSeedData } from "../../../db/seed";
import { leads, scans } from "../../../db/schema";
import type { ScanListResponse, ScanResponse } from "../contracts";

export const runtime = "edge";

const SPARQL_ENDPOINT = "https://cordis.europa.eu/datalab/sparql-api";

type SparqlBinding = Record<string, { value: string } | undefined>;

function buildQuery(limit: number) {
  return `PREFIX eurio: <http://data.europa.eu/s66#>
PREFIX skos-xl: <http://www.w3.org/2008/05/skos-xl#>
SELECT DISTINCT ?project_title ?id ?organisation_name ?vat_number ?funding_amount
WHERE {
  ?project eurio:hasEuroSciVocClassification ?classification ;
           eurio:title ?project_title ;
           eurio:identifier ?id .
  ?classification skos-xl:prefLabel ?label .
  ?label skos-xl:literalForm 'artificial intelligence'@en .
  ?role eurio:isInvolvedIn ?project ;
        eurio:isRoleOf ?organisation ;
        eurio:isRecipientOf ?grant .
  ?grant eurio:hasPaymentAmount ?amount .
  ?amount eurio:value ?funding_amount .
  ?organisation a eurio:ForProfitOrganisation ;
                eurio:legalName ?organisation_name ;
                eurio:vatNumber ?vat_number ;
                eurio:hasSite ?site .
  ?site eurio:hasGeographicalLocation ?country .
  ?country a eurio:Country ; eurio:name 'Poland' .
  FILTER(?funding_amount > 0)
}
ORDER BY DESC(?funding_amount)
LIMIT ${limit}`;
}

export async function GET() {
  await ensureSeedData();
  const rows = await getDb().select().from(scans).orderBy(desc(scans.startedAt)).limit(12);
  return Response.json({ scans: rows } satisfies ScanListResponse);
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { source?: string };
  if ((body.source ?? "cordis") !== "cordis") {
    return Response.json(
      { error: "Pełny skan krajowy uruchom przez scraper, a plik JSON zaimportuj do panelu." },
      { status: 400 },
    );
  }

  const db = getDb();
  const [scan] = await db.insert(scans).values({ source: "CORDIS SPARQL" }).returning();

  try {
    const query = buildQuery(60);
    const response = await fetch(`${SPARQL_ENDPOINT}?query=${encodeURIComponent(query)}`, {
      headers: {
        Accept: "application/sparql-results+json",
        // CORDIS czasem zwraca wadliwy nagłówek gzip do workerowego fetch.
        "Accept-Encoding": "identity",
      },
    });
    if (!response.ok) throw new Error(`CORDIS zwrócił kod ${response.status}`);
    const data = (await response.json()) as { results?: { bindings?: SparqlBinding[] } };
    const bindings = data.results?.bindings ?? [];
    let imported = 0;

    for (const item of bindings) {
      const vat = item.vat_number?.value ?? "";
      const nip = vat.replace(/^PL/i, "").replace(/\D/g, "");
      const projectRef = item.id?.value ?? "";
      const companyName = item.organisation_name?.value ?? "";
      const projectName = item.project_title?.value ?? "";
      const grantAmount = Number(item.funding_amount?.value ?? 0);
      if (!nip || !projectRef || !companyName || !projectName || !grantAmount) continue;
      const score = 58 + (grantAmount >= 250000 ? 15 : 8);

      await db
        .insert(leads)
        .values({
          companyName,
          nip,
          email: null,
          emailStatus: "brak",
          website: null,
          projectName,
          projectRef,
          program: projectRef.length >= 9 ? "Horizon Europe" : "Horizon / FP7",
          grantAmount,
          currency: "EUR",
          source: "CORDIS",
          sourceUrl: `https://cordis.europa.eu/project/id/${projectRef}`,
          emailSourceUrl: null,
          region: "Polska",
          topic: "Artificial intelligence",
          score,
          stage: "nowy",
          consentStatus: "brak kontaktu",
        })
        .onConflictDoUpdate({
          target: [leads.source, leads.projectRef, leads.nip],
          set: {
            companyName,
            grantAmount,
            score,
            updatedAt: new Date().toISOString(),
          },
        });
      imported += 1;
    }

    await db
      .update(scans)
      .set({
        status: "zakończony",
        discovered: bindings.length,
        imported,
        message: `Pobrano ${bindings.length} rekordów firm z polskim VAT ID.`,
        completedAt: new Date().toISOString(),
      })
      .where(eq(scans.id, scan.id));
    return Response.json({ discovered: bindings.length, imported } satisfies ScanResponse);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Skan nie powiódł się";
    await db
      .update(scans)
      .set({ status: "błąd", message, completedAt: new Date().toISOString() })
      .where(eq(scans.id, scan.id));
    return Response.json({ error: message }, { status: 502 });
  }
}
