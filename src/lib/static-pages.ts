// src/lib/static-pages.ts — the non-article routes, declared once.
//
// `parsePath` names each of `STATIC_PAGES` with a type, and the catch-all reads
// its metadata here; `CHARTS_PAGES` is the /charts route's own table, which the
// sitemap and the Live Data list in llms.txt read too. It imports nothing, so
// `scripts/check-links.ts` reads the same tables.

interface StaticPage {
  /** Path under the site root — the homepage's is ''. */
  path: string;
  title: string;
  description: string;
}

/** The catch-all's own pages. All but the homepage are thin or query-dependent, so noindex. */
export const STATIC_PAGES: Record<string, StaticPage> = {
  // The title names the wiki first; the "what is Radix" query is answered by the
  // description and the page's own "What is Radix?" section. Retitled to lead with
  // that question on 12 October 2026, the homepage fell from about 2 to 11-21 for
  // "radix wiki" in Search Console within a day and gained nothing for "what is radix".
  homepage: { path: '', title: 'Radix Wiki: $XRD, Scrypto & the Radix DLT Crypto Ecosystem', description: 'Radix is a layer-1 protocol built for DeFi, founded by Dan Hughes and running on Cerberus consensus. The community wiki for $XRD, Scrypto and the Radix Engine.' },
  // Maintenance is a work queue, hidden the way Wikipedia hides its
  // maintenance categories.
  search: { path: 'search', title: 'Search', description: 'Search the community-maintained RADIX Wiki.' },
  maintenance: { path: 'maintenance', title: 'Maintenance', description: 'Pages flagged as outdated, orphaned, unsourced, or missing required metadata.' },
  // The wiki's own analytics, behind a passkey (`src/lib/admin.ts`).
  stats: { path: 'stats', title: 'Stats', description: 'Visitors, pages and agent traffic for RADIX Wiki.' },
};

/**
 * `parsePath`'s dispatch, the other direction: a URL path back to the type that
 * names it, derived from the table: add a row above and the route parses itself.
 */
export const STATIC_PATH_TYPES = new Map(
  Object.entries(STATIC_PAGES).filter(([, p]) => p.path).map(([type, p]) => [p.path, type]),
);

/** The pages `src/app/charts` serves, bar the token pages, in the sitemap's order. */
export const CHARTS_PAGES: StaticPage[] = [
  { path: 'charts', title: 'Charts', description: 'Live Radix network charts: daily activity since Babylon, the $XRD price, staking and OciSwap trading week by week, top tokens and validators.' },
  { path: 'charts/validators', title: 'Validators', description: 'Every Radix validator with its stake, fee, pending fee changes, 7-day uptime and owner stake, and how concentrated staking is.' },
  { path: 'charts/tokens', title: 'Tokens', description: 'The Radix tokens traded on OciSwap in the last 24 hours, ranked by volume, with each one\'s price and 24-hour change and a page of its own for supply and holders.' },
];

/** The article Latest News lives in, served at /news. */
export const NEWS_PAGE = { tagPath: 'blog', slug: 'latest-news' } as const;

/**
 * Articles served at the site root instead of under their category: the legal
 * pages, at the addresses every sibling site uses and a directory listing pins,
 * and Latest News, where the ticker under every banner links.
 * The row keeps its tag path, so the API, MCP and history address it by that;
 * `pagePath` hands out the short address and the proxy retires the long one.
 */
export const ROOT_ARTICLES = new Map([
  ['about', 'contents/resources/about'],
  ['privacy', 'contents/resources/legal/privacy-policy'],
  ['terms', 'contents/resources/legal/terms-of-use'],
  ['acceptable-use', 'contents/resources/legal/acceptable-use-policy'],
  ['news', `${NEWS_PAGE.tagPath}/${NEWS_PAGE.slug}`],
]);

/** Where a page is stored, given its tag path and slug or the root address that serves it. */
export function rootArticle(tagPath: string, slug: string): { tagPath: string; slug: string } {
  const path = tagPath ? undefined : ROOT_ARTICLES.get(slug);
  if (!path) return { tagPath, slug };
  const cut = path.lastIndexOf('/');
  return { tagPath: path.slice(0, cut), slug: path.slice(cut + 1) };
}

export const ROOT_ADDRESS = new Map([...ROOT_ARTICLES].map(([short, path]) => [path, short]));
