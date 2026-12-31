// src/app/[[...path]]/PageContent.tsx

'use client';

import { useMemo, type ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { Pencil, Plus, Rss } from 'lucide-react';
import { BlockRenderer, findInfobox, infoboxHasContent, InfoboxSidebar, PageCard, pageCover } from '@/components/BlockRenderer';
import { UserAvatar } from '@/components/UserAvatar';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { Queried } from '@/components/Queried';
import { NewsTicker } from '@/components/NewsTicker';
import { AuthRequired } from '@/components/AuthRequired';
import { ClaimRoles } from './ClaimRoles';
import { CardProgress, isOverdue } from '@/components/CardProgress';
import { checklistProgress } from '@/lib/checklist';
import { Button } from '@/components/ui';
import { useAuth } from '@/hooks';
import { bannerPalette, categoryLabel, pageBase, pagePath } from '@/lib/utils';
import { PageBanner } from 'wiki-formant/banner';
import { seeAlsoHeading, slugifyHeading } from 'wiki-formant/headings';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import { AGO, useNow } from '@/lib/now';
import { NEW_PAGE_SLUG } from '@/lib/path';
import { findTagByPath, getSortOrder, isWithin } from '@/lib/tags';
import { taxonomy, type SharedFacet } from '@/lib/taxonomy';
import { freshnessBanner, relativeTime } from 'wiki-formant/freshness';
import { ArticleMeta, CategoryListing, PageWithInfobox, RelatedPages as SeeAlso, SectionIndex } from 'wiki-formant/react-server';
import { RailHeadings } from 'wiki-formant/react';
import { pageHeadings } from '@/lib/html';
import type { NewsItem } from '@/lib/news';
import { categorySort, narrowPages, type CategoryQuery, type CategorySection, type CategorySort } from 'wiki-formant/category';
import { defaultHref } from 'wiki-formant/taxonomy';
import type { CardPage, WikiPage } from '@/types';

const LazyPageEditor = dynamic(() => import('./PageEditor'), {
  ssr: false,
  loading: () => <div className="h-64 skeleton" />,
});

// An Ideas card's replies, read in the browser: the card itself stays cached.
const Discussion = dynamic(() => import('@/components/Discussion').then(m => m.Discussion), { ssr: false, loading: () => <div className="h-32 skeleton" /> });

// ========== PAGE META (foot line) ==========
// The page's provenance line, its revision count the way into its history. Its
// own component, so the clock it reads re-renders this line and not the article.
function PageMeta({ page }: { page: WikiPage }) {
  const now = useNow();
  return (
    <ArticleMeta
      updatedLabel={`Last updated ${relativeTime(page.updatedAt, now, AGO)}`}
      version={page.version}
      revisions={page.revisionCount ?? 0}
      historyHref={`${pageBase(page.tagPath, page.slug)}/history`}
      link={Link}
      verified={page.lastVerifiedAt}
      cite={{ publisher: SITE_NAME, title: page.title, date: page.updatedAt, url: `${SITE_URL}${pagePath(page.tagPath, page.slug)}` }}
    >
      {page.author && (
        <span className="row">
          <UserAvatar seed={page.author.id} avatarUrl={page.author.avatarUrl} size="sm" />
          <span className="truncate">{page.author.displayName || page.author.shortAddress}</span>
        </span>
      )}
    </ArticleMeta>
  );
}

/** Edit, beside a page's trail, for whoever is signed in. */
function EditLink({ href }: { href: string }) {
  const { isAuthenticated } = useAuth();
  return isAuthenticated && <Link href={href} prefetch={false} className="page-action" aria-label="Edit" title="Edit"><Pencil size={16} aria-hidden /></Link>;
}

// ========== BANNER ==========
/** A page without a picture of its own is headed by art seeded by its address, in its section's palette: the art every link to it wears (`pageCover`). */
export function Banner({ src, title, href = '/', actions, children }: { src?: string | null; title?: string; href?: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <PageBanner
      seed={href}
      className="banner-container"
      {...(!src && { style: bannerPalette(href.slice(1)) })}
      picture={src ? <Image src={src} alt={title ? `${title} banner` : 'Page banner'} fill className="banner-image" sizes="100vw" priority /> : null}
    >
      {children && <div className="banner-overlay-left">{children}</div>}
      {actions}
    </PageBanner>
  );
}

// ========== SECTION INDEX ==========
interface PageRef { title: string; href: string }

/**
 * Feeds a category actually publishes, linked because browser auto-discovery is no
 * way for a reader who wants the weekly by mail or in a reader.
 */
const CATEGORY_FEEDS: Record<string, { href: string; label: string }[]> = {
  blog: [
    { href: '/week-in-review.xml', label: 'Week in Review' },
    { href: '/blog.xml', label: 'All posts' },
  ],
};

function SubscribeRow({ tagPath }: { tagPath: string }) {
  const feeds = CATEGORY_FEEDS[tagPath];
  if (!feeds) return null;
  return (
    <div className="subscribe-row">
      <span className="subscribe-label">Subscribe:</span>
      {feeds.map(feed => (
        <a key={feed.href} href={feed.href} className="subscribe-link">
          <Rss size={13} aria-hidden />{feed.label}
        </a>
      ))}
    </div>
  );
}

function CategoryHero({ description, mainArticle }: { description: string | undefined; mainArticle: PageRef | null }) {
  if (!description && !mainArticle) return null;
  return (
    <div className="category-hero">
      {description && <p className="text-text-muted text-lg">{description}</p>}
      {mainArticle && (
        <p className="category-main-article">
          The main article for this category is <Link href={mainArticle.href} className="link">{mainArticle.title}</Link>.
        </p>
      )}
    </div>
  );
}

/** What an edit URL opened without a session says. */
const EDIT_AUTH = { title: 'Connect your wallet to edit', reason: 'Editing needs a connected Radix wallet holding the $XRD minimum for this page.' };

// ========== HOMEPAGE VIEW ==========
export function HomepageView({ page, news = [] }: { page: WikiPage | null; news?: NewsItem[] }) {
  const content = page?.content ?? [];
  // The homepage's h1 is for screen readers only, so its "On this page" opens on
  // the prose's sections rather than the title.
  const headings = useMemo(() => pageHeadings('', page?.content ?? []), [page]);

  const infobox = findInfobox(content);
  const mainBlocks = infobox ? content.filter(b => b.type !== 'infobox') : content;

  return (
    <div className="stack">
      <RailHeadings headings={headings} />
      <Banner src={page?.bannerImage ?? null} title="Homepage">
        <div className="row justify-end"><EditLink href="/edit" /></div>
        <h1 className="sr-only">Radix ($XRD) – The Radix DLT Crypto Wiki</h1>
      </Banner>
      <NewsTicker items={news} />
      <PageWithInfobox infobox={infobox && infoboxHasContent(infobox) && <InfoboxSidebar block={infobox} title={SITE_NAME} />}>
        <div className="stack">
          <BlockRenderer content={mainBlocks} />
          <div className="row justify-center"><Link href="/contents"><Button variant="secondary" size="lg">Browse Content</Button></Link></div>
          {page && <PageMeta page={page} />}
        </div>
      </PageWithInfobox>
    </div>
  );
}

/**
 * `noun` names what the category holds – a board of ideas creates an Idea, not a Page.
 * Straight to the editor: the slug comes from the title there, in the one field that
 * edits it.
 */
export function NewPageControl({ tagPath, noun = 'Page' }: { tagPath: string; noun?: string }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) return null;
  return <Link href={`/${tagPath}/${NEW_PAGE_SLUG}`} prefetch={false}><Button size="sm"><Plus size={16} />New {noun}</Button></Link>;
}

