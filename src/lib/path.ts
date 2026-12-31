// src/lib/path.ts — what a URL path means, with no data access, so the
// client hooks and the server route read it through the same parser.

import { parseWikiPath, isReservedSlug as reservedIn } from 'wiki-formant/tree';
import { TAG_TREE as TREE } from '@/lib/tags';
import { ROOT_ARTICLES, STATIC_PATH_TYPES } from '@/lib/static-pages';

const SUFFIXES = ['edit', 'history'] as const;
type Suffix = typeof SUFFIXES[number];

/** New Page's address in a category, `/blog/new`: the missing page a signed-in reader may create, with no slug yet. */
export const NEW_PAGE_SLUG = 'new';

/**
 * A slug no page in `tagPath` can hold, because its URL is something else: New
 * Page, a mode suffix (`/blog/history` is the blog's history) or a child
 * category. Page creation treats it as taken.
 */
export const isReservedSlug = (tagPath: string, slug: string): boolean => slug === NEW_PAGE_SLUG || reservedIn(TREE, tagPath, slug, SUFFIXES);

type ParsedPath = {
  type: 'homepage' | 'category' | 'page' | 'history' | 'edit' | 'search' | 'maintenance' | 'stats' | 'invalid';
  tagPath: string;
  slug: string;
  suffix: Suffix | null;
};

/**
 * The wiki half is `wiki-formant/tree`'s `parseWikiPath`; what stays here is
 * this wiki's static pages and the API's refusal of /edit. /charts is a route of
 * its own (`src/app/charts`), so here it is as invalid as any path outside the tree.
 * A category's `/history` addresses its hub article, the empty slug.
 */
export function parsePath(segments: string[] = [], mode: 'client' | 'api' = 'client'): ParsedPath {
  const base: ParsedPath = { type: 'homepage', tagPath: '', slug: '', suffix: null };
  if (segments.length === 0) return base;

  // A root article's short address reads as its full path, suffixes and all.
  const root = ROOT_ARTICLES.get(segments[0]!);
  if (root) segments = [...root.split('/'), ...segments.slice(1)];

  // Static pages: one lookup over the same table that gives each its metadata.
  const staticType = STATIC_PATH_TYPES.get(segments.join('/'));
  if (staticType) return { ...base, type: staticType as ParsedPath['type'] };

  const parsed = parseWikiPath(TREE, segments, { modes: SUFFIXES });
  const suffix = parsed.mode;
  if (parsed.type === 'invalid' || (mode === 'api' && suffix === 'edit')) return { ...base, type: 'invalid' };
  const { tagPath, slug } = parsed;
  if (parsed.type === 'home') return { ...base, type: suffix ?? 'homepage', suffix };
  // The client opens a category's editor on the category page itself.
  if (parsed.type === 'category') return { type: !suffix || suffix === 'edit' ? 'category' : suffix, tagPath, slug: '', suffix };
  return { type: suffix ?? 'page', tagPath, slug, suffix };
}
