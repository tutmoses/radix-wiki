-- A session keeps the SHA-256 of its token (base64url), never the token: a copy
-- of the table opens no session. Hashed in place, so no one is signed out.
ALTER TABLE "sessions" RENAME COLUMN "token" TO "token_hash";
ALTER INDEX "sessions_token_key" RENAME TO "sessions_token_hash_key";
UPDATE "sessions" SET "token_hash" = rtrim(translate(encode(sha256(convert_to("token_hash", 'UTF8')), 'base64'), '+/', '-_'), '=');