// ========== CATEGORY VIEW ==========
/** A category's pages, narrowed and ordered by the query string. */
function CategoryPages({ tagPath, name, pages, query }: { tagPath: string[]; name: string; pages: Record<CategorySort, CardPage[]>; query: CategoryQuery }) {
  const fallback = getSortOrder(tagPath);
  const sort = categorySort(query, fallback);
  const listing = narrowPages(taxonomy, tagPath.join('/'), pages[sort], query, { sort, fallback });
  return (
    <CategoryListing listing={listing} name={name} link={Link}>
      {listing.pages.length > 0 && (
        <div className="category-grid">
          {listing.pages.map(p => <PageCard key={p.id} page={p} listed />)}
        </div>
      )}
    </CategoryListing>
  );
}

export function CategoryView({ tagPath, pages, subcategories, mainArticle, hub, news, nowMs }: {
  tagPath: string[];
  /** The category's own pages, in each order they can be read in. */
  pages: Record<CategorySort, CardPage[]>;
  subcategories: CategorySection[]; mainArticle: PageRef | null; hub: WikiPage | null;
  /** The ticker under the hub's banner. */
  news: NewsItem[];
  /** Server clock, so a hub's freshness notice cannot differ between SSR and hydration. */
  nowMs: number;
}) {
  const pathStr = tagPath.join('/');
  const tag = findTagByPath(tagPath);
  const title = tag?.name || tagPath.at(-1) || '';
  const controlItems = <><SubscribeRow tagPath={pathStr} /><NewPageControl tagPath={pathStr} /></>;
  // The page title already names the category and the results bar names what the
  // listing holds, so neither draws a visible heading — the outline they need is
  // carried by the section cards' own h2 and the listing's sr-only one.
  // A hub's title sits in its banner, so its controls ride above whichever comes first.
  const hubControls = <div className="row-lg justify-end empty:hidden">{controlItems}</div>;
  // A category with no pages of its own and no subcategories still needs to
  // say so, and to offer the create control.
  const name = categoryLabel(tag?.name ?? '') || tagPath.at(-1) || 'this section';
  const listing = (pages.title.length > 0 || (!hub && subcategories.length === 0)) && (
    <div className="stack">
      {hub && hubControls}
      <Queried>{query => <CategoryPages tagPath={tagPath} name={name} pages={pages} query={query} />}</Queried>
    </div>
  );
  const sections = subcategories.length > 0 && (
    <section className="stack-sm" aria-label="Sections">
      {hub && !listing && hubControls}
      {/* Each subcategory lists what it holds, so a container category names its pages rather than a second page of cards. */}
      <SectionIndex link={Link} cover={pageCover} groups={subcategories.map(child => ({
        title: child.name, href: child.href, blurb: child.description, count: child.total, pages: child.links,
        more: child.total === 0 ? 'Browse section →' : `All ${child.total} page${child.total === 1 ? '' : 's'} →`,
      }))} />
    </section>
  );

  // The hub article owns the page — banner, title, infobox — and the section
  // index and listing become its last sections, the way a Wikipedia article
  // carries its category.
  if (hub) {
    return (
      <PageViewContent
        page={hub}
        related={{ pages: [], sharedFacet: null }}
        series={null}
        news={news}
        nowMs={nowMs}
        sections={sections || null}
        listing={listing || null}
      />
    );
  }

  return (
    <div className="stack">
      <Breadcrumbs path={tagPath} />
      <div className="spread">
        <h1 id={slugifyHeading(title)}>{title}</h1>
        <div className="row-lg">{controlItems}</div>
      </div>
      <CategoryHero description={tag?.description} mainArticle={mainArticle} />
      {sections}
      {listing}
    </div>
  );
}

