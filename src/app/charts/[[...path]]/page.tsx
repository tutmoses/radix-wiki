// src/app/charts/[[...path]]/page.tsx – /charts, its validator and token lists, and each token's page.
//
// A route of its own, not branches of the wiki's catch-all. That one prebuilds the
// category listings, which read their query string, so its fallback renders every
// unlisted path per request; here every page is cached for as long as the shortest
// chart read (`chartsCache`), and no article loads the charts' code.

import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { describe, placedTitle } from 'wiki-formant/metadata';
import ChartsOverview from '@/components/charts/ChartsOverview';
import ValidatorsView from '@/components/charts/ValidatorsView';
import TokensView from '@/components/charts/TokensView';
import TokenDetailView from '@/components/charts/TokenDetailView';
import { ogMetadata } from '@/lib/og';
import { chartsHeadline } from '@/lib/radix/headline';
import { getTokenDetail, getTopTokens } from '@/lib/radix/tokens';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import { CHARTS_PAGES } from '@/lib/static-pages';
import { getAssetPages } from '@/lib/wiki';

type Props = { params: Promise<{ path?: string[] }> };

export const revalidate = 300;

// /charts at build; the rest on first visit, then cached. Without this list the route renders per request.
export function generateStaticParams() {
  return [{ path: [] }];
}

const VIEWS: Record<string, () => Promise<ReactNode>> = {
  charts: ChartsOverview,
  'charts/validators': ValidatorsView,
  'charts/tokens': TokensView,
};

/** What a path under /charts names: one of its pages, or a token by its address. Anything else is a 404. */
async function resolve({ params }: Props) {
  const path = ['charts', ...((await params).path ?? [])].join('/');
  const page = CHARTS_PAGES.find(p => p.path === path);
  if (page) return { page, address: null };
  const address = path.match(/^charts\/tokens\/(resource_[^/]+)$/)?.[1];
  if (!address || !await isListedToken(address)) notFound();
  return { page: null, address };
}

/**
 * A token has a page when the wiki lists it: OciSwap's traded tokens, which the
 * tables link, and those an article documents. Any other `resource_` address is
 * a 404. While OciSwap does not answer, the list is unknown rather than empty, so the page
 * renders and the ledger alone decides whether the resource exists.
 */
async function isListedToken(address: string) {
  const [top, assets] = await Promise.all([getTopTokens().catch(() => null), getAssetPages().catch(() => ({}))]);
  return address in assets || !top || top.some(t => t.address === address);
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { page, address } = await resolve(props);

  if (page) {
    const { path, title, description } = page;
    // /charts unfurls with its numbers; the meta description stays the fixed one search indexes.
    const live = path === 'charts' ? await chartsHeadline() : null;
    return {
      // Each names the network it charts, as a short article names its section.
      title: placedTitle(title, 'Radix network', { suffix: ` | ${SITE_NAME}` }),
      description,
      ...ogMetadata({ title, description: live ?? description, url: `${SITE_URL}/${path}` }),
    };
  }

  const token = await getTokenDetail(address);
  if (!token) notFound();
  const label = token.symbol || token.name || 'Token';
  const fullName = token.name && token.symbol && token.name !== token.symbol ? `${token.name} (${token.symbol})` : (token.name || token.symbol || 'Token');
  const title = `${label} – Token on Radix`;
  const description = describe(`${fullName}, a token on Radix: its live price and 24-hour change, supply, largest holders, on-chain metadata and who can mint, burn or freeze it. ${token.description ?? ''}`);
  return { title, description, ...ogMetadata({ title, description, url: `${SITE_URL}/charts/tokens/${address}`, type: 'article' }) };
}

export default async function ChartsPage(props: Props) {
  const { page, address } = await resolve(props);
  if (!page) return <TokenDetailView address={address} wikiPage={(await getAssetPages())[address] ?? null} />;
  const View = VIEWS[page.path]!;
  return <View />;
}
