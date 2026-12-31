// src/components/Breadcrumbs.tsx — this wiki's tag path as a crumb trail.
//
// The trail itself and the `BreadcrumbList` it emits are
// `wiki-formant/react-server`, shared with the other wikis. What stays here is
// the one thing that is this wiki's: a crumb for each segment (`TAG_TREE.crumbs`),
// at the address `pagePath` gives it, which for a root article such as /about is
// not the path it is stored under.
//
// One component emits both the visible trail and its JSON-LD, so they cannot
// disagree. Structured data that opens with an item the rendered trail never
// shows is precisely the mismatch Google drops a rich result for.

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Breadcrumbs as SharedBreadcrumbs, BreadcrumbsRow } from 'wiki-formant/react-server';
import { TAG_TREE } from '@/lib/tags';
import { pagePath } from '@/lib/utils';
import { SITE_URL } from '@/lib/site';

interface BreadcrumbsProps {
  path: string[];
  /**
   * The final crumb's label, where the path ends in a page slug.
   * The tree names a category's segment but not a page's slug.
   */
  leafTitle?: string;
  /** A trailing mode crumb — Edit, History, Create. Not a destination. */
  suffix?: string;
  /** Right of the trail. */
  actions?: ReactNode;
}

export function Breadcrumbs({ path, leafTitle, suffix, actions }: BreadcrumbsProps) {
  const items = [
    ...TAG_TREE.crumbs(path).map(({ path: at, label, linked }) => ({
      label: (!linked && at === path.join('/') && leafTitle) || label,
      href: pagePath(at, ''),
    })),
    // No href: a mode the page is in, not a page you can navigate to. The
    // shared component renders it as text and leaves it out of the JSON-LD.
    ...(suffix ? [{ label: suffix.replace(/-/g, ' ') }] : []),
  ];

  return actions
    ? <BreadcrumbsRow items={items} base={SITE_URL} link={Link} actions={actions} />
    : <SharedBreadcrumbs items={items} base={SITE_URL} link={Link} />;
}

