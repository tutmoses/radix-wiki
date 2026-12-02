-- NOT YET A MIGRATION. Contract step 1 of 2 for `telegram_chats`
-- (expand: 20261202150000_telegram_chat).
--
-- Move this folder into prisma/migrations and run `npm run db:migrate` once the
-- deployment that writes `telegram_chats` is live in production, and before any
-- deployment that stops keeping `telegram_links` in step. It re-reads the chat
-- of every user the previous deployment connected, paused, resumed or
-- disconnected after the expand ran, from the rows that deployment wrote. Rows
-- the new code wrote already agree, so it touches only the users that disagree,
-- and running it twice is harmless.
BEGIN;

INSERT INTO "telegram_chats" ("user_id", "chat_id", "state", "created_at", "updated_at")
  SELECT "user_id",
    (array_agg("chat_id" ORDER BY "tag_path" = '' DESC, "updated_at" DESC))[1],
    CASE WHEN bool_or(NOT "active") THEN 'paused' ELSE 'connected' END::"telegram_chat_state",
    min("created_at"), max("updated_at")
  FROM "telegram_links"
  GROUP BY "user_id"
  ON CONFLICT ("user_id") DO UPDATE
    SET "chat_id" = EXCLUDED."chat_id", "state" = EXCLUDED."state", "updated_at" = EXCLUDED."updated_at"
    WHERE ("telegram_chats"."chat_id", "telegram_chats"."state") IS DISTINCT FROM (EXCLUDED."chat_id", EXCLUDED."state");

-- Disconnected by the previous deployment: it deleted every row.
DELETE FROM "telegram_chats" c
  WHERE NOT EXISTS (SELECT 1 FROM "telegram_links" l WHERE l."user_id" = c."user_id");

COMMIT;
