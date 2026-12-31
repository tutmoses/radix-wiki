import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';
import { crawlerRules } from 'wiki-formant/crawlers';

export default function robots(): MetadataRoute.Robots {
  // A page's /edit and /history views stay out of the index. A wiki page is
  // `/<tagPath…>/<slug>`, at least two segments, so its views are at least three:
  // `/*/*/history$` leaves the two-segment `/contents/history` hub crawlable.
  const pageVariantDisallow = ['edit', 'history'].flatMap(v => [`/*/*/${v}$`, `/${v}$`]);
  return {
    // Machine endpoints are disallowed by name, never by a blanket `/api/` with
    // Allow overrides, which Twitterbot ignores (STRUCTURE.md S11): a new route
    // under /api/ that no crawler should read joins the list. `crawlerRules` adds
    // the agent surface, /api/mcp included, to every group.
    rules: crawlerRules({
      allow: '/',
      disallow: [
        '/api/auth', '/api/charts/snapshot', '/api/comments', '/api/cron/', '/api/passkey', '/api/resolve-map', '/api/upload', '/api/users/', '/api/view',
        ...pageVariantDisallow,
      ],
      // The per-page wiki API behind every `.md` twin: open to agents, refused to
      // search engines, which already have the page.
      searchDisallow: ['/api/wiki'],
    }),
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
