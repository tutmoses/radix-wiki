// src/components/BlockRenderer.tsx - Lightweight view-only block renderer

'use client';

import { useCallback, useRef, memo, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Clock, FileText, Copy, Check, AlertTriangle, Megaphone, CalendarClock, type LucideIcon } from 'lucide-react';
import { bannerPalette, cn, pagePath, tipAddress } from '@/lib/utils';
import { CardBanner } from 'wiki-formant/banner';
import { AGO, useNow } from '@/lib/now';
import { formatDay, relativeTime } from 'wiki-formant/freshness';
import { findTagByPath } from '@/lib/tags';
// codeTabs / columns / linkGrid / references / stats / banner are
// `wiki-formant/block-views`, shared with caper, which had written all six
// character for character — the class names included. The SWITCH stays here:
// the block union is this repo's, so a new type has to be a compile error
// rather than a silent blank.
import {
  BannerView,
  CodeTabsView,
  ColumnsView,
  EventsView,
  LinkGridView,
  LocationsView,
  PageRefsView,
  ReferencesView,
  StatsView,
  TestimonialView,
} from 'wiki-formant/block-views';
import { processHtml } from '@/lib/html';
import { useFetch } from '@/hooks';
import { blockLimit, MAX_BLOCK_ROWS } from 'wiki-formant/validation';
import { Badge, TipJarQr } from '@/components/ui';
import type { WikiPage, PageMetadata } from '@/types';
import type { Block, ListBlock, AssetPriceBlock, NetworkChartBlock, RssFeedBlock, InfoboxBlock, AtomicBlock, TipJarBlock, BannerVariant } from '@/types/blocks';
import { getMetadataKeys } from '@/lib/tags';
import { metadataRows } from '@/lib/taxonomy';
import { assigneeName } from '@/lib/assignee';
import { TokenChart } from '@/components/charts/TokenChart';
import { TimeChart } from 'wiki-formant/chart';
import { eventMarkers, type NetworkEvent } from '@/lib/radix/events';
import { activityLabel } from '@/lib/radix/metrics';
import { DAILY_RANGES, formatPriceSubscript } from '@/components/charts/format';
import { Change } from '@/components/charts/StatGrid';
// The rendered-article passes are `wiki-formant/dom`, run by the hooks that
// wrap them, shared with caper.
import { useArticlePasses, useCopy } from 'wiki-formant/react';
import { bannerVariant, openingText } from 'wiki-formant/text';
import { describe } from 'wiki-formant/metadata';
import { EmptyState, formatFactValue, InfoboxAside, InfoboxFacts } from 'wiki-formant/react-server';
import { OCISWAP_API } from '@/lib/radix/config';
import { ociswapPrice, type Price } from '@/lib/radix/price';

// ========== PAGE CARD ==========
/**
 * A page card's cover, the short form of its social card (`/og`): the page's
 * own image, or the art its page is headed with, and its title over it.
 */
