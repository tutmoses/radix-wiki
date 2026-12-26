// src/app/api/wiki/[[...path]]/route.ts

import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma/client';
import { pageUrl, pagePath } from '@/lib/utils';
import { slugifyHeading } from 'wiki-formant/headings';
import { SITE_URL, WIKI_LICENSE } from '@/lib/site';
import { findTagByPath, tagLabel, isValidTagPath, isAuthorOnlyPath, isLockedPage, canEditAuthorOnlyPage, deleteRight, getMetadataKeys } from '@/lib/tags';
import { checkBalance, balanceRefusal } from '@/lib/radix/balance';
import { listEnvelope, parsePagination } from 'wiki-formant/pagination';
import { requireAuth, cachedJson, tagged, CACHE, IP_LIMITS, type RouteContext } from '@/lib/api';
import { toListing } from 'wiki-formant/store';
import { searchResponse } from 'wiki-formant/wiki-tools';
import { isReservedSlug, parsePath } from '@/lib/path';
import { store, toWikiPage, withAuthor, withAuthors, deletePage, findDeletion, restoreRevision, resolveBlockData, loadPageHistory, getCategoryPages, revalidatePage, pageTag, routeTags, CORPUS_TAG, WIKI_READ, type StoredRow } from '@/lib/wiki';
import { blockIssues, leafBlocks, validateBlocks } from '@/lib/block-utils';
import { describeBlockIssues } from 'wiki-formant/validation';
import { blocksToMarkdown } from '@/lib/markdown';
import { markdownDocument } from 'wiki-formant/markdown';
import type { AuthSession, WikiPageInput, PageMetadata } from '@/types';
import { trackSearch } from '@/lib/track';
import { VARY_ACCEPT, markdownResponse, teachingNotFound, wantsMarkdown, json, errors, handleRoute } from 'wiki-formant/http';

type PathParams = { path?: string[] };

/**
 * A listing or search answer. The CDN holds a route handler by its `s-maxage`
 * alone, so each response here carries the tag of what it reads, which the
 * save that changes it expires (`revalidatePage`); a listing reads the corpus.
 */
const LISTING = { ...CACHE.short, ...routeTags(CORPUS_TAG) };

/**
 * A markdown twin: its own edge window, the tag a save expires, and an ETag off
 * the text. A page list, a feed and an event's "now on" change with no save of
 * the page that holds them, so a tag off the row would answer 304 to an agent
 * whose copy has the old ones. `updated` is the Last-Modified, null for a page
 * with one of those, since it could only date the save.
 */
const twinResponse = (request: NextRequest, text: string, tag: string, updated: Date | null) =>
  markdownResponse(request, { seed: [text], updated, headers: { ...CACHE.medium, ...routeTags(tag) } }, () => text);

const LOCKED_VERB = { edit: 'edited', restore: 'modified' } as const;

/** The refusal a write to a locked page, or to someone else's author-only page, gets; null when the write may go ahead. */
function writeRefusal(row: StoredRow, userId: string, verb: keyof typeof LOCKED_VERB): Response | null {
  if (isAuthorOnlyPath(row.tagPath) && !canEditAuthorOnlyPage(toWikiPage(row), userId)) {
    return errors.forbidden(`You can only ${verb} your own pages in this category`);
  }
  if (isLockedPage(row.tagPath, row.slug)) return errors.forbidden(`This page is locked and cannot be ${LOCKED_VERB[verb]}`);
  return null;
}

/** Whether a save was the editor's first revision anywhere. */
const isFirstRevision = async (session: AuthSession) =>
  (await prisma.wikiRevision.count({ where: { authorId: session.userId } })) === 1;

/**
 * Metadata as a write stores it. The banner travels as its own field and the
 * co-editor list is the author's alone to set, so neither can be written
 * through the free-form metadata a client sends.
 */
