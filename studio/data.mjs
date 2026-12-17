// ═══════════════════════════════════════════════════════════════════════════
//  RADIX WIKI STUDIO – the wiki a film is shot on
//  The films sign in, save and delete, so they never run on the live wiki: each
//  render starts Prisma's local Postgres, copies the public pages into it from
//  a read-only transaction, and removes it at the end. The dev server is handed
//  its address, and a sign-in secret of its own, by studio.config.mjs.
// ═══════════════════════════════════════════════════════════════════════════
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { rmSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { pgSsl } from "wiki-formant/db";
import { signSession } from "wiki-formant/rola";
import { storeFor } from "wiki-formant/scripts";
import { searchTsvDdl } from "wiki-formant/search";

const ROOT = resolve(import.meta.dirname, "..");
const SERVER = "radix-wiki-studio";
const DB_PORT = 51214;
export const LOCAL_DB = `postgres://postgres:postgres@localhost:${DB_PORT}/template1?sslmode=disable`;
export const JWT_SECRET = "radix-wiki-studio-signs-in-to-its-own-copy-only";

// The Prisma CLI reads DIRECT_URL before DATABASE_URL, and .env names the live wiki in both.
const LOCAL_ENV = { ...process.env, DATABASE_URL: LOCAL_DB, DIRECT_URL: LOCAL_DB };
const prisma = (...args) => execFileSync("npx", ["prisma", ...args], { cwd: ROOT, env: LOCAL_ENV, stdio: ["ignore", "ignore", "pipe"] });

let local;
const q = async (sql, params) => (await local.query(sql, params)).rows;

/** The live wiki's rows, read and never written: the connection itself refuses a write. */
async function live(reads) {
  process.loadEnvFile(resolve(ROOT, ".env"));
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: pgSsl });
  await client.connect();
  try {
    await client.query("BEGIN READ ONLY");
    const rows = {};
    for (const [table, sql, params] of reads) rows[table] = (await client.query(sql, params)).rows.map((r) => r.row);
    return rows;
  } finally { await client.end(); }
}

/** Starts the local wiki: the schema, every page, the history of the pages in `histories`, the ledger's days and the authors by name, never by wallet. */
export async function open(histories = []) {
  close();
  // What the dev server cached of the last render's wiki.
  rmSync(resolve(ROOT, ".next/studio/dev/cache/fetch-cache"), { recursive: true, force: true });
  prisma("dev", "--name", SERVER, "--db-port", String(DB_PORT), "--detach");
  prisma("db", "push", "--url", LOCAL_DB);
  local = new pg.Client({ connectionString: LOCAL_DB });
  await local.connect();
  for (const statement of searchTsvDdl('"WikiPage"').column) await q(statement);

  const rows = await live([
    ['"WikiPage"', `SELECT to_jsonb(p) - 'search_tsv' AS row FROM "WikiPage" p WHERE "siteId" = ''`],
    ['"WikiRevision"', `SELECT to_jsonb(r) AS row FROM "WikiRevision" r JOIN "WikiPage" p ON p.id = r."pageId" WHERE p."tagPath" || '/' || p.slug = ANY($1)`, [histories]],
    ["ledger_days", `SELECT to_jsonb(d) AS row FROM ledger_days d`],
    ["users", `SELECT jsonb_build_object('id', id, 'display_name', display_name, 'avatar_url', avatar_url, 'created_at', created_at, 'updated_at', updated_at) AS row FROM users`],
  ]);
  for (const [table, data] of Object.entries(rows)) {
    for (let i = 0; i < data.length; i += 50) {
      const batch = data.slice(i, i + 50), columns = Object.keys(batch[0]).map((c) => `"${c}"`).join(",");
      await q(`INSERT INTO ${table} (${columns}) SELECT ${columns} FROM jsonb_populate_recordset(NULL::${table}, $1)`, [JSON.stringify(batch)]);
    }
  }
}

/** Saves a page as another editor, off camera and before the server has read it: `change(content)` returns the new blocks. */
export async function editAs(name, tagPath, slug, change, message) {
  await q(`INSERT INTO users (id, display_name, created_at, updated_at) VALUES ($1, $2, now(), now())`, [`studio-${name.toLowerCase()}`, name]);
  const store = storeFor(local), page = await store.get(tagPath, slug);
  await store.save({ tagPath, slug, content: change(page.content), change: "patch", message, authorId: `studio-${name.toLowerCase()}`, baseVersion: page.version });
}

/** Ends the local wiki and deletes its files. */
export function close() {
  local?.end().catch(() => {});
  local = undefined;
  try { prisma("dev", "rm", "--force", SERVER); } catch { /* none running */ }
}

// The editor reads a wallet's $XRD from the ledger, so a film's editor holds a real address with enough: the wiki's own, as the header's wallet request names it.
const WALLET = () => process.env.NEXT_PUBLIC_RADIX_DAPP_DEFINITION_ADDRESS;

/** The session cookie of `name`, an account with a connected wallet, or with `wallet: false` one that signed in with a passkey. */
export async function account(name, { wallet = true } = {}) {
  const address = wallet ? WALLET() : null;
  const [{ id }] = await q(`INSERT INTO users (id, display_name, radix_address, created_at, updated_at) VALUES ($1, $2, $3, now(), now())
    ON CONFLICT (id) DO UPDATE SET display_name = $2 RETURNING id`, [`studio-${name.toLowerCase()}`, name, address]);
  // An earlier edit, so a save on camera is not greeted as a first contribution.
  await q(`INSERT INTO "WikiRevision" ("pageId", title, content, version, "changeType", "authorId") SELECT id, title, '[]', version, 'patch', $1 FROM "WikiPage" WHERE "tagPath" = '' AND slug = ''`, [id]);
  const day = 24 * 60 * 60;
  const token = await signSession({ userId: id, radixAddress: address, personaAddress: null, displayName: name }, new TextEncoder().encode(JWT_SECRET), day);
  await q(`INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (gen_random_uuid()::text, $1, $2, now() + interval '1 day')`, [id, createHash("sha256").update(token).digest("base64url")]);
  return { name: "radix_wiki_session", value: token };
}
