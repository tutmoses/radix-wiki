-- NOT YET A MIGRATION. Contract step 2 of 2 for `chat_messages.standing`.
--
-- After step 1 (../20261202130000_chat_standing_rebackfill) has been applied:
--   1. In prisma/schema/trollbox.prisma, delete `deletedAt`, `clearedAt` and
--      `retracted` (and the "Until the contract" comment above them); in
--      src/lib/trollbox/server.ts `moveLine`, delete the three lines under
--      "Until the contract". `npm run db:diff` should then print exactly the
--      three DROP COLUMNs below (less the phantom `search_tsv` DROP DEFAULT).
--   2. Move this folder into prisma/migrations, delete prisma/pending, run
--      db:generate, typecheck, lint and build, commit, push.
--   3. Once that deployment is live, `npm run db:migrate`. Never before: the
--      deployment ahead of it still writes these columns.
--
-- `hidden_at` stays: it is when flags collapsed a line, which the mute window
-- counts. The CHECK keeps it agreeing with `standing` (Prisma does not model
-- CHECK constraints, so `db:diff` neither emits nor drops it): a live or
-- cleared line has none, a hidden one has one, a deleted one keeps whatever it
-- had. If it fails, the transaction aborts and nothing is dropped; find the
-- rows with
--   SELECT id, standing, hidden_at FROM chat_messages
--   WHERE standing NOT IN ('removed', 'retracted') AND (standing = 'hidden') <> (hidden_at IS NOT NULL);
BEGIN;

ALTER TABLE "chat_messages" DROP COLUMN "deleted_at",
  DROP COLUMN "cleared_at",
  DROP COLUMN "retracted";

ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_standing_hidden_at"
  CHECK ("standing" IN ('removed', 'retracted') OR ("standing" = 'hidden') = ("hidden_at" IS NOT NULL));

COMMIT;
