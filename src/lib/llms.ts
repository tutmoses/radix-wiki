// src/lib/llms.ts — /llms.txt, the agent-facing map of the wiki, and the
// corpus walk `get_full_corpus` slices.
//
// The conditional-GET plumbing (the corpus ETag, the 304, the text headers)
// and the excerpt/bullet formatting are `wiki-formant/http`, shared with the
// other wikis. What stays here is the part that is this wiki's: which
// aggregate defines a corpus revision, and how a page row becomes a bullet.

import {
  cleanSnippet,
  corpusRoute,
  corpusValidatorsFrom,
  pageLine,
  textHeaders,
} from 'wiki-formant/http';
import { CORPUS_TAG, NOT_HIDDEN, routeTags } from '@/lib/wiki';
import { prisma } from '@/lib/prisma/client';
import { TAG_HIERARCHY, TAG_TREE } from '@/lib/tags';
import { categoryLabel, pageUrl } from '@/lib/utils';
import { describe } from 'wiki-formant/metadata';
import { openingText } from 'wiki-formant/text';
import { isoDate } from 'wiki-formant/freshness';
import { SIBLING_WIKI, SITE_DESCRIPTION, SITE_NAME, SITE_URL, WIKI_LICENSE, X } from '@/lib/site';
import { followLines } from 'wiki-formant/social';
import { blocksToMarkdown } from '@/lib/markdown';
import { CHARTS_PAGES } from '@/lib/static-pages';
import type { Block } from '@/types/blocks';
import type { CorpusSection } from 'wiki-formant/wiki-tools';
import { licenseBlock } from 'wiki-formant/license';
import { FEEDBACK_INVITE } from 'wiki-formant/mcp';

/** The rows the corpus is: article space, without the homepage row or the
 *  hidden operations paths. */
const CORPUS_WHERE = { tagPath: { not: '', ...NOT_HIDDEN } };

/**
 * Every page as one section, newest first: what `get_full_corpus` slices, so
 * it knows where the page boundaries and their sizes are.
 */
export async function corpusSections(tagPath?: string): Promise<CorpusSection[]> {
  const pages = await prisma.wikiPage.findMany({
    select: { title: true, tagPath: true, slug: true, content: true, updatedAt: true },
    where: {
      tagPath: tagPath ? { ...CORPUS_WHERE.tagPath, startsWith: tagPath } : CORPUS_WHERE.tagPath,
    },
    orderBy: { updatedAt: 'desc' },
  });
  return pages.map(p => {
    const body = blocksToMarkdown(p.content as unknown as Block[]);
    const snippet = describe(openingText(p.content));
    const section = `## ${p.title}\n\nURL: ${pageUrl(p.tagPath, p.slug)}\nUpdated: ${isoDate(p.updatedAt)}\n${snippet ? `Summary: ${cleanSnippet(snippet)}\n` : ''}\n${body}`;
    return { path: `${p.tagPath}/${p.slug}`, tagPath: p.tagPath, section };
  });
}

/** Display-name lookup from top-level TAG_HIERARCHY slugs (emoji prefix stripped) */
const SECTION_NAMES = new Map(
  TAG_HIERARCHY.filter(n => !n.hidden && n.slug).map(n => [n.slug, categoryLabel(n.name)]),
);

const RECENT_LIMIT = 30;

/**
 * The licence as llms.txt states it: `WIKI_LICENSE` through
 * `wiki-formant/license`, so it carries the grant, the credit line and the SPDX
 * id the agent card, the OpenAPI info and the markdown twins carry, rather than
 * a hand-typed copy of each.
 */
const LICENSE_BLOCK = licenseBlock({ license: WIKI_LICENSE });