function storedMetadata(
  sent: PageMetadata | undefined,
  stored: Record<string, unknown>,
  { banner, editors }: { banner: string | null | undefined; editors: string[] | undefined },
): Record<string, unknown> | undefined {
  if (sent === undefined && banner === undefined && editors === undefined) return undefined;
  const { banner: _b, editors: _e, ...rest } = (sent ?? stored) as Record<string, unknown>;
  const next: Record<string, unknown> = { ...rest };
  const bannerValue = banner === undefined ? stored.banner : banner;
  const editorsValue = editors === undefined ? stored.editors : editors;
  if (typeof bannerValue === 'string' && bannerValue) next.banner = bannerValue;
  if (Array.isArray(editorsValue) && editorsValue.length) next.editors = editorsValue;
  return next;
}

/** The required-metadata gate, identical on create and on update. */
function metadataError(tagPath: string, metadata: PageMetadata | undefined) {
  const missing = getMetadataKeys(tagPath.split('/')).filter(k => k.required && !metadata?.[k.key]?.trim());
  return missing.length ? errors.badRequest(`Missing required metadata: ${missing.map(k => k.label).join(', ')}`) : null;
}

export async function GET(request: NextRequest, context: RouteContext<PathParams>) {
  const { path: rawPath } = await context.params;
  // A trailing `.md` on the last segment is the markdown request — that is
  // what the public `/:path*.md` rewrite forwards (Next drops a query string
  // written into a rewrite destination, so the extension carries the intent).
  const last = rawPath?.[rawPath.length - 1];
  const mdSuffix = Boolean(last?.endsWith('.md'));
  // The homepage's twin is /index.md: the `${url}.md` rule every other page
  // follows names no path on a bare origin.
  const path = mdSuffix && rawPath
    ? (rawPath.length === 1 && last === 'index.md' ? [] : [...rawPath.slice(0, -1), last!.slice(0, -3)])
    : rawPath;
  const parsed = parsePath(path, 'api');

  return handleRoute(async () => {
    const { searchParams } = new URL(request.url);

    // List mode
    if (!path?.length && (searchParams.has('page') || searchParams.has('pageSize') || searchParams.has('q') || searchParams.has('tagPath') || searchParams.has('sort') || searchParams.has('refs'))) {
      // Every page as a list block's picker offers it: its id, its title, and
      // where it lives.
      if (searchParams.has('refs')) {
        const rows = await prisma.wikiPage.findMany({ where: { siteId: '' }, select: { id: true, title: true, tagPath: true }, orderBy: { title: 'asc' } });
        return cachedJson(rows.map(r => ({ id: r.id, title: r.title, detail: r.tagPath || 'Homepage' })), LISTING);
      }

      // The plain twin of MCP `search_wiki`. The edge cache in front holds a
      // repeated query for 30s, so it is counted once in that window.
      const found = await searchResponse(request, WIKI_READ, { limit: IP_LIMITS.search, track: trackSearch, headers: LISTING });
      if (found) return found;

      const { page, pageSize } = parsePagination(searchParams);
      const tagPath = searchParams.get('tagPath');
      const sort = searchParams.get('sort') || 'updatedAt';

      // The same rule getRecentPages applies: a listing that names a path gets that
      // path, hidden or not; one that names none is asking what changed on the
      // wiki, and the answer to that is article space.
      const where = { siteId: '', tagPath: tagPath ?? { notIn: store.hidden } };

      // A path's pages by title are its category listing: the store's own query,
      // which reads numbers as numbers (guide 10 after guide 9).
      if (sort === 'title' && tagPath !== null) {
        const [items, total] = await Promise.all([
          store.list(tagPath, { sort: 'title', limit: pageSize, offset: (page - 1) * pageSize }),
          prisma.wikiPage.count({ where: { siteId: '', tagPath, slug: { not: '' } } }),
        ]);
        return cachedJson(listEnvelope(await withAuthors(items), total, page, pageSize), LISTING);
      }

      const orderBy = sort === 'title' ? { title: 'asc' as const } : { updatedAt: 'desc' as const };

      const [rows, total] = await Promise.all([
        prisma.wikiPage.findMany({ where, orderBy, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.wikiPage.count({ where }),
      ]);
      const pages = await withAuthors(rows.map(r => ({ ...toListing(r), metadata: (r.metadata ?? {}) as Record<string, unknown> })));

      return cachedJson(listEnvelope(pages, total, page, pageSize), LISTING);
    }

    if (parsed.type === 'invalid') return errors.notFound('Invalid path');

    // The teaching 404: the answer an agent that guessed a `.md` URL gets, with something to retry from.
    const noPage = (where: string) => teachingNotFound(
      `No page at "${where}".`,
      {
        map: `${SITE_URL}/llms.txt`,
        search: `${SITE_URL}/api/wiki?q=<term>`,
        categories: `${SITE_URL}/api/wiki?tagPath=`,
        note: 'Every page URL takes a ".md" suffix for its markdown twin, and the homepage\'s is /index.md. Paths are tagPath + slug, e.g. "contents/tech/core-concepts/utxo-model".',
      },
      CACHE.short['Cache-Control'],
    );

    // History mode — the uncached read, so a direct-DB script write shows up here
    // the moment it lands rather than after the `wiki` tag next revalidates.
    if (parsed.type === 'history') {
      const history = await loadPageHistory(parsed.tagPath, parsed.slug);
      if (!history) return errors.notFound('Page not found');
      return cachedJson(history, { ...CACHE.short, ...routeTags(pageTag(parsed.tagPath, parsed.slug)) });
    }

    // Only the wiki's own rows answer here. The app routes (charts, stats,
    // a token's detail) parse with the homepage's empty
    // tagPath and slug, and would otherwise fall through to the homepage row below.
    if (parsed.type !== 'homepage' && parsed.type !== 'category' && parsed.type !== 'page') {
      return noPage(path?.join('/') ?? '');
    }

    const row = await store.get(parsed.tagPath, parsed.slug);
    const page = row && await withAuthor(row);

    if (!page && parsed.type === 'homepage') return cachedJson(null, { ...CACHE.short, ...routeTags(CORPUS_TAG) });

    // A category with no hub article is still a page to a reader: the listing
    // the HTML shows. Its twin is that listing, or every section linked from a
    // crawler's copy of the wiki 404s.
    if (!page && parsed.type === 'category' && (mdSuffix || wantsMarkdown(request))) {
      const tag = findTagByPath(parsed.tagPath.split('/'));
      const sections = (tag?.children ?? []).filter(c => !c.hidden);
      const pages = await getCategoryPages(parsed.tagPath);
      // `cached` round-trips through JSON, so updatedAt arrives as a string whatever its type says.
      const updated = pages.reduce<Date | null>((d, p) => {
        const at = new Date(p.updatedAt);
        return !d || at > d ? at : d;
      }, null);
      const link = (title: string, url: string) => `- [${title.replace(/[[\]]/g, '\\$&')}](${url})`;
      const body = [
        tag?.description,
        sections.length && `## Sections\n\n${sections.map(c => link(c.name, `${SITE_URL}/${parsed.tagPath}/${c.slug}`)).join('\n')}`,
        pages.length && `## Pages\n\n${pages.map(p => link(p.title, pageUrl(p.tagPath, p.slug))).join('\n')}`,
      ].filter(Boolean).join('\n\n');
      const title = tagLabel(parsed.tagPath.split('/'));
      const text = markdownDocument({ title, url: `${SITE_URL}/${parsed.tagPath}`, updated, license: WIKI_LICENSE }, body);
      // No Last-Modified: a page deleted from the listing leaves its newest date where it was, or earlier.
      return twinResponse(request, text, pageTag(parsed.tagPath), null);
    }

    // The one 404 that is worth caching: a missing page is a hot path for crawlers.
    // It carries the page's tag, so the create that fills the address purges it.
    if (!page) return tagged(noPage(pagePath(parsed.tagPath, parsed.slug)), pageTag(parsed.tagPath, parsed.slug));

    // Agent-friendly text format: the `.md` twin, Accept negotiation, or an
    // explicit ?format=text. Real markdown, no component tags — dynamic
    // blocks are resolved so page lists render as link lists. This URL answers
    // two formats by Accept, so both answers carry `Vary: Accept`, or a shared
    // cache hands one client the other's.
    if (mdSuffix || wantsMarkdown(request)) {
      const content = await resolveBlockData(page.content ?? []);
      const projected = leafBlocks(content).some(b => b.type === 'list' || b.type === 'rssFeed' || b.type === 'events');
      // `last_verified` is the freshness signal an agent actually needs, so it rides in the frontmatter.
      const text = markdownDocument(
        { title: page.title, url: pageUrl(page.tagPath, page.slug), updated: page.updatedAt, lastVerified: page.lastVerifiedAt, license: WIKI_LICENSE, extra: { version: page.version } },
        blocksToMarkdown(content),
      );
      return twinResponse(request, text, pageTag(page.tagPath, page.slug), projected ? null : page.updatedAt);
    }

    return cachedJson(page, { ...CACHE.short, ...VARY_ACCEPT, ...routeTags(pageTag(page.tagPath, page.slug)), 'Last-Modified': page.updatedAt.toUTCString() });
  }, 'Failed to fetch');
}

export async function POST(request: NextRequest, context: RouteContext<PathParams>) {
  return handleRoute(async () => {
    const { path } = await context.params;
    const parsed = parsePath(path, 'api');

    // Restore revision
    if (parsed.type === 'history') {
      const auth = await requireAuth(request, { type: 'edit', tagPath: parsed.tagPath });
      if ('error' in auth) return auth.error;

      // A deleted page is restored from its snapshot, under the gates it had.
      const page = await store.get(parsed.tagPath, parsed.slug) ?? (await findDeletion(parsed.tagPath, parsed.slug))?.page;
      if (!page) return errors.notFound('Page not found');

      const refusal = writeRefusal(page, auth.session.userId, 'restore');
      if (refusal) return refusal;

      const { revisionId } = await request.json();
      if (!revisionId) return errors.badRequest('Revision ID required');

      const restored = await restoreRevision(page.tagPath, page.slug, revisionId, auth.session.userId);
      revalidatePage(page.tagPath, page.slug);
      return json({ success: true, version: restored.page.version });
    }

    // Create new page
    const body: WikiPageInput = await request.json();
    const { title, content, bannerImage, tagPath, metadata } = body;

    if (!title || !content) return errors.badRequest('Title and content required');
    if (!validateBlocks(content)) return errors.badRequest(`Invalid block structure: ${describeBlockIssues(blockIssues(content))}`);
    if (!tagPath || !isValidTagPath(tagPath.split('/'))) {
      return errors.badRequest('Valid tag path required');
    }

    const metaError = metadataError(tagPath, metadata);
    if (metaError) return metaError;

    const auth = await requireAuth(request, { type: 'create', tagPath });
    if ('error' in auth) return auth.error;

    // A sent slug is slugified as a rename's is: a `/` or `..` in it makes a row no path reaches.
    let slug = slugifyHeading(body.slug || title);
    // The empty slug is the category's own hub article, which a create never takes.
    if (!slug) return errors.badRequest('The title has no letters or digits to make a slug from: send a slug');
    // A reserved slug is taken the way an existing page's is: a title like
    // "History" would otherwise land on a URL that opens the category's history.
    if (isReservedSlug(tagPath, slug) || await store.get(tagPath, slug)) slug = `${slug}-${Date.now().toString(36)}`;

    const { page: row } = await store.save({
      tagPath, slug, title, content,
      metadata: storedMetadata(metadata, {}, { banner: bannerImage ?? null, editors: undefined }) ?? {},
      authorId: auth.session.userId,
    });
    const page = await withAuthor(row);

    revalidatePage(tagPath, slug);
    const isFirstContribution = await isFirstRevision(auth.session);
    return json({ ...page, isFirstContribution }, 201);
  }, 'Failed to create');
}

export async function PUT(request: NextRequest, context: RouteContext<PathParams>) {
  return handleRoute(async () => {
    const { path } = await context.params;
    const parsed = parsePath(path, 'api');

    // Only the wiki's own rows take a write, as GET answers only them: the app
    // routes (/charts, /stats, …) parse with the homepage's empty tagPath and
    // slug, so a PUT to one would otherwise save that row.
    if (parsed.type !== 'homepage' && parsed.type !== 'category' && parsed.type !== 'page') return errors.notFound('Invalid path');

    const auth = await requireAuth(request, { type: 'edit', tagPath: parsed.tagPath });
    if ('error' in auth) return auth.error;

    const body: Partial<WikiPageInput> & { revisionMessage?: string; newSlug?: string; editorIds?: string[]; verified?: boolean; baseVersion?: string } = await request.json();
    const { title, content, bannerImage, metadata, revisionMessage, newSlug, editorIds, verified, baseVersion } = body;

    if (content !== undefined && !validateBlocks(content)) {
      return errors.badRequest(`Invalid block structure: ${describeBlockIssues(blockIssues(content))}`);
    }

    const existing = await store.get(parsed.tagPath, parsed.slug);

    if (!existing) return errors.notFound('Page not found');

    // Only an article moves: the homepage and a hub article are their path's empty slug.
    const slugUpdate = parsed.type === 'page' && newSlug && newSlug !== existing.slug ? slugifyHeading(newSlug) : undefined;
    // A rename has no suffix to fall back on, so a reserved slug is refused outright.
    if (slugUpdate && isReservedSlug(existing.tagPath, slugUpdate)) return errors.badRequest('That slug belongs to a view or a subcategory of this section');

    const refusal = writeRefusal(existing, auth.session.userId, 'edit');
    if (refusal) return refusal;

    if (metadata !== undefined) {
      const metaError = metadataError(existing.tagPath, metadata);
      if (metaError) return metaError;
    }

    const isAuthor = existing.authorId === auth.session.userId;
    const nextMetadata = storedMetadata(metadata, existing.metadata, {
      banner: bannerImage,
      editors: isAuthor ? editorIds : undefined,
    });
    // The body is JSON, so a field it leaves out is absent, never undefined.
    const result = await store.save({
      tagPath: existing.tagPath, slug: existing.slug,
      ...(slugUpdate && { newSlug: slugUpdate }),
      ...(title !== undefined && { title }),
      ...(content !== undefined && { content }),
      ...(nextMetadata && { metadata: nextMetadata }),
      authorId: auth.session.userId,
      ...(revisionMessage !== undefined && { message: revisionMessage }),
      // The editor's word that the page's facts were checked against its
      // sources: it retires the freshness banner without an edit.
      ...(verified !== undefined && { verified }),
      ...(baseVersion !== undefined && { baseVersion }),
    });
    const page = await withAuthor(result.page);

    // A rename expires the old URL and the new one, which may hold a cached 404.
    revalidatePage(existing.tagPath, existing.slug, page.slug);
    const isFirstContribution = await isFirstRevision(auth.session);
    return json({ ...page, isFirstContribution });
  }, 'Failed to update');
}

export async function DELETE(request: NextRequest, context: RouteContext<PathParams>) {
  return handleRoute(async () => {
    const { path } = await context.params;
    const parsed = parsePath(path, 'api');

    if (parsed.type !== 'page') return errors.notFound('Invalid path');

    const auth = await requireAuth(request);
    if ('error' in auth) return auth.error;

    const existing = await store.get(parsed.tagPath, parsed.slug);
    if (!existing) return errors.notFound('Page not found');
    const right = deleteRight(toWikiPage(existing), auth.session.userId);
    if (right.kind === 'refused') return errors.forbidden(right.reason);
    if (right.kind === 'board') {
      const action = { type: 'edit', tagPath: existing.tagPath } as const;
      const check = await checkBalance(auth.session, action);
      if (check.status !== 'allowed') return balanceRefusal(check, action);
    }

    await deletePage(existing, auth.session.userId);
    revalidatePage(existing.tagPath, existing.slug);
    return json({ success: true });
  }, 'Failed to delete');
}
