-- A trollbox line's standing as one column (expand). The four columns it is read
-- from stay, and the code that writes `standing` keeps them in step, so the
-- deployment before it reads the same lines; `prisma/pending/` drops them.
BEGIN;

CREATE TYPE "chat_standing" AS ENUM ('live', 'hidden', 'cleared', 'removed', 'retracted');

ALTER TABLE "chat_messages" ADD COLUMN "standing" "chat_standing" NOT NULL DEFAULT 'live';

-- The precedence the code read the columns with: a delete, then a collapse, then a restore.
UPDATE "chat_messages" SET "standing" = CASE
    WHEN "deleted_at" IS NOT NULL AND "retracted" THEN 'retracted'
    WHEN "deleted_at" IS NOT NULL THEN 'removed'
    WHEN "hidden_at" IS NOT NULL THEN 'hidden'
    WHEN "cleared_at" IS NOT NULL THEN 'cleared'
    ELSE 'live'
  END::"chat_standing"
  WHERE "deleted_at" IS NOT NULL OR "hidden_at" IS NOT NULL OR "cleared_at" IS NOT NULL;

COMMIT;
