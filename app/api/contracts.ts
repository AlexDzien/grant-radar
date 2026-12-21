import type { leads, scans } from "../../db/schema";

export type Lead = typeof leads.$inferSelect;
export type Scan = typeof scans.$inferSelect;

export type LeadListResponse = { leads: Lead[] };
export type ScanListResponse = { scans: Scan[] };
export type LeadUpdateResponse = { lead: Lead };
export type ImportResponse = { imported: number; newLeads: number };
export type ScanResponse = { discovered: number; imported: number };
