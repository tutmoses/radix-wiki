// src/components/NewsTicker.tsx

import Link from 'next/link';
import { TickerTrack } from '@/components/TickerTrack';
import type { NewsItem } from '@/lib/news';

function TickerItem({ item }: { item: NewsItem }) {
  const body = <>{item.lead && <strong>{item.lead}</strong>} {item.text}</>;
  return (
    <li className="news-ticker-item">
      {/* Not prefetched: the loop holds a dozen pages, twice. */}
      {item.href?.startsWith('/') ? <Link href={item.href} prefetch={false}>{body}</Link>
        : item.href ? <a href={item.href} target="_blank" rel="noopener">{body}</a>
        : <span>{body}</span>}
    </li>
  );
}

/**
 * Latest News as one line under a page's banner. The track holds the list
 * twice and slides left by one copy, so the loop has no seam; the second copy is
 * for the eye only. Site chrome rather than a section of the page it runs on, so its
 * label is no heading but a link to /news, the article where every item stands in full.
 */
export function NewsTicker({ items }: { items: NewsItem[] }) {
  if (!items.length) return null;
  const copy = (hidden: boolean) => (
    <ul className="news-ticker-list" aria-hidden={hidden || undefined} inert={hidden}>
      {items.map((item, i) => <TickerItem key={i} item={item} />)}
    </ul>
  );
  return (
    <aside className="news-ticker" aria-label="Latest News">
      <Link href="/news" className="news-ticker-label">Latest News:</Link>
      <div className="news-ticker-view">
        <TickerTrack>
          {copy(false)}
          {copy(true)}
        </TickerTrack>
      </div>
    </aside>
  );
}
