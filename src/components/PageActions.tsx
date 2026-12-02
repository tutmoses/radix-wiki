// src/components/PageActions.tsx — what a reader can do with the page on
// screen, in one place beside its trail or banner: Edit, History, and the page
// tools (Wikipedia's Tools menu: cite). The view passes Edit and History, since
// only it knows whether the page exists, is a hub, or is being created; the
// tools follow the URL. The header holds only what is the whole site's.

'use client';

import Link from 'next/link';
import { Check, History, MoreVertical, Pencil, Quote } from 'lucide-react';
import { Menu, useCopy } from 'wiki-formant/react';
import { isoDate } from 'wiki-formant/freshness';
import { usePagePath } from '@/hooks';
import { pagePath } from '@/lib/utils';

// Cite answers in place, so the menu stays open for it. The citation ends in
// the page's URL, so it is the copy-link item too.
function CiteItem({ tagPath, slug, title }: { tagPath: string; slug: string; title?: string }) {
  const { copied, copy } = useCopy(1500);
  const cited = title ?? slug.replace(/-/g, ' ');
  return (
    <button className="menu__item" data-keep-open onClick={() => copy(`"${cited}." RADIX Wiki. Retrieved ${isoDate(new Date())}. ${window.location.origin}${pagePath(tagPath, slug)}`)}>
      {copied ? <Check size={16} /> : <Quote size={16} />}Cite this page
    </button>
  );
}

/** Edit and History where the view passes them; the page tools on an article. */
export function PageActions({ editHref, historyHref, title, className }: {
  editHref?: string;
  historyHref?: string;
  /** The article's title, for the citation; a slug is not a title. */
  title?: string;
  className?: string;
}) {
  const { isPage, isHistory, tagPath, slug } = usePagePath();
  const cite = isPage && !isHistory && tagPath !== null && slug !== null;

  if (!editHref && !historyHref && !cite) return null;
  return (
    <nav className={className ? `page-actions ${className}` : 'page-actions'} aria-label="Page actions">
      {editHref && <Link href={editHref} prefetch={false} className="page-action" aria-label="Edit" title="Edit"><Pencil size={16} aria-hidden /></Link>}
      {historyHref && <Link href={historyHref} prefetch={false} className="page-action" aria-label="History" title="History"><History size={16} aria-hidden /></Link>}
      {cite && (
        <Menu label="Page tools" triggerClassName="page-action" trigger={<MoreVertical size={16} aria-hidden />}>
          <CiteItem tagPath={tagPath} slug={slug} title={title} />
        </Menu>
      )}
    </nav>
  );
}
