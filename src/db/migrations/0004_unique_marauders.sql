CREATE TABLE `exams` (
	`id` text PRIMARY KEY NOT NULL,
	`nama` text NOT NULL,
	`definition_json` text NOT NULL,
	`urutan` integer DEFAULT 100 NOT NULL,
	`aktif` integer DEFAULT true NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
ALTER TABLE `assignments` ADD `exam_id` text DEFAULT 'tka-sd' NOT NULL;--> statement-breakpoint
ALTER TABLE `assignments` ADD `scoring_json` text;--> statement-breakpoint
ALTER TABLE `questions` ADD `exam_id` text DEFAULT 'tka-sd' NOT NULL;--> statement-breakpoint
CREATE INDEX `questions_exam_pool_idx` ON `questions` (`exam_id`,`subject`,`aktif`,`content_domain`,`difficulty`);--> statement-breakpoint
ALTER TABLE `stimuli` ADD `exam_id` text DEFAULT 'tka-sd' NOT NULL;