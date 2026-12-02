-- NOT YET A MIGRATION. Contract step 2 of 2 for `telegram_chats`.
--
-- After step 1 (../20261202160000_telegram_chat_rebackfill) has been applied:
--   1. In prisma/schema/schema.prisma `TelegramLink`, delete `chatId` and
--      `active`, `@@index([active])`, `@default("")` on `tagPath`, and the
--      "Until the contract" comment. In src/lib/telegram.ts `moveTelegram`, delete
--      the `telegramLink.updateMany` and the marker `telegramLink.upsert` under
--      "Until the contract"; in src/app/api/telegram/route.ts POST, delete
--      `chatId` and `active` from the subscription's `create`, and in GET drop
--      `chatId` and `active` from each subscription (the answer's `state` and
--      `chatId` carry them). `npm run db:diff` should then print exactly the
--      DROP INDEX, the two DROP COLUMNs and the DROP DEFAULT below (less the
--      phantom `search_tsv` DROP DEFAULT).
--   2. Move this folder into prisma/migrations, delete
--      prisma/pending/20261202170000_telegram_chat_contract, run db:generate,
--      typecheck, lint and build, commit, push.
--   3. Once that deployment is live, `npm run db:migrate`. Never before: the
--      deployment ahead of it still writes these columns and the marker rows.
--   4. Then delete the three `tagPath: { not: '' }` filters marked "Until the
--      contract" (GET and DELETE in src/app/api/telegram/route.ts,
--      deliverTelegram in src/lib/webhooks.ts): with the markers gone they
--      exclude nothing. That commit rides the next push.
BEGIN;

-- The connection markers: a chat's connection is its `telegram_chats` row.
DELETE FROM "telegram_links" WHERE "tag_path" = '';

DROP INDEX "telegram_links_active_idx";

ALTER TABLE "telegram_links" DROP COLUMN "active",
  DROP COLUMN "chat_id",
  ALTER COLUMN "tag_path" DROP DEFAULT;

COMMIT;
