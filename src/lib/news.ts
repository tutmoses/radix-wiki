// src/lib/news.ts — the homepage's Latest News, read out of the block that stores it.

import { describe } from 'wiki-formant/metadata';
import type { Block } from '@/types/blocks';

export interface NewsItem {
  /** The bold opening: a dated item's day, a pinned one's topic. Empty on the closing line. */
  lead: string;
  /** What follows the lead, as plain text. */
  text: string;
  /** The item's own page: the last wiki link it makes, else its first link out. */
  href?: string | undefined;
}

/** The stored section's heading. The block that carries it is the news; the ticker's own heading takes the id. */
const HEADING = /<h2[^>]*id="latest-news"[^>]*>[\s\S]*?<\/h2>/;
/** The most the ticker shows of an item whose first sentence runs long. */
const HEADLINE = 110;
const hrefs = (html: string) => [...html.matchAll(/<a\s[^>]*?href="([^"]+)"/g)].map(m => m[1] ?? '');

function newsItem(html: string): NewsItem {
  const [opening = '', lead = ''] = html.match(/^\s*(?:<p[^>]*>)?\s*<strong>([\s\S]*?)<\/strong>/) ?? [];
  const links = hrefs(html);
  return {
    lead: describe(lead, Infinity),
    text: describe(html.slice(opening.length), Infinity),
    href: links.filter(h => h.startsWith('/')).at(-1) ?? links[0],
  };
}

/**
 * A homepage's blocks as its news and everything else. The news block holds a
 * pinned list, a dated list after it, and a closing paragraph; `section` is
 * that block in full without its heading, which /news draws whole.
 */
export function splitNews(content: Block[]): { items: NewsItem[]; closing?: NewsItem; section?: Block; blocks: Block[] } {
  const block = content.find(b => b.type === 'content' && HEADING.test(b.text || ''));
  if (block?.type !== 'content') return { items: [], blocks: content };
  const section = (block.text || '').replace(HEADING, '');
  const items = [...section.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(m => newsItem(m[1] ?? ''));
  const closing = section.replace(/<ul[\s\S]*?<\/ul>/g, '').match(/<p[^>]*>([\s\S]*?)<\/p>/)?.[1];
  return {
    items,
    ...(closing && { closing: newsItem(closing) }),
    section: { ...block, text: section },
    blocks: content.filter(b => b !== block),
  };
}

/** An item's first sentence, which is its headline, without the full stop a headline does not take. */
const headline = (text: string) => describe(text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text, HEADLINE).replace(/\.$/, '');

/** The news as the ticker carries it: every item, then the closing line, each as its headline. */
export const tickerNews = ({ items, closing }: Pick<ReturnType<typeof splitNews>, 'items' | 'closing'>): NewsItem[] =>
  [...items, ...(closing ? [closing] : [])].map(item => ({ ...item, text: headline(item.text) }));