// ========== SEE ALSO ==========
type RelatedPage = Pick<WikiPage, 'id' | 'title' | 'slug' | 'tagPath' | 'bannerImage'> & { snippet: string };
/** `sharedFacet` names the axis the ranking found in common, so the heading can be the way into the whole set. */
export type RelatedPages = { pages: RelatedPage[]; sharedFacet: SharedFacet | null };

// ========== PAGE VIEW (Read-only) ==========
function PageViewContent({ page, related, series, news, sections, listing, nowMs }: { page: WikiPage; related: RelatedPages; series: PageRef | null; news: NewsItem[]; sections?: ReactNode; listing?: ReactNode; nowMs: number }) {
  const blocks = page.content ?? [];
  const infobox = findInfobox(blocks);
  const showInfobox = infoboxHasContent(infobox, page.metadata, page.tagPath);
  // The synthetic freshness notice defers to an author-placed outdated banner.
  const hasOutdatedBanner = blocks.some(b => b.type === 'banner' && b.variant === 'outdated');
  const fresh = hasOutdatedBanner ? null : freshnessBanner(page, nowMs, { against: 'current sources and the live ledger' });
  const sectionName = categoryLabel(findTagByPath(page.tagPath.split('/'))?.name ?? '') || page.tagPath;
  const seeAlso = related.sharedFacet ? `More ${related.sharedFacet.value} in ${sectionName}` : `More from ${sectionName}`;
  const hasSeeAlso = related.pages.length > 0;
  const headings = useMemo(
    () => pageHeadings(page.title, blocks, { references: true, after: hasSeeAlso ? [seeAlsoHeading(seeAlso)] : [] }),
    [page.title, blocks, hasSeeAlso, seeAlso],
  );
  const mainBlocks = [...(fresh ? [fresh] : []), ...blocks.filter(b => b.type !== 'infobox')];
  const viewPath = pagePath(page.tagPath, page.slug);

  // Everything after the prose. On a hub it moves below the listing, so the page
  // reads article → the pages in it → provenance.
  const tail = (
    <>
      {/* An Ideas card's replies follow it, as a forum topic's do. */}
      {isWithin(page.tagPath, 'ideas') && <Discussion pageId={page.id} />}
      {/* The heading *is* the link: it names what these pages have in common and
          opens the filtered category holding the rest. */}
      <SeeAlso
        link={Link}
        pages={related.pages.map(p => ({ href: pagePath(p.tagPath, p.slug), title: p.title, detail: p.snippet, picture: p.bannerImage }))}
        cover={pageCover}
        heading={seeAlso}
        href={defaultHref(page.tagPath, related.sharedFacet ? { filters: { [related.sharedFacet.key]: related.sharedFacet.value } } : {})}
      />
      <PageMeta page={page} />
    </>
  );

  // A category's section index sits where a table of contents sits: after the
  // lead, before the body, so a long hub does not park it below everything else.
  const leadEnd = mainBlocks.findIndex(b => b.type === 'content') + 1;

  return (
    <article className="stack">
      <RailHeadings headings={headings} />
      <Banner src={page.bannerImage} title={page.title} href={viewPath}>
        <Breadcrumbs
          path={[...page.tagPath.split('/'), page.slug].filter(Boolean)} leafTitle={page.title}
          actions={<EditLink href={`${viewPath}/edit`} />}
        />
        <h1 id={slugifyHeading(page.title)}>{page.title}</h1>
      </Banner>
      <NewsTicker items={news} />
      <PageWithInfobox infobox={showInfobox && (
        <InfoboxSidebar block={infobox ?? { id: '__infobox__', type: 'infobox', blocks: [] }} title={page.title} metadata={page.metadata} tagPath={page.tagPath} series={series}>
          {/* An Ideas card's progress, deadline and roles, under its facts. */}
          {isWithin(page.tagPath, 'ideas') && (
            <>
              <CardProgress progress={checklistProgress(page.content)} long />
              {isOverdue(page.metadata, nowMs) && <span className="text-error text-small">Past its target date</span>}
              <ClaimRoles page={page} />
            </>
          )}
        </InfoboxSidebar>
      )}>
        <div className="stack">
          {sections ? (
            <>
              <BlockRenderer content={mainBlocks.slice(0, leadEnd)} />
              {sections}
              <BlockRenderer content={mainBlocks.slice(leadEnd)} />
            </>
          ) : <BlockRenderer content={mainBlocks} />}
          {!listing && tail}
        </div>
      </PageWithInfobox>
      {/* Full width, not nested in the article column: a card grid and a facet
          rail don't fit beside an infobox. */}
      {listing && <>{listing}<div className="stack">{tail}</div></>}
    </article>
  );
}

// ========== PAGE VIEW WRAPPER ==========
export function PageView({ page, tagPath, slug, isEditMode, related = { pages: [], sharedFacet: null }, series = null, news = [], nowMs }: { page: WikiPage | null; tagPath: string; slug: string; isEditMode: boolean; related?: RelatedPages; series?: PageRef | null; news?: NewsItem[]; nowMs: number }) {
  const { status } = useAuth();
  const viewPath = pagePath(tagPath, slug);

  if (isEditMode && status !== 'signed-in') return <AuthRequired status={status} {...EDIT_AUTH} backHref={viewPath} />;
  // Keyed, so another page, or a new version of this one, opens a fresh form.
  if (!page || isEditMode) return <LazyPageEditor key={page ? `${page.id}@${page.version}` : viewPath} page={page} tagPath={tagPath} slug={slug} />;
  return <PageViewContent page={page} related={related} series={series} news={news} nowMs={nowMs} />;
}
