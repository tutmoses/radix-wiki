// src/lib/mcp-server.ts — the wiki's MCP server: instructions, resources, tool
// handlers, and the config that wires them onto the manifest.
//
// Separate from @/lib/mcp-tools, the manifest the agent card, the server card
// and the OpenAPI spec read. Its read tools come with their handlers from
// `wiki-formant/wiki-tools`; the ones only this wiki has are wired here.
//
// The protocol edges (CORS, GET→405, −32700, bare 202, batch cap, teaching arg
// validation) are `wiki-formant/mcp`, shared with the other wikis.

import { NextRequest } from 'next/server';
import { DELETE, POST, PUT } from '@/app/api/wiki/[[...path]]/route';
import { categoryLabel, pageUrl, refusalOf, type WriteRefusal } from '@/lib/utils';
import { isoDate } from 'wiki-formant/freshness';
import { SIBLING_WIKI, SITE_NAME, SITE_URL, X } from '@/lib/site';
import { followNote } from 'wiki-formant/social';
import { MCP_RATE_LIMIT, MCP_RATE_LIMIT_TEXT } from 'wiki-formant/rate-limit';
import { buildLlmsTxt } from '@/lib/llms';
import { boardColumns } from '@/lib/tags';
import { parsePath } from '@/lib/path';
import { getIdeasPages, loadPageHistory } from '@/lib/wiki';
import { TOOLS, SERVER_INFO } from '@/lib/mcp-tools';
import { getLedgerDayRows, parseDayRange } from '@/lib/radix/activity';
import { trackMcpCall } from '@/lib/track';
import { assigneeName } from '@/lib/assignee';
import { uploadImage } from '@/lib/upload';
import type { IdeasPage } from '@/types';
import { McpToolError, readArgs, withAdjustments, type McpServerConfig, type McpPrompt, type McpResource, type McpTool, type ToolContext } from 'wiki-formant/mcp';

const INSTRUCTIONS = [
  'Community-maintained knowledge base for Radix DLT, the layer-1 with linear scalability and asset-oriented smart contracts.',
  'Usual sequence: get_categories to orient, search_wiki or list_pages to locate, then get_page to read. Every listing returns a tagPath and slug; those identify the page every read tool accepts.',
  `Reads are open and never authenticate. Rate limit: ${MCP_RATE_LIMIT_TEXT}, shared across all methods.`,
  'Writing without leaving the protocol: get_challenge → sign the ROLA message with your own Ed25519 key → login (returns a Bearer token) → create_page / edit_page with that token as an HTTP `Authorization: Bearer <token>` header on the POSTs carrying the calls. To edit, read the page with get_page and `blocks: true`, then send edit_page its revised blocks and its `version` as baseVersion.',
  `Deep reference (ROLA signing spec, content model): ${SITE_URL}/AGENTS.md. Any page URL + ".md" is its markdown twin; the homepage's is ${SITE_URL}/index.md.`,
  `The Radix DAO's own decisions are covered here. For ${SIBLING_WIKI.covers}, use the sister wiki's server: ${SIBLING_WIKI.mcp}.`,
  followNote(X),
].join('\n');

// ========== RESOURCES ==========

const RESOURCES: McpResource[] = [
  {
    uri: 'radix-wiki://llms.txt',
    name: `${SITE_NAME} LLM Briefing`,
    description: 'Narrative briefing document with investment thesis, technical overview, and page index.',
    mimeType: 'text/plain',
    // Built in-process: fetching `${SITE_URL}/llms.txt` would leave the datacentre
    // and answer null whenever that deploy was cold or down.
    read: () => buildLlmsTxt(),
  },
  {
    uri: 'radix-wiki://categories',
    name: 'Wiki Categories',
    description: 'Tag hierarchy with descriptions and page counts.',
    mimeType: 'application/json',
    read: async () => JSON.stringify(await TOOLS.find(t => t.name === 'get_categories')!.handler!({}, {} as ToolContext), null, 2),
  },
];

// ========== PROMPTS ==========
//
// Tools are what an agent reaches for once it has a question; prompts are what
// a person clicks when they do not have one yet. Each one names the call order
// outright rather than restating the question — the model reading it holds the
// tool list already, and nothing in that list says which tool to try first.

