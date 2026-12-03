// src/app/[[...path]]/PageContent.tsx

'use client';

import { useState, useMemo, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { ArrowRight, Plus, ArrowDownAZ, RefreshCw, Rss, SlidersHorizontal } from 'lucide-react';
import { BlockRenderer, findInfobox, infoboxHasContent, InfoboxSidebar, pageCover } from '@/components/BlockRenderer';
import { UserAvatar } from '@/components/UserAvatar';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { PageActions } from '@/components/PageActions';
import { NewsTicker } from '@/components/NewsTicker';
import { AuthRequired } from '@/components/AuthRequired';
import { ClaimRoles } from './ClaimRoles';
import { CardProgress, isOverdue } from '@/components/CardProgress';
import { checklistProgress } from '@/lib/checklist';
import { Button } from '@/components/ui';
import { useAuth, useStore } from '@/hooks';
import { bannerPalette, categoryLabel, cn, pagePath } from '@/lib/utils';
import { Covered, PageBanner } from 'wiki-formant/banner';
import { describe } from 'wiki-formant/metadata';
import { openingText } from 'wiki-formant/text';
import { seeAlsoHeading, slugifyHeading } from 'wiki-formant/headings';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import { AGO, useNow } from '@/lib/now';
import { findTagByPath, isWithin, type SortOrder } from '@/lib/tags';
import { categoryHref, type Control, type FacetControlGroup, type FacetFilters, type SharedFacet } from '@/lib/taxonomy';
import { freshnessBanner, relativeTime } from 'wiki-formant/freshness';
import { ArticleMeta, FacetBar, FacetSummary, RelatedPages as SeeAlso, SectionIndex } from 'wiki-formant/react-server';
import { RailHeadings } from 'wiki-formant/react';
import { pageHeadings } from '@/lib/html';
import type { NewsItem } from '@/lib/news';
import type { WikiPage } from '@/types';
import type { Block } from '@/types/blocks';

const LazyPageEditor = dynamic(() => import('./PageEditor'), {
  ssr: false,
  loading: () => <div className="h-64 skeleton" />,
});

const HistoryView = dynamic(() => import('@/components/HistoryView'), {
  ssr: false,
  loading: () => <div className="h-64 skeleton" />,
});

export { HistoryView };

// ========== PAGE META (foot line) ==========
// The page's provenance line. The revision count is text: the History link
// beside the breadcrumb is the way in. Its own component, so the clock it reads
// re-renders this line and not the article.
function PageMeta({ page }: { page: WikiPage }) {
  const now = useNow();
  return (
    <ArticleMeta
      updatedLabel={`Last updated ${relativeTime(page.updatedAt, now, AGO)}`}
      version={page.version}
      revisions={page.revisionCount ?? 0}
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

// ========== BANNER ==========
/** A page without a picture of its own is headed by art seeded by its address, in its section's palette: the art every link to it wears (`pageCover`). */
export function Banner({ src, title, href = '/', actions, children }: { src?: string | null; title?: string; href?: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <PageBanner
      seed={href}
      className="banner-container"
      style={src ? undefined : bannerPalette(href.slice(1))}
      picture={src && <Image src={src} alt={title ? `${title} banner` : 'Page banner'} fill className="banner-image" sizes="100vw" priority />}
    >
      {children && <div className="banner-overlay-left">{children}</div>}
      {actions}
    </PageBanner>
  );
}

// ========== SORT TOGGLE ==========
const SORT_OPTIONS: { value: SortOrder; label: string; icon: typeof ArrowDownAZ }[] = [
  { value: 'title', label: 'A–Z', icon: ArrowDownAZ },
  { value: 'recent', label: 'Recent', icon: RefreshCw },
];

export function SortToggle({ sort, tagPath, filters = {}, letter }: { sort: SortOrder; tagPath: string; filters?: FacetFilters; letter?: string }) {
  const router = useRouter();
  return (
    <div className="toggle-group-sm">
      {SORT_OPTIONS.map(o => (
        <button key={o.value} className={cn('toggle-option-sm', sort === o.value && 'bg-accent text-text-inverted')}
          onClick={() => router.push(categoryHref(tagPath, { sort: o.value, filters, letter }))} title={o.label}><o.icon size={14} /></button>
      ))}
    </div>
  );
}

// ========== SECTION INDEX ==========
interface PageRef { title: string; href: string }
export interface SubcategorySummary {
  name: string; href: string; description?: string;
  /** Pages anywhere in this subcategory's subtree. */
  total: number;
  /** What its group lists: its first few articles, then its sections. */
  links: (PageRef & { picture?: string | null })[];
}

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

function CategoryHero({ description, mainArticle }: { description?: string; mainArticle: PageRef | null }) {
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

// ========== CATEGORY RESULTS BAR ==========
/**
 * One line above the grid: how much of the category you are looking at, and the
 * two controls that change it. The sentence and its Clear link are
 * `wiki-formant/react-server`'s, shared with the other wikis.
 */
function ResultsBar({ name, tagPath, total, shown, sort, filters, letter, clearHref, hasRail, filtersOpen, onToggleFilters }: {
  name: string; tagPath: string; total: number; shown: number; sort: SortOrder;
  filters: FacetFilters; letter?: string; clearHref?: string; hasRail: boolean; filtersOpen: boolean; onToggleFilters: () => void;
}) {
  const narrowed = Object.keys(filters).length + (letter ? 1 : 0);
  return (
    <div className="results-bar">
      <FacetSummary
        shown={shown} total={total} name={name} link={Link}
        clearHref={clearHref}
      />
      <div className="row">
        {hasRail && (
          <button type="button" className={cn('filter-toggle', narrowed > 0 && 'filter-toggle-active')} onClick={onToggleFilters} aria-expanded={filtersOpen}>
            <SlidersHorizontal size={14} />Filters{narrowed > 0 && ` · ${narrowed}`}
          </button>
        )}
        {total > 1 && <SortToggle sort={sort} tagPath={tagPath} filters={filters} letter={letter} />}
      </div>
    </div>
  );
}

/** What an edit URL opened without a session says. */
const EDIT_AUTH = { title: 'Connect your wallet to edit', reason: 'Editing needs a connected Radix wallet holding the $XRD minimum for this page.' };

// ========== HOMEPAGE VIEW ==========
export function HomepageView({ page, news = [] }: { page: WikiPage | null; news?: NewsItem[] }) {
  const { isAuthenticated } = useAuth();
  const connect = useStore(s => s.connect);
  const content = page?.content ?? [];
  // The homepage's h1 is for screen readers only, so its "On this page" opens on
  // the prose's sections rather than the title.
  const headings = useMemo(() => pageHeadings('', page?.content ?? []), [page]);

  const infobox = findInfobox(content);
  const mainBlocks = infobox ? content.filter(b => b.type !== 'infobox') : content;

  const mainContent = (
    <>
      <BlockRenderer content={mainBlocks} />
      <div className="row-lg justify-center flex-wrap">
        {!isAuthenticated && <Button size="lg" variant="primary" onClick={connect}>Connect Radix Wallet<ArrowRight size={18} /></Button>}
        <Link href="/contents"><Button variant="secondary" size="lg">Browse Content</Button></Link>
      </div>
    </>
  );

  return (
    <div className="stack">
      <RailHeadings headings={headings} />
      <Banner src={page?.bannerImage} title="Homepage">
        <PageActions className="justify-end" editHref={isAuthenticated ? '/edit' : undefined} historyHref="/history" />
        <h1 className="sr-only">Radix ($XRD) – The Radix DLT Crypto Wiki</h1>
      </Banner>
      <NewsTicker items={news} id="latest-news" />
      {infobox && infoboxHasContent(infobox) ? (
        <div className="page-with-infobox">
          <div className="page-main-content stack">{mainContent}</div>
          <InfoboxSidebar block={infobox} title={SITE_NAME} />
        </div>
      ) : (
        mainContent
      )}
    </div>
  );
}

// ========== CATEGORY LISTING ==========
/**
 * `noun` names what the category holds – a board of ideas creates an Idea, not a Page.
 * Straight to the editor: the slug comes from the title there, in the one field that
 * edits it.
 */
export function NewPageControl({ tagPath, noun = 'Page' }: { tagPath: string; noun?: string }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) return null;
  return <Link href={`/${tagPath}?new`} prefetch={false}><Button size="sm"><Plus size={16} />New {noun}</Button></Link>;
}

/** The pages in a category: count bar, grid, filter rail. Stands alone, or runs under the category's hub article. */
function CategoryListing({ name, tagPath, pages, sort, total, facetGroups, filters, letters, letter, clearHref, heading }: {
  /** The category's name, as the results bar says it. */
  name: string; tagPath: string[]; pages: WikiPage[]; sort: SortOrder; total: number;
  facetGroups: FacetControlGroup[]; filters: FacetFilters; letters: Control[]; letter?: string; clearHref?: string; heading?: ReactNode;
}) {
  const [showFilters, setShowFilters] = useState(false);
  const pathStr = tagPath.join('/');
  const hasRail = facetGroups.length > 0 || letters.length > 0;

  return (
    <div className="stack">
      {heading}
      {/* The results bar says what the listing holds but is not a heading, which
          left every card title an h3 under whatever h2 the prose above happened
          to end on — on /ecosystem, 140 projects nested under "How a status is
          decided". Named for screen readers and outline parsers only; the bar
          below already says it on screen. */}
      <h2 className="sr-only">{name}</h2>
      <ResultsBar
        name={name} tagPath={pathStr} total={total} shown={pages.length} sort={sort} filters={filters} letter={letter} clearHref={clearHref}
        hasRail={hasRail} filtersOpen={showFilters} onToggleFilters={() => setShowFilters(v => !v)}
      />
      <div className={cn(hasRail && 'category-with-rail')}>
        <div className="category-results">
          {/* Nothing to list is said once, by the results bar: "No pages match
              these filters" with its Clear link, or "This section has no pages yet". */}
          {pages.length > 0 && (
            <div className="category-grid">
              {pages.map(p => (
                <Link key={p.id} href={pagePath(p.tagPath, p.slug)} className="group">
                  <div className="page-card">
                    <Covered cover={pageCover} href={pagePath(p.tagPath, p.slug)} picture={p.bannerImage} label={p.title} as="h3" />
                    <div className="page-card-body">
                      {p.metadata?.status && <small className="text-text-muted">{p.metadata.status}</small>}
                      {(() => { const snippet = (p.metadata as Record<string, string> | null)?.excerpt || p.snippet || describe(openingText(p.content)); return snippet && <p className="page-card-snippet">{snippet}</p>; })()}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
        {/* The same links an article's infobox already carries — `Status:`,
            `Category:` — for the whole set, in the same column of the page. As
            rows of pills above the grid they were ~50 tap targets before the
            first card; as a rail the grid starts at the top. Below `md` it is
            collapsed behind one button, so a phone gets the pages first. The
            index leads: two lines against the facets' twenty, and the one
            control a 142-page category is for. */}
        <FacetBar
          link={Link} facets={facetGroups} letters={letters}
          alphaLabel="Index" alphaFirst letterCounts="title" label="Filter this category"
          classNames={{
            root: cn('category-rail', showFilters && 'category-rail-open'),
            row: 'facet-group', label: 'facet-group-label', text: 'truncate', count: 'facet-option-count',
            control: 'facet-option', controlActive: 'facet-option facet-option-active',
            letterRow: 'alpha-index', letterControl: 'alpha-letter', letterControlActive: 'alpha-letter alpha-letter-active',
          }}
        />
      </div>
    </div>
  );
}

// ========== CATEGORY VIEW ==========
export function CategoryView({ tagPath, pages, sort, total, facetGroups, filters, letters, letter, clearHref, subcategories, mainArticle, hub, news, nowMs }: {
  tagPath: string[]; pages: WikiPage[]; sort: SortOrder; total: number;
  facetGroups: FacetControlGroup[]; filters: FacetFilters; letters: Control[]; letter?: string;
  /** Back to the whole category, when the view is narrowed. */
  clearHref?: string;
  subcategories: SubcategorySummary[]; mainArticle: PageRef | null; hub: WikiPage | null;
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
  const listing = (total > 0 || (!hub && subcategories.length === 0)) && (
    <CategoryListing
      name={categoryLabel(tag?.name ?? '') || tagPath.at(-1) || 'this section'} tagPath={tagPath} pages={pages} sort={sort} total={total}
      facetGroups={facetGroups} filters={filters} letters={letters} letter={letter} clearHref={clearHref}
      heading={hub && hubControls}
    />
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
        sections={sections || undefined}
        listing={listing || undefined}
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
type RelatedPage = Pick<WikiPage, 'id' | 'title' | 'slug' | 'tagPath' | 'bannerImage'> & { snippet?: string };
/** `sharedFacet` names the axis the ranking found in common, so the heading can be the way into the whole set. */
export type RelatedPages = { pages: RelatedPage[]; sharedFacet: SharedFacet | null };

// ========== PAGE VIEW (Read-only) ==========
/**
 * An Ideas card: its Deliverables, its room and its facts side by side, then
 * the rest of the card. On a phone the facts lead, then the Deliverables, the
 * room and the rest.
 */
function CardLayout({ page, blocks, series, nowMs, children }: { page: WikiPage; blocks: Block[]; series: PageRef | null; nowMs: number; children: ReactNode }) {
  const [deliverables, rest] = splitCard(blocks);
  return (
    <div className="card-layout">
      <div className="card-top">
        <div className="card-deliverables stack"><BlockRenderer content={[deliverables]} /></div>
        <div className="card-facts">
          <InfoboxSidebar block={{ id: '__infobox__', type: 'infobox', blocks: [] }} title={page.title} metadata={page.metadata} tagPath={page.tagPath} series={series}>
            <CardProgress progress={checklistProgress(page.content)} long />
            {isOverdue(page.metadata ?? {}, nowMs) && <span className="text-error text-small">Past its target date</span>}
            <ClaimRoles page={page} />
          </InfoboxSidebar>
        </div>
      </div>
      <div className="card-rest stack"><BlockRenderer content={rest} />{children}</div>
    </div>
  );
}

function PageViewContent({ page, related, series, news, sections, listing, nowMs }: { page: WikiPage; related: RelatedPages; series: PageRef | null; news: NewsItem[]; sections?: ReactNode; listing?: ReactNode; nowMs: number }) {
  const { isAuthenticated } = useAuth();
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
  const isCard = isWithin(page.tagPath, 'ideas');

  // Everything after the prose. On a hub it moves below the listing, so the page
  // reads article → the pages in it → provenance.
  const tail = (
    <>
      {/* The heading *is* the link: it names what these pages have in common and
          opens the filtered category holding the rest. */}
      <SeeAlso
        link={Link}
        pages={related.pages.map(p => ({ href: pagePath(p.tagPath, p.slug), title: p.title, detail: p.snippet, picture: p.bannerImage }))}
        cover={pageCover}
        heading={seeAlso}
        href={categoryHref(page.tagPath, related.sharedFacet ? { filters: { [related.sharedFacet.key]: related.sharedFacet.value } } : {})}
      />
      <PageMeta page={page} />
    </>
  );

  // A category's section index sits where a table of contents sits: after the
  // lead, before the body, so a long hub does not park it below everything else.
  const leadEnd = mainBlocks.findIndex(b => b.type === 'content') + 1;
  const main = (
    <div className="page-main-content stack">
      {sections ? (
        <>
          <BlockRenderer content={mainBlocks.slice(0, leadEnd)} />
          {sections}
          <BlockRenderer content={mainBlocks.slice(leadEnd)} />
        </>
      ) : <BlockRenderer content={mainBlocks} />}
      {!listing && tail}
    </div>
  );

  return (
    <article className="stack">
      <RailHeadings headings={headings} />
      <Banner src={page.bannerImage} title={page.title} href={viewPath}>
        <Breadcrumbs
          path={[...page.tagPath.split('/'), page.slug].filter(Boolean)} leafTitle={page.title}
          actions={<PageActions editHref={isAuthenticated ? `${viewPath}/edit` : undefined} historyHref={`${viewPath}/history`} page={page} />}
        />
        <h1 id={slugifyHeading(page.title)} className="m-0!">{page.title}</h1>
      </Banner>
      <NewsTicker items={news} />
      {isCard ? <CardLayout page={page} blocks={mainBlocks} series={series} nowMs={nowMs}>{tail}</CardLayout>
      : showInfobox ? (
        <div className="page-with-infobox">
          {main}
          <InfoboxSidebar block={infobox ?? { id: '__infobox__', type: 'infobox', blocks: [] }} title={page.title} metadata={page.metadata} tagPath={page.tagPath} series={series} />
        </div>
      ) : main}
      {/* Full width, not nested in the article column: a card grid and a facet
          rail don't fit beside an infobox. */}
      {listing && <>{listing}<div className="stack">{tail}</div></>}
    </article>
  );
}

/**
 * An Ideas card's Deliverables, from their heading to the next, lifted out of
 * the first content block; the card without them. A card with none still
 * shows the section, empty.
 */
function splitCard(blocks: Block[]): [Block, Block[]] {
  const none: Block = { id: '__deliverables__', type: 'content', text: '<h2>Deliverables</h2><p>None yet.</p>' };
  const at = blocks.findIndex(b => b.type === 'content');
  const block = blocks[at];
  if (!block || block.type !== 'content') return [none, blocks];
  const html = block.text ?? '';
  // The heading may already carry its permalink anchor, so it is matched by its first word.
  const start = html.search(/<h2[^>]*>\s*Deliverables\b/);
  if (start < 0) return [none, blocks];
  const end = html.indexOf('<h2', start + 3);
  const stop = end < 0 ? html.length : end;
  const text = html.slice(0, start) + html.slice(stop);
  return [
    { ...block, id: `${block.id}:deliverables`, text: html.slice(start, stop) },
    [...blocks.slice(0, at), ...(text.trim() ? [{ ...block, text }] : []), ...blocks.slice(at + 1)],
  ];
}

// ========== PAGE VIEW WRAPPER ==========
export function PageView({ page, tagPath, slug, isEditMode, related = { pages: [], sharedFacet: null }, series = null, news = [], nowMs }: { page: WikiPage | null; tagPath: string; slug: string; isEditMode: boolean; related?: RelatedPages; series?: PageRef | null; news?: NewsItem[]; nowMs: number }) {
  const { status } = useAuth();
  const viewPath = pagePath(tagPath, slug);

  if (isEditMode && status !== 'signed-in') return <AuthRequired status={status} {...EDIT_AUTH} backHref={viewPath} />;
  // Keyed, so another page, or a new version of this one, opens a fresh form.
  if (!page || isEditMode) return <LazyPageEditor key={page ? `${page.id}@${page.version}` : viewPath} page={page ?? undefined} tagPath={tagPath} slug={slug} />;
  return <PageViewContent page={page} related={related} series={series} news={news} nowMs={nowMs} />;
}
