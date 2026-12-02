-- NOT YET A MIGRATION. Contract step 1 of 2 for `chat_messages.standing`
-- (expand: 20261202120000_chat_standing).
--
-- Move this folder into prisma/migrations and run `npm run db:migrate` once the
-- deployment that writes `standing` is live in production, and before any
-- deployment that stops keeping the old columns in step. It re-reads the
-- standing of every line the previous deployment moved after the expand ran,
-- from the columns that deployment wrote. Rows the new code wrote already agree,
-- so it touches only the rows that disagree, and running it twice is harmless.
BEGIN;

UPDATE "chat_messages" SET "standing" = derived."standing"
  FROM (
    SELECT "id", CASE
        WHEN "deleted_at" IS NOT NULL AND "retracted" THEN 'retracted'
        WHEN "deleted_at" IS NOT NULL THEN 'removed'
        WHEN "hidden_at" IS NOT NULL THEN 'hidden'
        WHEN "cleared_at" IS NOT NULL THEN 'cleared'
        ELSE 'live'
      END::"chat_standing" AS "standing"
    FROM "chat_messages"
  ) AS derived
  WHERE derived."id" = "chat_messages"."id" AND derived."standing" <> "chat_messages"."standing";

COMMIT;
