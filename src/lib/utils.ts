// src/lib/utils.ts

import type { CSSProperties } from 'react';
import { openingText } from 'wiki-formant/text';
import { describe } from 'wiki-formant/metadata';
import { hashStr, seededRandom } from 'wiki-formant/seeded';
import { SITE_URL } from '@/lib/site';
import { ROOT_ADDRESS } from '@/lib/static-pages';
import type { PageMetadata } from '@/types';
import { conflictOf, type ReloadReason } from 'wiki-formant/save';
import { SIGN_IN_UNAVAILABLE } from 'wiki-formant/http';

/** Class names joined, the falsy ones dropped. A component's own look is a class in the components layer, so a caller's utility wins over it. */
export const cn = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

/**
 * A declared label as prose — "Blog" from "✍️ Blog", "In Progress" from
 * "🔵 In Progress". One rule for tag names and `select` option values alike:
 * both prefixes are the same convention, a decoration the schema carries that no
 * heading, badge, JSON-LD field or MCP row wants.
 *
 * The class is "everything up to the first letter or digit", not "the leading
 * emoji": ✍️ and ⚖️ are text-default codepoints wearing a variation
 * selector, so an emoji test misses them, and the ideas board's priorities
 * ("㆔ High", "㆓ Medium") are Unicode numerals, so \p{N} misses those.
 */
export const categoryLabel = (name?: string): string =>
  (name ?? '').replace(/^[^\p{Lu}\p{Ll}\p{Nd}]+/u, '').trim();

/** A wallet address cut to its ends. Empty for an account with no wallet, which signs in with a passkey. */
export function shortenAddress(address: string | null | undefined, chars: number = 6): string {
  if (!address) return '';
  return address.length <= chars * 2 ? address : `${address.slice(0, chars)}...${address.slice(-chars)}`;
}

/**
 * A page's URL path. Two rows carry an empty slug — the homepage and a category's
 * hub article — and both live at the path their tag path already names, so the
 * segments are joined rather than interpolated with a slash that has nothing after it.
 */
export const pagePath = (tagPath: string, slug: string): string => pageBase(tagPath, slug) || '/';

/** `pagePath` to append to (`/edit`, `/history`, after `/api/wiki`): empty for the homepage, whose path is the slash alone. */
export function pageBase(tagPath: string, slug: string): string {
  const path = [tagPath, slug].filter(Boolean).join('/');
  return path && `/${ROOT_ADDRESS.get(path) ?? path}`;
}

/** The one absolute URL for a page. Every export that advertises a page URL
 *  (llms.txt family, MCP rows, sitemap, blog.xml) goes through here. */
export function pageUrl(tagPath: string, slug: string): string {
  return `${SITE_URL}${pagePath(tagPath, slug)}`;
}

/**
 * When a page was published: a blog post's own `metadata.date` ("2026-08-02" or
 * "2026/03/15"), else the day its row was made. Anywhere else `date` is the day
 * of the event the page is about.
 */
