-- Retires the trollbox and user passkeys. Run once the deployment without them
-- is live: the one ahead of it reads and writes these tables. Every account has
-- a wallet, so `radix_address` is required; a null aborts the whole migration.
BEGIN;

DROP TABLE "chat_flags";
DROP TABLE "chat_messages";
DROP TYPE "chat_standing";
DROP TABLE "user_passkeys";

DELETE FROM "notifications" WHERE "chat_message_id" IS NOT NULL;
ALTER TABLE "notifications" DROP COLUMN "chat_message_id";

ALTER TABLE "users" ALTER COLUMN "radix_address" SET NOT NULL;

COMMIT;