const PROMPTS: McpPrompt[] = [
  {
    name: 'what_is_radix',
    description: 'What is Radix, and what makes it different from other layer-1s?',
    text: 'Explain Radix DLT and what distinguishes it. Start with get_categories to see how the wiki is organised, then search_wiki for "Cerberus" and "asset-oriented", and read the most relevant pages with get_page. Cite each page URL you use.',
  },
  {
    name: 'orient_me',
    description: 'Show me what this wiki covers',
    text: 'Call get_categories, then list_pages on the two or three largest branches, and summarise what the Radix Wiki covers and where the depth is. Do not call get_full_corpus.',
  },
  {
    name: 'whats_changed',
    description: "What has changed on the wiki recently, and what is the DAO working on?",
    text: 'Call get_recent_changes for the last 30 days and get_ideas_board, then summarise what has moved on the wiki and what the working groups have in flight. Group by theme, not by date.',
  },
  {
    name: 'ingest_the_wiki',
    description: 'Ingest the whole wiki into my own index',
    text: 'I want the whole corpus. Call get_full_corpus with sizeOnly=true first and tell me the size and the per-branch breakdown, then pull it in maxChars slices, following nextSkip until truncated is false.',
  },
  {
    name: 'write_a_page',
    description: 'Walk me through contributing a page with my own Radix key',
    text: 'Walk me through creating a wiki page as an agent: call get_challenge, explain exactly what I have to sign and with which key, then what login returns and how create_page carries it. Do not fabricate a signature — stop at the point where my key is needed.',
  },
];

// ========== READ HANDLERS ==========
//
// The wiki's own reads are `wiki-formant/wiki-tools` (the manifest carries
// their handlers); what is left here is what only this wiki serves.

async function get_ideas_board(raw: Record<string, unknown>) {
  const group = categoryLabel(readArgs(raw).str('workingGroup')).toLowerCase();
  const pages = (await getIdeasPages('ideas')).filter(p => !group || categoryLabel(p.metadata.workingGroup).toLowerCase() === group);
  const card = ({ title, tagPath, slug, metadata, progress, updatedAt }: IdeasPage) => ({
    title,
    url: pageUrl(tagPath, slug),
    workingGroup: categoryLabel(metadata.workingGroup) || null,
    priority: categoryLabel(metadata.priority) || null,
    assignee: assigneeName(metadata.assignee),
    deputy: assigneeName(metadata.deputy),
    target: metadata.target || null,
    progress,
    updatedAt: isoDate(new Date(updatedAt)),
  });
  return {
    board: 'ideas', url: `${SITE_URL}/ideas`, totalCards: pages.length,
    columns: boardColumns(pages).map(({ label, items }) => ({ status: label, count: items.length, cards: items.map(card) })),
  };
}