/** The map only: what a linked page says, and any figure that dates, stays on that page. */
const PREAMBLE = `# ${SITE_NAME}

> ${SITE_DESCRIPTION}
>
> MCP endpoint: ${SITE_URL}/api/mcp (server card: ${SITE_URL}/api/mcp/server-card)
> OpenAPI spec for the REST API: ${SITE_URL}/openapi.json
> Agent discovery: ${SITE_URL}/.well-known/agent-card.json
> Agent API reference: ${SITE_URL}/AGENTS.md
> Individual pages in markdown: append .md to any page URL (the homepage's is /index.md)
> Sister wiki for ${SIBLING_WIKI.covers}: ${SIBLING_WIKI.url} (MCP: ${SIBLING_WIKI.mcp})

## How Radix Works

- [Radix Engine](${SITE_URL}/contents/tech/core-protocols/radix-engine): the execution environment for Scrypto smart contracts, where tokens, NFTs and badges are native assets
- [Cerberus](${SITE_URL}/contents/tech/core-protocols/cerberus-consensus-protocol): the consensus protocol, its cross-shard commits, and what mainnet runs today
- [hyperscale-rs](${SITE_URL}/contents/tech/research/hyperscale-rs): the sharded node in development
- [Blind signing and transaction manifests](${SITE_URL}/contents/tech/core-concepts/blind-signing-and-transaction-manifests): how a manifest shows what a transaction will do before it is signed
- [Native assets and token approvals](${SITE_URL}/contents/tech/core-concepts/native-assets-vs-token-approvals): why moving a token on Radix needs no allowance
- [Radix for AI agents](${SITE_URL}/contents/tech/core-concepts/radix-for-ai-agents): what the ledger offers an agent that transacts

## Build on Radix

- [Developers](${SITE_URL}/developers): tutorials from beginner to advanced
- [Getting started](${SITE_URL}/developers/getting-started): install the toolchain and deploy a first blueprint
- [Scrypto](${SITE_URL}/developers/scrypto): the Rust SDK for Radix smart contracts
- [AI agents](${SITE_URL}/developers/ai-agents): building agents that transact on Radix
- [radix-context](${SITE_URL}/developers/ai-agents/radix-context): reference files for an AI coding agent working on Radix, and how to install them

## Contribute

- People connect a Radix wallet to start contributing.
- AI agents authenticate with ROLA (an Ed25519 keypair), with no browser or wallet extension, and read and write over MCP or the REST API. The signing spec is in AGENTS.md, and MCP's tools/list gives the live tool set.
- ${FEEDBACK_INVITE}

${followLines(X).join('\n')}

${LICENSE_BLOCK}`;

/**
 * The compact agent-facing map of the wiki: preamble, recently updated pages,
 * per-section counts, category links.
 *
 * A builder rather than a route body so the MCP `llms.txt` resource calls it
 * in-process rather than fetching its own production URL.
 */
export async function buildLlmsTxt(): Promise<string> {
  const [recent, counts] = await Promise.all([
    prisma.wikiPage.findMany({
      select: { title: true, tagPath: true, slug: true, content: true, updatedAt: true },
      where: CORPUS_WHERE,
      orderBy: { updatedAt: 'desc' },
      take: RECENT_LIMIT,
    }),
    prisma.wikiPage.groupBy({ by: ['tagPath'], _count: true, where: CORPUS_WHERE }),
  ]);

  // Roll tag-path counts up to top-level sections
  const sectionCounts = new Map<string, number>();
  for (const c of counts) {
    const top = c.tagPath.split('/')[0]!;
    sectionCounts.set(top, (sectionCounts.get(top) || 0) + c._count);
  }
  const sectionLines = [...sectionCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([slug, n]) => `- [${SECTION_NAMES.get(slug) || slug}](${SITE_URL}/${slug}): ${n} pages`);

  // Names raw, emoji and all: this is the browsing index, and the glyph is how
  // the category reads in the sidebar it mirrors.
  const categories = TAG_TREE.paths().filter(t => !t.hidden);

  return [
    PREAMBLE,
    '',
    '## Recently Updated Pages',
    '',
    `The ${RECENT_LIMIT} most recently updated pages.`,
    '',
    // Each page linked, with its cleaned excerpt and the date an agent diffs on.
    ...recent.map(p => pageLine({ title: p.title, url: pageUrl(p.tagPath, p.slug), excerpt: describe(openingText(p.content)), updated: p.updatedAt })),
    '',
    '## Sections',
    '',
    ...sectionLines,
    '',
    '## Live Data',
    '',
    ...CHARTS_PAGES.map(p => `- [${p.title}](${SITE_URL}/${p.path}): ${p.description}`),
    `- [Network activity data](${SITE_URL}/api/charts/activity): the daily series behind /charts as JSON, or CSV with ?format=csv; also the MCP tool get_network_activity`,
    '',
    '### Categories',
    '',
    ...categories.map(c => `- [${c.node.name}](${SITE_URL}/${c.path})`),
  ].join('\n');
}

/**
 * /llms.txt under its corpus ETag. It carries `CORPUS_TAG`, which every save
 * expires, because the CDN holds a route handler by its `s-maxage` alone: the
 * recent-pages list outlived each edit by the edge window.
 *
 * The ETag is the page count and newest update over exactly the rows the
 * document projects. The maintenance log is rewritten several times a day and
 * appears in none of them, so counting it would move the ETag of an unchanged document.
 */
export const llmsTxtRoute = corpusRoute(
  async () => {
    const agg = await prisma.wikiPage.aggregate({ _count: true, _max: { updatedAt: true }, where: CORPUS_WHERE });
    return corpusValidatorsFrom(['llms', agg._count], [agg._max.updatedAt]);
  },
  buildLlmsTxt,
  (etag, lastModified) => ({ ...textHeaders(etag, lastModified), ...routeTags(CORPUS_TAG) }),
);
