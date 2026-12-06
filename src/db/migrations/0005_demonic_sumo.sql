CREATE TABLE `exam_students` (
	`exam_id` text NOT NULL,
	`student_id` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`exam_id`, `student_id`),
	FOREIGN KEY (`student_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `exam_students_student_idx` ON `exam_students` (`student_id`);--> statement-breakpoint
-- Every student who existed before enrolment follows TKA SD, the only exam there was.
INSERT INTO `exam_students` (`exam_id`, `student_id`) SELECT 'tka-sd', `id` FROM `users` WHERE `role` = 'student';
