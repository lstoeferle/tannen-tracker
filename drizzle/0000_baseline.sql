CREATE TABLE `live_location` (
	`tourId` integer PRIMARY KEY NOT NULL,
	`latitude` real NOT NULL,
	`longitude` real NOT NULL,
	`accuracyMeters` real,
	`recordedAt` integer NOT NULL,
	FOREIGN KEY (`tourId`) REFERENCES `tour`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `stop` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tourId` integer NOT NULL,
	`label` text NOT NULL,
	`address` text,
	`latitude` real NOT NULL,
	`longitude` real NOT NULL,
	`position` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	FOREIGN KEY (`tourId`) REFERENCES `tour`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stop_position` ON `stop` (`tourId`,`position`);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_current_stop` ON `stop` (`tourId`) WHERE "stop"."status" = 'current';
--> statement-breakpoint
CREATE TABLE `tour` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`plannedDate` text NOT NULL,
	`plannedTime` text,
	`groupSize` integer,
	`status` text DEFAULT 'planned' NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`startedAt` integer,
	`finishedAt` integer,
	`shareTokenDigest` text,
	`shareTokenSeed` text,
	`shareExpiresAt` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tour_shareTokenDigest_unique` ON `tour` (`shareTokenDigest`);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_active_tour` ON `tour` (`status`) WHERE "tour"."status" = 'active';
