-- What a webhook's delivery attempts came to. Nullable and additive: the
-- deployment before it never reads or writes them, and every hook starts as
-- never delivered, since no outcome was ever recorded. No contract follows.
ALTER TABLE "webhooks" ADD COLUMN "failing_since" TIMESTAMP(3),
ADD COLUMN "last_delivered_at" TIMESTAMP(3),
ADD COLUMN "last_error" TEXT;
