CREATE TABLE IF NOT EXISTS `exchanges` (
  `id` text PRIMARY KEY NOT NULL,
  `revision` integer DEFAULT 0 NOT NULL,
  `data` text NOT NULL
);
