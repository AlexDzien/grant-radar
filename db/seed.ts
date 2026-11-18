import type { InferInsertModel } from "drizzle-orm";
import { count } from "drizzle-orm";
import { getDb } from ".";
import { leads } from "./schema";

type NewLead = InferInsertModel<typeof leads>;

const seedLeads: NewLead[] = [
  {
    companyName: "Pracownia Asteria — demo",
    nip: "fixture-asteria",
    email: "projekty@asteria.example",
    emailStatus: "publiczny",
    website: "https://asteria.example",
    projectName: "Analiza zdjęć do kontroli jakości na linii produkcyjnej",
    projectRef: "demo-001",
    program: "Program demonstracyjny",
    grantAmount: 280000,
    currency: "EUR",
    source: "Dane demonstracyjne",
    sourceUrl: "https://funding.example/projects/demo-001",
    emailSourceUrl: "https://asteria.example/kontakt",
    region: "Polska",
    topic: "Artificial intelligence",
    score: 89,
    stage: "do weryfikacji",
    consentStatus: "niezweryfikowana",
  },
  {
    companyName: "Fikcyjne Studio Widmo",
    nip: "fixture-widmo",
    projectName: "Cyfrowa kontrola obiegu zamówień",
    projectRef: "demo-002",
    program: "Program demonstracyjny",
    grantAmount: 190000,
    currency: "PLN",
    source: "Dane demonstracyjne",
    sourceUrl: "https://funding.example/projects/demo-002",
    region: "Polska",
    topic: "Cyfryzacja",
    score: 66,
    stage: "nowy",
    consentStatus: "brak kontaktu",
  },
];

export async function ensureSeedData() {
  const db = getDb();
  const [{ value }] = await db.select({ value: count() }).from(leads);
  if (value > 0) return;
  for (const lead of seedLeads) {
    await db.insert(leads).values(lead).onConflictDoNothing();
  }
}
