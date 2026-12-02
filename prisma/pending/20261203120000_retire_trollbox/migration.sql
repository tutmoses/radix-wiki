-- NOT YET A MIGRATION. Retires the trollbox and user passkeys.
--
-- Move this folder into prisma/migrations and run `npm run db:migrate` once the
-- deployment without the trollbox is live in production. Never before: the
-- deployment ahead of it still reads and writes these tables.
--
-- It deletes every trollbox line and flag (47 lines and 0 flags on 2026-12-02,
-- 39 of them in Ideas card rooms) and every user passkey (0). No account had
-- signed in without a wallet (0 null addresses), so `radix_address` becomes
-- required; if a passkey account was made since, the SET NOT NULL aborts the
-- transaction and nothing is dropped.
BEGIN;

DROP TABLE "chat_flags";
DROP TABLE "chat_messages";
DROP TYPE "chat_standing";
DROP TABLE "user_passkeys";

DELETE FROM "notifications" WHERE "chat_message_id" IS NOT NULL;
ALTER TABLE "notifications" DROP COLUMN "chat_message_id";

ALTER TABLE "users" ALTER COLUMN "radix_address" SET NOT NULL;

COMMIT;
