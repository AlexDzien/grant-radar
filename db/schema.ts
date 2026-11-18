import { sql } from "drizzle-orm";
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const leads = sqliteTable(
  "leads",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    companyName: text("company_name").notNull(),
    nip: text("nip"),
    email: text("email"),
    emailStatus: text("email_status").notNull().default("brak"),
    website: text("website"),
    projectName: text("project_name").notNull(),
    projectRef: text("project_ref").notNull(),
    program: text("program").notNull(),
    grantAmount: real("grant_amount").notNull(),
    currency: text("currency").notNull().default("PLN"),
    source: text("source").notNull(),
    sourceUrl: text("source_url").notNull(),
    emailSourceUrl: text("email_source_url"),
    region: text("region").notNull().default("Polska"),
    topic: text("topic").notNull().default("AI / cyfryzacja"),
    score: integer("score").notNull().default(50),
    stage: text("stage").notNull().default("nowy"),
    consentStatus: text("consent_status").notNull().default("niezweryfikowana"),
    discoveredAt: text("discovered_at").notNull().default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    uniqueIndex("idx_leads_source_project_nip").on(
      table.source,
      table.projectRef,
      table.nip,
    ),
    index("idx_leads_stage_score").on(table.stage, table.score),
    index("idx_leads_discovered_at").on(table.discoveredAt),
  ],
);

export const scans = sqliteTable(
  "scans",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    source: text("source").notNull(),
    status: text("status").notNull().default("w toku"),
    discovered: integer("discovered").notNull().default(0),
    imported: integer("imported").notNull().default(0),
    message: text("message"),
    startedAt: text("started_at").notNull().default(sql`CURRENT_TIMESTAMP`),
    completedAt: text("completed_at"),
  },
  (table) => [index("idx_scans_started_at").on(table.startedAt)],
);
