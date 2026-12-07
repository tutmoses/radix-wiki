// src/app/charts/[[...path]]/page.tsx – /charts, rendered by the wiki's catch-all, in a route of its own.
//
// The catch-all prebuilds the category listings, which read their query string, so
// its fallback renders every unlisted path per request. Here /charts and every
// token page are cached for as long as the shortest chart read (`chartsCache`).

import type { Metadata } from 'next';
import WikiPage, { generateMetadata as wikiMetadata } from '../../[[...path]]/page';

type Props = { params: Promise<{ path?: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const underCharts = (props: Props): Props => ({ ...props, params: props.params.then(p => ({ path: ['charts', ...(p.path ?? [])] })) });

export const revalidate = 300;

// /charts at build; the rest on first visit, then cached. Without this list the route renders per request.
export function generateStaticParams() {
  return [{ path: [] }];
}

export default function ChartsPage(props: Props) {
  return WikiPage(underCharts(props));
}

export function generateMetadata(props: Props): Promise<Metadata> {
  return wikiMetadata(underCharts(props));
}
