-- Retires outgoing webhooks and the Telegram page-watch bot. Run once the
-- deployment without them is live: the one ahead of it reads these tables.
BEGIN;

DROP TABLE "webhooks";
DROP TABLE "telegram_links";
DROP TABLE "telegram_chats";
DROP TYPE "telegram_chat_state";

COMMIT;
