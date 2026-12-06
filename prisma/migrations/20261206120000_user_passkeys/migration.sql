-- Brings back passkey sign-in, so a reader with no wallet can work on the Ideas
-- board. Additive: the deployment ahead of it never reads these, so it runs
-- before that deployment is live.
BEGIN;

ALTER TABLE "users" ALTER COLUMN "radix_address" DROP NOT NULL;

CREATE TABLE "user_passkeys" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "public_key" BYTEA NOT NULL,
    "counter" INTEGER NOT NULL,
    "transports" TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_passkeys_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "user_passkeys_user_id_idx" ON "user_passkeys"("user_id");

ALTER TABLE "user_passkeys" ADD CONSTRAINT "user_passkeys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