export function publishedAt({ tagPath, metadata, createdAt }: { tagPath: string; metadata: unknown; createdAt: Date | string }): Date {
  const stated = tagPath === 'blog' ? new Date((metadata as PageMetadata).date?.replace(/\//g, '-') ?? '') : null;
  return stated && !isNaN(stated.getTime()) ? stated : new Date(createdAt);
}

/** A JSON body sent from the browser to one of the wiki's own routes. */
export const sendJson = (url: string, method: 'POST' | 'PUT' | 'PATCH', body: unknown) =>
  fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/**
 * What a sign-in step answered: its data, a refusal of the proof or passkey (a
 * fresh challenge, signed again, is the next move), or an outage, where nothing
 * was judged and the same attempt later is the next move. A request that never
 * reached the wiki, a 5xx and a 429 are outages, never refusals.
 */
export type SignInAnswer<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'refused'; reason: string }
  | { kind: 'unavailable'; reason: string };

export async function readSignIn<T>(request: Promise<Response>): Promise<SignInAnswer<T>> {
  const res = await request.catch(() => null);
  if (!res) return { kind: 'unavailable', reason: 'The request did not reach the wiki. Try again in a moment.' };
  const body = await res.json().catch(() => null) as { error?: unknown } | null;
  if (res.ok && body) return { kind: 'ok', data: body as T };
  const said = typeof body?.error === 'string' ? body.error : null;
  if (res.ok || res.status >= 500 || res.status === 429) {
    // A 500 names only its handler ("Auth error"), which reads as a verdict; a 503 or 429 says why.
    return { kind: 'unavailable', reason: (res.status === 503 || res.status === 429) && said ? said : SIGN_IN_UNAVAILABLE };
  }
  return { kind: 'refused', reason: said ?? 'Sign-in was refused.' };
}

/**
 * Why the wiki refused a write, read from the answer's status and the fields its
 * body names, never from the message's words or the client's own state. Each
 * kind has one next move, which the editors say to a person and the MCP write
 * tools to an agent:
 *   signed-out:  no session, or one that ended. Sign in again, then resend.
 *   reload:      the page moved on (`stale`) or went (`deleted`) since it was read. Read it again.
 *   taken:       another page holds the slug. Pick another.
 *   forbidden:   not for this account: a balance under the bar (`required`), a locked or someone else's page.
 *   invalid:     the request is wrong, as the message says. Fix it and resend.
 *   not-found:   no page at that path.
 *   busy:        over the write budget. Resend after `retryAfterSec`.
 *   unavailable: the wiki, its database or the Gateway did not answer, or the request never arrived. Resend shortly.
 */
export type WriteRefusal = { message: string } & (
  | { kind: 'signed-out' }
  | { kind: 'reload'; reason: ReloadReason }
  | { kind: 'taken' }
  | { kind: 'forbidden'; required: number | null }
  | { kind: 'invalid' }
  | { kind: 'not-found' }
  | { kind: 'busy'; retryAfterSec: number | null }
  | { kind: 'unavailable' }
);

/** `res` null is a request that never reached the wiki; `body` is its JSON, or null. */
export function refusalOf(res: Response | null, body: unknown): WriteRefusal {
  const b = (body ?? {}) as { error?: unknown; required?: unknown; retryAfterSec?: unknown };
  const said = typeof b.error === 'string' && b.error ? b.error : null;
  const status = res?.status ?? 0;
  const conflict = conflictOf(status, body as { conflict?: unknown } | null);
  if (status === 401) return { kind: 'signed-out', message: said && said !== 'Unauthorized' ? said : 'Your session has ended.' };
  if (conflict === 'stale' || conflict === 'deleted') return { kind: 'reload', reason: conflict, message: said ?? 'The page changed since it was read.' };
  if (conflict === 'taken') return { kind: 'taken', message: said ?? 'Another page already has that slug.' };
  if (status === 403) return { kind: 'forbidden', required: typeof b.required === 'number' ? b.required : null, message: said ?? 'This account may not make that change.' };
  if (status === 404) return { kind: 'not-found', message: said ?? 'There is no page at that path.' };
  if (status === 429) {
    const header = Number(res?.headers.get('Retry-After'));
    const retryAfterSec = typeof b.retryAfterSec === 'number' ? b.retryAfterSec : header > 0 ? header : null;
    return { kind: 'busy', retryAfterSec, message: said ?? 'Too many writes at once.' };
  }
  // A 503 says why; anything else at 5xx names only its handler ("Failed to update"), and nothing arriving says nothing.
  if (!res || status >= 500) return { kind: 'unavailable', message: status === 503 && said ? said : 'The wiki could not finish that just now. Try again in a moment.' };
  return { kind: 'invalid', message: said ?? `The wiki refused the request (${status}).` };
}

/** A refusal as a person reads it: the reason, and what to do next where the reason does not say. */
export function refusalText(refusal: WriteRefusal): string {
  switch (refusal.kind) {
    case 'signed-out': return `${refusal.message} Sign in again from the header, then try once more: nothing here is lost.`;
    case 'busy': return refusal.retryAfterSec ? `${refusal.message} Try again in ${refusal.retryAfterSec} seconds.` : refusal.message;
    case 'reload':
    case 'taken':
    case 'forbidden':
    case 'invalid':
    case 'not-found':
    case 'unavailable':
      return refusal.message;
    default: return refusal satisfies never;
  }
}

// ========== CONTENT SNIPPET ==========

/** The description a page publishes: the excerpt an editor wrote, else the opening
 *  content block. The meta description and the Article JSON-LD both read this, so
 *  a page cannot describe itself two ways. */
export function pageDescription(page: { metadata?: unknown; content?: unknown } | null | undefined): string {
  const excerpt = (page?.metadata as Record<string, unknown> | null | undefined)?.excerpt;
  return describe((typeof excerpt === 'string' && excerpt) || openingText(page?.content));
}

// ========== GENERATIVE BANNER ==========
// [dark base, mid accent, bright accent]
const CATEGORY_PALETTES: Record<string, [string, string, string]> = {
  'contents/tech':    ['#1e1b4b', '#4f46e5', '#818cf8'], // indigo
  'developers':       ['#052e16', '#059669', '#6ee7b7'], // emerald
  'ecosystem':        ['#451a03', '#d97706', '#fcd34d'], // amber
  'blog':             ['#450a0a', '#dc2626', '#fca5a5'], // red
  'contents/history': ['#2e1065', '#7c3aed', '#c4b5fd'], // purple
  'ideas':            ['#083344', '#0891b2', '#67e8f9'], // cyan
};
const DEFAULT_PALETTE: [string, string, string] = ['#3b1520', '#c06a73', '#ff9da0'];

/** [dark base, mid accent, bright accent] for a tag path, falling back to the default palette. */
export function paletteFor(tagPath: string): [string, string, string] {
  return Object.entries(CATEGORY_PALETTES).find(([k]) => tagPath.startsWith(k))?.[1] ?? DEFAULT_PALETTE;
}

/** A category's palette as the custom properties `wiki-formant/banner` draws its art in: the gradient from the dark base to the mid accent at 60%, the shapes in the two accents. */
export function bannerPalette(tagPath: string): CSSProperties {
  const [base, mid, bright] = paletteFor(tagPath);
  return { '--banner-from': base, '--banner-to': `${mid}99`, '--banner-mid': mid, '--banner-ink': bright } as CSSProperties;
}

// ========== IDENTICON ==========

export function generateIdenticon(address: string): { cells: boolean[]; fg: string; bg: string } {
  const h = hashStr(address);
  const cells: boolean[] = [];
  for (let i = 0; i < 15; i++) cells.push(((h >> (i % 30)) & 1) === 1);
  const rand = seededRandom(h);
  const hue = Math.floor(rand() * 360);
  return { cells, fg: `hsl(${hue}, 65%, 65%)`, bg: `hsl(${hue}, 25%, 20%)` };
}

const RADIX_ACCOUNT_RE = /^account_(rdx|tdx_2_)1[a-z0-9]{50,}$/;

/** The tip-jar address, trimmed and checked; shared by the block view and its editor. */
export function tipAddress(raw: string | undefined) {
  const address = (raw || '').trim();
  return { address, isValid: RADIX_ACCOUNT_RE.test(address) };
}
