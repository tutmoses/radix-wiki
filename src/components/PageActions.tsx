// src/components/PageActions.tsx — what a reader can do with the page on
// screen, in one place beside its trail or banner: Edit, History, and the page
// tools (Wikipedia's Tools menu: cite). The view passes all three, since only it
// knows whether the page exists, is a hub, or is being created. The header holds
// only what is the whole site's.

'use client';

import Link from 'next/link';
import { Check, History, MoreVertical, Pencil, Quote } from 'lucide-react';
import { Menu, useCopy } from 'wiki-formant/react';
import { isoDate } from 'wiki-formant/freshness';
import { pagePath } from '@/lib/utils';
import type { WikiPage } from '@/types';

type Cited = Pick<WikiPage, 'tagPath' | 'slug' | 'title'>;

// Cite answers in place, so the menu stays open for it. The citation ends in
// the page's URL, so it is the copy-link item too.
function CiteItem({ tagPath, slug, title }: Cited) {
  const { copied, copy } = useCopy(1500);
  return (
    <button className="menu__item" data-keep-open onClick={() => copy(`"${title}." RADIX Wiki. Retrieved ${isoDate(new Date())}. ${window.location.origin}${pagePath(tagPath, slug)}`)}>
      {copied ? <Check size={16} /> : <Quote size={16} />}Cite this page
    </button>
  );
}

/** Edit and History where the view passes them; the page tools on an article, which has a slug. */
export function PageActions({ editHref, historyHref, page, className }: {
  editHref?: string;
  historyHref: string;
  page?: Cited;
  className?: string;
}) {
  return (
    <nav className={className ? `page-actions ${className}` : 'page-actions'} aria-label="Page actions">
      {editHref && <Link href={editHref} prefetch={false} className="page-action" aria-label="Edit" title="Edit"><Pencil size={16} aria-hidden /></Link>}
      <Link href={historyHref} prefetch={false} className="page-action" aria-label="History" title="History"><History size={16} aria-hidden /></Link>
      {page?.slug && (
        <Menu label="Page tools" triggerClassName="page-action" trigger={<MoreVertical size={16} aria-hidden />}>
          <CiteItem {...page} />
        </Menu>
      )}
    </nav>
  );
}
