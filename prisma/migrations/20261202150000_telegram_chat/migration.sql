-- A user's Telegram chat as one row with one state (expand). The deployment
-- before it reads a connection from any `telegram_links` row (a marker row with
-- an empty tag path where there is no subscription yet) and a pause from any
-- row's `active = false`; those stay, and the code that writes `telegram_chats`
-- keeps them in step, so that deployment reads the same chats. `chat_id` on a
-- link loses NOT NULL so the contract's code can stop writing it before the
-- column goes; `prisma/pending/` drops it, `active` and the marker rows.
BEGIN;

CREATE TYPE "telegram_chat_state" AS ENUM ('connected', 'paused');

ALTER TABLE "telegram_links" ALTER COLUMN "chat_id" DROP NOT NULL;

CREATE TABLE "telegram_chats" (
    "user_id" TEXT NOT NULL,
    "chat_id" TEXT NOT NULL,
    "state" "telegram_chat_state" NOT NULL DEFAULT 'connected',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "telegram_chats_pkey" PRIMARY KEY ("user_id")
);

CREATE INDEX "telegram_chats_chat_id_idx" ON "telegram_chats"("chat_id");

ALTER TABLE "telegram_chats" ADD CONSTRAINT "telegram_chats_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- As the deployment before read it: any row is connected, any paused row pauses
-- them all. /start writes one chat to every row; the marker's is preferred, then the newest.
INSERT INTO "telegram_chats" ("user_id", "chat_id", "state", "created_at", "updated_at")
  SELECT "user_id",
    (array_agg("chat_id" ORDER BY "tag_path" = '' DESC, "updated_at" DESC))[1],
    CASE WHEN bool_or(NOT "active") THEN 'paused' ELSE 'connected' END::"telegram_chat_state",
    min("created_at"), max("updated_at")
  FROM "telegram_links"
  GROUP BY "user_id";

COMMIT;
