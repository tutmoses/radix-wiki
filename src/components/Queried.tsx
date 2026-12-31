// src/components/Queried.tsx – a view of the query string, on a page rendered once and cached.

'use client';

import { Suspense, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import type { CategoryQuery } from 'wiki-formant/category';

type View = (query: CategoryQuery) => ReactNode;

/**
 * Draws `children` from the query string in the browser, since a route that
 * awaits `searchParams` renders per request. The cached page holds the view
 * with no query, so a crawler reads all of it.
 */
export function Queried({ children }: { children: View }) {
  return <Suspense fallback={children({})}><FromQuery>{children}</FromQuery></Suspense>;
}

function FromQuery({ children }: { children: View }) {
  return children(Object.fromEntries(useSearchParams()));
}