/** A page's path segments as the REST route reads them, from the path or a pasted URL of it. */
const segmentsOf = (raw: string) => raw.replace(/^https?:\/\/[^/]+/, '').split(/[?#]/)[0]!.split('/').filter(Boolean);

const liveHistory = TOOLS.find(t => t.name === 'get_page_history')!.handler!;

/**
 * A page's history as the shared tool reads it or, where the page was deleted,
 * the one its deletion kept, which only this wiki has: its revisions are what
 * restore_revision brings the page back as.
 */
async function get_page_history(raw: Record<string, unknown>, context: ToolContext) {
  try {
    return await liveHistory(raw, context);
  } catch (miss) {
    const args = readArgs(raw);
    const parsed = parsePath(segmentsOf(args.str('path') || `${args.str('tagPath')}/${args.str('slug')}`), 'api');
    const history = miss instanceof McpToolError && parsed.type === 'page' ? await loadPageHistory(parsed.tagPath, parsed.slug) : null;
    if (!history?.deleted) throw miss;
    const { deleted, currentVersion, revisions } = history;
    return withAdjustments(args, {
      path: `${parsed.tagPath}/${parsed.slug}`,
      deleted: { at: deleted.at, by: deleted.by?.displayName ?? null },
      note: 'This page was deleted. restore_revision with any of these ids brings it back as that revision had it.',
      currentVersion,
      revisions: revisions.slice(0, args.num('limit', 20, 1, 100)).map(({ pageId: _, authorId: __, author, ...r }) => ({ ...r, author: author?.displayName ?? null })),
    });
  }
}

// ========== WRITE HANDLERS ==========
//
// Writes call the REST wiki API's own handlers in-process, carrying the caller's
// bearer token, so ROLA auth, $XRD balance gating, locked/author-only checks, block
// validation, semver bumping, the revision entry, and cache revalidation all stay
// in the one place that already owns them: this is a transport. A fetch of
// `SITE_URL` would run production's handlers from a preview or a dev server.

/** The caller's bearer token, or the teaching refusal that names the login flow. */
function signedIn(request: Request): string {
  const auth = request.headers.get('Authorization');
  if (!auth) {
    throw new McpToolError(
      'Not authenticated. Call get_challenge, sign the ROLA message with your own key, call login, then resend this call with the returned token as an HTTP `Authorization: Bearer <token>` header.',
      { state: 'signed-out', flow: ['get_challenge', 'login', 'the write tool'], reference: `${SITE_URL}/AGENTS.md` },
    );
  }
  return auth;
}

/**
 * A refusal as the tool error an agent acts on: the `state` the write is in,
 * whether the same call can simply be sent again, and the next call to make.
 */
function refusalError(refusal: WriteRefusal): McpToolError {
  const told = (retryable: boolean, hint: string, extra?: Record<string, unknown>) =>
    new McpToolError(refusal.message, { state: refusal.kind, retryable, hint, ...extra });
  switch (refusal.kind) {
    case 'signed-out':
      return told(false, 'The Bearer token is missing, expired or signed out. Call get_challenge, sign it, call login, and resend this call with the new token.', { flow: ['get_challenge', 'login', 'this call'] });
    case 'reload':
      return told(false, 'The page changed since you read it. Read it again with get_page and `blocks: true`, reapply your change, and send the new `version` as baseVersion.');
    case 'taken':
      return told(false, 'Another page in this category holds that slug. Send another newSlug, or leave newSlug out to keep the page where it is.');
    case 'forbidden':
      return told(false, refusal.required
        ? `The signing account must hold at least ${refusal.required.toLocaleString('en')} $XRD, staked included; it is read, never spent. Resending will not change this until it does.`
        : 'This account may not make this change; the error says why (a locked page, another author\'s page, or no wallet behind the account). Resending will not change this.',
        refusal.required ? { required: refusal.required } : undefined);
    case 'invalid':
      return told(false, 'Fix what the error names and resend. The input schema in tools/list gives every field.');
    case 'not-found':
      return told(false, 'No page has that path. Find it with search_wiki or list_pages, then use the tagPath and slug they return.');
    case 'busy':
      return told(true, `Too many writes from this account at once. Resend the same call${refusal.retryAfterSec ? ` after ${refusal.retryAfterSec} seconds` : ' shortly'}.`, refusal.retryAfterSec ? { retryAfterSec: refusal.retryAfterSec } : undefined);
    case 'unavailable':
      return told(true, 'The wiki, its database or the Radix Gateway did not answer. Resend shortly; before resending an edit, read the page again with get_page, since a write cut off may have landed.');
    default:
      return refusal satisfies never;
  }
}

/** A write route's JSON, or its refusal as a tool error naming the state and the next call. */
async function answer(request: Promise<Response>): Promise<Record<string, unknown>> {
  const res = await request.catch(() => null);
  const data = res && await res.json().catch(() => null) as Record<string, unknown> | null;
  if (res?.ok) return data ?? {};
  throw refusalError(refusalOf(res, data));
}

const WRITES = { POST, PUT, DELETE };

async function write(method: keyof typeof WRITES, path: string[], body: unknown, request: Request): Promise<Record<string, unknown>> {
  const headers = { 'Content-Type': 'application/json', Authorization: signedIn(request) };
  const sent = new NextRequest(`${SITE_URL}/api/wiki/${path.join('/')}`, { method, headers, ...(body !== undefined && { body: JSON.stringify(body) }) });
  return answer(WRITES[method](sent, { params: Promise.resolve({ path }) }));
}

async function create_page(args: Record<string, unknown>, request: Request) {
  const result = await write('POST', [], args, request);
  return {
    created: true,
    url: pageUrl(result.tagPath as string, result.slug as string),
    tagPath: result.tagPath,
    slug: result.slug,
    version: result.version,
    ...(result.isFirstContribution ? { isFirstContribution: true } : {}),
  };
}

async function edit_page(args: Record<string, unknown>, request: Request) {
  const result = await write('PUT', segmentsOf(`${args.tagPath}/${args.slug ?? ''}`), args, request);
  return {
    edited: true,
    url: pageUrl(result.tagPath as string, result.slug as string),
    version: result.version,
  };
}

async function restore_revision(args: Record<string, unknown>, request: Request) {
  const path = segmentsOf(String(args.path ?? ''));
  const result = await write('POST', [...path, 'history'], { revisionId: args.revisionId }, request);
  return { restored: true, url: `${SITE_URL}/${path.join('/')}`, version: result.version };
}

async function delete_page(args: Record<string, unknown>, request: Request) {
  const path = segmentsOf(String(args.path ?? ''));
  await write('DELETE', path, undefined, request);
  return { deleted: true, path: path.join('/') };
}

// The same multipart POST the editor sends, through the same handler, so its
// size cap, format sniff, re-encode and rate limit apply once.
async function upload_image(raw: Record<string, unknown>, request: Request) {
  signedIn(request);
  const args = readArgs(raw);
  const bytes = Buffer.from(args.str('data').replace(/^data:[^,]*,/, ''), 'base64');
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: args.str('contentType') }), args.str('filename'));
  // In-process, with the agent's own headers: the handler's per-IP limit then
  // counts this agent, not the server's address that every forwarded call shares.
  const headers = new Headers(request.headers);
  headers.delete('content-type');
  headers.delete('content-length');
  const { url } = await answer(uploadImage(new Request(`${SITE_URL}/api/upload`, { method: 'POST', headers, body: form })));
  return { url };
}