export function PageThumb({ page, children }: { page: Pick<WikiPage, 'title' | 'tagPath' | 'bannerImage'>; children: ReactNode }) {
  return (
    <div className="card-cover">
      <CardBanner
        seed={page.title + page.tagPath}
        style={page.bannerImage ? undefined : bannerPalette(page.tagPath)}
        picture={page.bannerImage && <Image src={page.bannerImage} alt="" fill className="card-banner-picture" sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw" />}
      />
      <div className="card-cover-body">{children}</div>
    </div>
  );
}

const PageCard = memo(function PageCard({ page }: { page: WikiPage }) {
  const now = useNow();
  const leafTag = findTagByPath(page.tagPath.split('/'));
  const href = pagePath(page.tagPath, page.slug);

  return (
    <Link href={href} className="group">
      <div className="page-card">
        <PageThumb page={page}><span className="page-card-title">{page.title}</span></PageThumb>
        <div className="page-card-body">
          {(() => { const snippet = page.snippet ?? describe(openingText(page.content)); return snippet && <p className="page-card-snippet">{snippet}</p>; })()}
          <div className="page-card-meta">
            <small className="row text-text-muted"><Clock size={12} />{relativeTime(page.updatedAt, now, AGO)}</small>
            {leafTag && <Badge variant="secondary" className="truncate max-w-full">{leafTag.name}</Badge>}
          </div>
        </div>
      </div>
    </Link>
  );
});

// ========== BLOCK VIEW COMPONENTS ==========
/** Where an unresolved list reads its pages on the client: the same rows resolveBlockData queries. */
function listUrl(block: ListBlock): string | null {
  switch (block.source) {
    case 'chosen':
      return block.pages?.length ? `/api/wiki?ids=${block.pages.join(',')}` : null;
    case 'newest':
      return `/api/wiki?${new URLSearchParams({ pageSize: String(blockLimit(block.count, 5)), sort: 'updatedAt', ...(block.under && { tagPath: block.under }) })}`;
    case 'under':
      return block.under ? `/api/wiki?${new URLSearchParams({ pageSize: String(blockLimit(block.count, MAX_BLOCK_ROWS)), sort: 'title', tagPath: block.under })}` : null;
  }
}

function ListBlockView({ block }: { block: ListBlock }) {
  const now = useNow();
  // A server-resolved list never fetches, and `useFetch(null)` is idle, not
  // loading, so the skeleton cannot flash over a list that already exists. The
  // fetch is for a list drawn before the server has resolved it, as the
  // homepage is just after a save.
  const { data, status } = useFetch<WikiPage[]>(block.items ? null : listUrl(block), {
    transform: d => (Array.isArray(d) ? d : d.items || []),
  });
  const pages = block.items || data || [];
  if (status === 'loading' && !pages.length) return <div className="recent-pages-grid">{Array.from({ length: 2 }, (_, i) => <div key={i} className="h-32 skeleton" />)}</div>;
  if (status === 'failed') return <EmptyState title="These pages could not be loaded." />;
  if (block.show === 'cards') {
    return pages.length
      ? <div className="recent-pages-grid">{pages.map(p => <PageCard key={p.id} page={p} />)}</div>
      : <EmptyState title="No pages found." />;
  }
  const refs = pages.map(p => ({ title: p.title, href: pagePath(p.tagPath, p.slug), timeAgo: relativeTime(p.updatedAt, now, AGO), updated: new Date(p.updatedAt).toISOString() }));
  return <PageRefsView refs={refs} link={Link} empty="No pages found." />;
}

type PriceData = { price: Price; symbol?: string; name?: string };

function useResourcePrice(resourceAddress?: string) {
  return useFetch<PriceData>(
    resourceAddress ? `${OCISWAP_API}/tokens/${resourceAddress}` : null,
    { transform: (json, status) => ({ price: ociswapPrice(status, json), symbol: json?.symbol, name: json?.name }), interval: 60000, answers: [404] },
  );
}

function AssetPriceBlockView({ block }: { block: AssetPriceBlock }) {
  const { data, status, error } = useResourcePrice(block.resourceAddress);
  if (!block.resourceAddress) return <p className="text-text-muted">No resource address configured</p>;
  if (status === 'failed') return <p className="text-error text-small">The price could not be read: {error}</p>;
  if (status !== 'loaded') return <div className="surface p-4 animate-pulse"><div className="skeleton-line-lg w-32 bg-surface-2" /></div>;
  if (data.price.kind !== 'priced') return <p className="text-text-muted text-small">Not traded on OciSwap</p>;
  const displayName = data.symbol || data.name || block.resourceAddress.slice(0, 20) + '...';
  const priceStr = formatPriceSubscript(data.price.usd);
  return (
    <div className="stack-sm">
      <div className="asset-price">
        <div className="stack-xs">
          <span className="text-small text-text-muted">${displayName}</span>
          <span className="text-h3 font-semibold">${priceStr}</span>
        </div>
        {block.showChange && data.price.change24h !== undefined && <Change percent={data.price.change24h} digits={2} />}
      </div>
      {block.showChart && <TokenChart resourceAddress={block.resourceAddress!} defaultTimeframe={block.chartTimeframe || '30d'} />}
      <Link href={`/charts/tokens/${block.resourceAddress}`} className="charts-section-link">View full chart →</Link>
    </div>
  );
}

type ActivityRow = { date: string } & Record<string, number>;

/** One metric of the /charts daily series and the events it marks, read from the same API the CSV downloads from. */
function NetworkChartBlockView({ block }: { block: NetworkChartBlock }) {
  const label = activityLabel(block.metric);
  const [events, setEvents] = useState<NetworkEvent[]>([]);
  const markers = useMemo(() => eventMarkers(events), [events]);
  const load = useCallback(async () => {
    const res = await fetch('/api/charts/activity');
    if (!res.ok) throw new Error('Network activity is unavailable');
    const json = (await res.json()) as { rows: ActivityRow[]; events: NetworkEvent[] };
    setEvents(json.events);
    return json.rows.map(r => ({ time: Date.parse(`${r.date}T00:00:00Z`) / 1000, value: r[block.metric] ?? 0 }));
  }, [block.metric]);
  return (
    <div className="stack-sm">
      <span className="text-small text-text-muted">{label} on the Radix network, totalled by day, week or month</span>
      <TimeChart series={load} label={label} ranges={DAILY_RANGES} range={block.range ?? '1y'} aggregate="sum" fromZero markers={markers} />
      <Link href={`/charts?m=${block.metric}`} className="charts-section-link">All network charts →</Link>
    </div>
  );
}

interface RssFeedItem { title: string; link: string; image?: string; source: string; date?: string; description?: string; }

function RssFeedBlockView({ block }: { block: RssFeedBlock }) {
  // Prefer items pre-resolved server-side (rendered as static HTML, no client hydration
  // needed); fall back to a client fetch for editor/preview where they aren't resolved.
  const preResolved = block.resolvedItems as RssFeedItem[] | undefined;
  const { data, status } = useFetch<RssFeedItem[]>(preResolved ? null : block.url, { transform: d => d.items || [] });
  const items = preResolved || data || [];

  if (!preResolved && status === 'loading') return <div className="rss-feed"><div className="rss-feed-scroll"><div className="stack-sm">{Array.from({ length: 3 }, (_, i) => <div key={i} className="h-[280px] skeleton rounded-md" />)}</div></div></div>;
  if (status === 'failed') return <EmptyState title="The feed could not be loaded." />;
  if (!items.length) return <EmptyState title="No feed items found." />;

  // Wrapper is the fill target: beside a taller sibling column it stretches, and the
  // absolutely-positioned scroller inside keeps the feed's own length out of the layout.
  return (
    <div className="rss-feed">
      <div className="rss-feed-scroll">
        <div className="stack-sm">
          {items.slice(0, block.limit || 15).map((item, i) => (
            <div key={i} className="rss-card">
              {item.image && (
                <div className="rss-card-image">
                  <Image src={item.image} alt={item.title} fill className="object-cover" unoptimized />
                </div>
              )}
              <div className="rss-card-body">
                <div className="rss-card-title"><a href={item.link} target="_blank" rel="noopener">{item.title}</a></div>
                <div className="rss-card-meta">
                  <span className="rss-card-source">{item.source}</span>
                  {item.date && <>{' · '}{formatDay(item.date)}</>}
                </div>
                {item.description && <div className="rss-card-desc">{item.description}...</div>}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Which keys appear, in what order, and which of them link is `metadataRows` —
// the shared derivation, so this table and caper's cannot drift apart. A
// row carries an `href` exactly when its key is a facet the category view
// already filters and counts, which is what makes the row the way into that set
// (Wikipedia's linked infobox fields) off the one URL contract every facet chip
// is built from. `resource_address` keys are dropped here rather than there:
// they are not a table row on this wiki at all, they are the AssetPrice widgets
// above the table.
function factRows(metadata: PageMetadata | null | undefined, tagPath?: string) {
  return metadata && tagPath
    ? metadataRows(tagPath, { metadata }).filter(row => row.type !== 'resource_address' && (row.type !== 'user' || assigneeName(row.value)))
    : [];
}

// Metadata values are stored HTML, cleaned by `sanitizePage` with the rest of
// the row: the developer guides link their prerequisites and docs inline. A
// value carrying markup is written as markup, through the prose link pass; a
// plain one takes the package's date, URL and line formatting.
function factValue(value: string, type: string): ReactNode {
  // A `user` value is the picker's JSON, which is a name to the reader.
  if (type === 'user') return assigneeName(value);
  return /<(?!br\b)[a-z]|&[#\w]+;/i.test(value)
    ? <span dangerouslySetInnerHTML={{ __html: processHtml(value) }} />
    : formatFactValue(value, type);
}

function getResourceAddressEntries(metadata: PageMetadata, tagPath: string): { key: string; label: string; value: string }[] {
  const keys = getMetadataKeys(tagPath.split('/'));
  return keys.filter(k => k.type === 'resource_address' && metadata[k.key]?.trim()).map(k => ({ key: k.key, label: k.label, value: metadata[k.key]! }));
}

/** Whether the infobox aside would render anything — used to skip the empty bordered card. */
export function infoboxHasContent(block: InfoboxBlock | null, metadata?: PageMetadata | null, tagPath?: string): boolean {
  if (block?.blocks?.length) return true;
  if (!metadata || !tagPath) return false;
  return getResourceAddressEntries(metadata, tagPath).length > 0 || factRows(metadata, tagPath).length > 0;
}

const factLabel = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&nbsp;| /g, ' ').trim().replace(/:$/, '').trim().toLowerCase();

// A row of the infobox's own table that names a fact a metadata row already
// shows is that fact twice, so the metadata row, the one that links into its
// facet, is the one drawn. A table left with no rows goes with them.
function withoutFactRows(html: string, labels: Set<string>): string {
  if (!labels.size) return html;
  const kept = html.replace(/<tr\b[^>]*>\s*<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>[\s\S]*?<\/tr>/gi, (row, label: string) => labels.has(factLabel(label)) ? '' : row);
  return /<tr\b/i.test(kept) ? kept : kept.replace(/<table\b[\s\S]*?<\/table>/gi, '');
}

export function InfoboxSidebar({ block, title, metadata, tagPath, series, children }: { block: InfoboxBlock; title: string; metadata?: PageMetadata | null; tagPath?: string; series?: { title: string; href: string } | null; children?: ReactNode }) {
  const assetEntries = metadata && tagPath ? getResourceAddressEntries(metadata, tagPath) : [];
  const facts = factRows(metadata, tagPath);
  const labels = new Set(facts.map(row => factLabel(row.label)));
  // `series` is Wikipedia's {{Category main article}}, pointed from the article:
  // the tag path names the topic's main article, so every page in it opens onto
  // the one that defines it. Breadcrumbs already say where the page sits.
  return (
    <InfoboxAside label={`Key facts about ${title}`} series={series} link={Link} className="stack">
      {assetEntries.map(entry => (
        <div key={entry.key}>
          <AssetPriceBlockView block={{ id: `__asset_${entry.key}__`, type: 'assetPrice', resourceAddress: entry.value, showChange: true, showChart: true, chartTimeframe: '30d' }} />
        </div>
      ))}
      <InfoboxFacts rows={facts} link={Link} formatValue={factValue} />
      {children}
      {(block.blocks || []).map(b => <div key={b.id}>{renderBlockView(b.type === 'content' ? { ...b, text: withoutFactRows(b.text, labels) } : b)}</div>)}
    </InfoboxAside>
  );
}

function InfoboxBlockView({ block }: { block: InfoboxBlock }) {
  return (
    <>
      {(block.blocks || []).map(b => <div key={b.id}>{renderBlockView(b)}</div>)}
    </>
  );
}

const ContentBlockView = memo(function ContentBlockView({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const processedHtml = useMemo(() => processHtml(html), [html]);

  // A text block in the infobox sits outside the article's container, so each
  // block runs the passes on itself too; every pass skips what it has done.
  useArticlePasses(ref, [html]);

  return processedHtml.trim() ? <div ref={ref} className="prose-content" suppressHydrationWarning dangerouslySetInnerHTML={{ __html: processedHtml }} /> : null;
});

function TipJarBlockView({ block }: { block: TipJarBlock }) {
  // `useCopy` from `wiki-formant/react`. The version here had no rejection
  // handler, so a denied clipboard left the button saying "Copied".
  const { copied, copy } = useCopy();
  const { address, isValid } = tipAddress(block.address);

  return (
    <div className="tip-jar">
      {block.label && <div className="tip-jar-label">{block.label}</div>}
      {block.message && <p className="tip-jar-message">{block.message}</p>}
      {isValid ? (
        <TipJarQr address={address} />
      ) : (
        <div className="tip-jar-placeholder">{address && !isValid ? 'Not a valid Radix account address.' : 'No tip address set.'}</div>
      )}
      {isValid && (
        <button type="button" className="tip-jar-address" onClick={() => copy(address)} title="Copy address">
          <span className="tip-jar-address-text">{address}</span>
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </button>
      )}
    </div>
  );
}

// ========== EDITORIAL NOTICES ==========
// `BannerView` looks the label up itself, in `BANNER_LABELS`, the same string
// the editor and the text exports print. The message, the icon and the policy
// the label links to are this wiki's.
const BANNER_META: Record<BannerVariant, { message: string; icon: LucideIcon; policy: string }> = {
  stub: { message: 'This article is a stub. You can help RADIX Wiki by expanding it.', icon: FileText, policy: '/policy/editorial-notices' },
  unsourced: { message: 'This article needs additional citations for verification. Please help improve it by adding references to reliable sources.', icon: AlertTriangle, policy: '/policy/verifiability' },
  outdated: { message: 'Some information here may be out of date. Please help update it to reflect the current state of the Radix ecosystem.', icon: CalendarClock, policy: '/policy/freshness' },
  promotional: { message: 'This article may read like an advertisement. Please help rewrite it from a neutral point of view.', icon: Megaphone, policy: '/policy/neutral-point-of-view' },
  cleanup: { message: 'This article may require cleanup to meet RADIX Wiki quality standards.', icon: AlertTriangle, policy: '/policy/editorial-notices' },
  coi: { message: 'A major contributor to this article may have a close connection with its subject. It may need additional review for a neutral point of view.', icon: AlertTriangle, policy: '/policy/conflict-of-interest' },
};

/** One quotation, attributed. Quoting a person is the cheapest way a recap can
 *  carry a voice that is not its own, and it was being typed as plain prose. */
function renderBlockView(block: Block | AtomicBlock): React.ReactNode {
  switch (block.type) {
    case 'stats': return <StatsView items={block.items} columns={block.columns ?? 4} />;
    case 'testimonial': return <TestimonialView {...block} />;
    // Split by the day resolveBlockData stamped on the server, then by the reader's.
    case 'events': return <EventsView {...block} />;
    case 'locations': return <LocationsView {...block} />;
    case 'content': return <ContentBlockView html={block.text} />;
    case 'list': return <ListBlockView block={block} />;
    case 'assetPrice': return <AssetPriceBlockView block={block} />;
    case 'networkChart': return <NetworkChartBlockView block={block} />;
    case 'rssFeed': return <RssFeedBlockView block={block} />;
    // Every tree reaching this renderer went through `highlightBlocks`, which
    // escapes each tab's source before highlighting it into markup.
    case 'codeTabs': return <CodeTabsView tabs={block.tabs} highlighted />;
    case 'columns':
      return (
        <ColumnsView columns={block.columns} gap={block.gap} align={block.align} render={renderBlockView} />
      );
    case 'infobox': return <InfoboxBlockView block={block} />;
    case 'linkGrid': return <LinkGridView groups={block.groups} intro={block.intro} link={Link} />;
    case 'tipJar': return <TipJarBlockView block={block} />;
    case 'references':
      return (
        <ReferencesView items={block.items} title={block.title || undefined} processHtml={processHtml} />
      );
    case 'banner': {
      const { message, icon: Icon, policy } = BANNER_META[bannerVariant(block.variant)];
      return (
        <BannerView
          variant={block.variant}
          text={block.text}
          message={message}
          policy={policy}
          icon={<Icon size={18} className="editorial-banner-icon" />}
        />
      );
    }
    default: block satisfies never; return null;
  }
}

// ========== UTILITIES ==========
export function findInfobox(blocks: Block[]): InfoboxBlock | null {
  for (const block of blocks) {
    if (block.type === 'infobox') return block;
  }
  return null;
}


// ========== MAIN COMPONENT ==========
export function BlockRenderer({ content, className }: { content: Block[] | unknown; className?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const blocks = (content && Array.isArray(content)) ? content as Block[] : [];

  useArticlePasses(containerRef, [blocks]);

  if (!blocks.length) return null;

  return (
    <div ref={containerRef} className={cn('stack', className)}>
      {blocks.map(block => <div key={block.id}>{renderBlockView(block)}</div>)}
    </div>
  );
}
