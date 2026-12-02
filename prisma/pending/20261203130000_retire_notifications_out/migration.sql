-- NOT YET A MIGRATION. Retires outgoing webhooks and the Telegram page-watch bot.
--
-- Move this folder into prisma/migrations and run `npm run db:migrate` once the
-- deployment without them is live in production. Never before: the deployment
-- ahead of it still reads and writes these tables.
--
-- It deletes every webhook (0 on 2 December 2026), every Telegram chat (1, connected
-- 21 March 2026) and its page subscriptions (2).
BEGIN;

DROP TABLE "webhooks";
DROP TABLE "telegram_links";
DROP TABLE "telegram_chats";
DROP TYPE "telegram_chat_state";

COMMIT;
