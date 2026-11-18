CREATE TABLE `leads` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`company_name` text NOT NULL,
	`nip` text,
	`email` text,
	`email_status` text DEFAULT 'brak' NOT NULL,
	`website` text,
	`project_name` text NOT NULL,
	`project_ref` text NOT NULL,
	`program` text NOT NULL,
	`grant_amount` real NOT NULL,
	`currency` text DEFAULT 'PLN' NOT NULL,
	`source` text NOT NULL,
	`source_url` text NOT NULL,
	`email_source_url` text,
	`region` text DEFAULT 'Polska' NOT NULL,
	`topic` text DEFAULT 'AI / cyfryzacja' NOT NULL,
	`score` integer DEFAULT 50 NOT NULL,
	`stage` text DEFAULT 'nowy' NOT NULL,
	`consent_status` text DEFAULT 'niezweryfikowana' NOT NULL,
	`discovered_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_leads_source_project_nip` ON `leads` (`source`,`project_ref`,`nip`);--> statement-breakpoint
CREATE INDEX `idx_leads_stage_score` ON `leads` (`stage`,`score`);--> statement-breakpoint
CREATE INDEX `idx_leads_discovered_at` ON `leads` (`discovered_at`);--> statement-breakpoint
CREATE TABLE `scans` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source` text NOT NULL,
	`status` text DEFAULT 'w toku' NOT NULL,
	`discovered` integer DEFAULT 0 NOT NULL,
	`imported` integer DEFAULT 0 NOT NULL,
	`message` text,
	`started_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`completed_at` text
);
--> statement-breakpoint
CREATE INDEX `idx_scans_started_at` ON `scans` (`started_at`);