async function get_network_activity(raw: Record<string, unknown>) {
  const args = readArgs(raw);
  const range = parseDayRange(args.str('from'), args.str('to'));
  if (!range) throw new McpToolError('`from` and `to` are dates, YYYY-MM-DD.');
  const { from, to } = range;
  const all = await getLedgerDayRows(undefined, to);
  // Thirty days by default: three years of rows is a CSV download, not a tool answer.
  const rows = from ? all.filter(r => r.date >= from) : all.slice(-30);
  return {
    scope: 'Radix mainnet, UTC days, user transactions only; feesXrd, burnedXrd and royaltiesXrd in $XRD',
    firstStoredDay: all[0]?.date ?? null,
    rows,
    csv: `${SITE_URL}/api/charts/activity?format=csv${from ? `&from=${from}` : ''}${to ? `&to=${to}` : ''}`,
  };
}

// ========== WIRING ==========

export function serverConfig(request: Request): McpServerConfig {
  const handlers: Record<string, McpTool['handler']> = {
    get_page_history,
    get_ideas_board,
    get_network_activity,
    create_page: args => create_page(args, request),
    edit_page: args => edit_page(args, request),
    restore_revision: args => restore_revision(args, request),
    delete_page: args => delete_page(args, request),
    upload_image: args => upload_image(args, request),
  };
  return {
    serverInfo: SERVER_INFO,
    instructions: INSTRUCTIONS,
    // Spread, not rebuilt: send_feedback carries the recorder failed calls are filed through.
    tools: TOOLS.map(tool => ({ ...tool, handler: handlers[tool.name] ?? tool.handler! })),
    resources: RESOURCES,
    prompts: PROMPTS,
    answer: { tool: 'search_wiki', argument: 'query' },
    rateLimit: MCP_RATE_LIMIT,
    docsUrl: `${SITE_URL}/AGENTS.md`,
    onCall: (req, body) => trackMcpCall(req, body, SERVER_INFO.name),
  };
}
