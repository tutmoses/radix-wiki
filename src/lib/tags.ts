// src/lib/tags.ts — the tag hierarchy and the walks over it.

import type { MetadataKeyDefinition as FormantMetadataKey } from 'wiki-formant/taxonomy';
import { createTree, type WikiNode } from 'wiki-formant/tree';
import { categoryLabel } from '@/lib/utils';

/** The shared definition plus this wiki's two extra key types and its `required` flag. */
export interface MetadataKeyDefinition extends FormantMetadataKey {
  type: 'text' | 'date' | 'url' | 'select' | 'user' | 'resource_address';
  required?: boolean;
}

/** A–Z, or most recently updated first (by the `date` field where the section declares one). */
export type SortOrder = 'title' | 'recent';

/** A `wiki-formant/tree` node with this wiki's XRD balance gates and its own key types. */
export interface TagNode extends WikiNode {
  children?: TagNode[];
  sort?: SortOrder;
  xrd?: { create?: number; edit?: number };
  metadataKeys?: MetadataKeyDefinition[];
  /** The listing's document `<title>` where `name` alone would repeat its main article's. */
  seoTitle?: string;
}

// One status scale for every project catalogue: ecosystem, tools and AI agents.
const PROJECT_STATUS: MetadataKeyDefinition = { key: 'status', label: 'Status:', type: 'select', options: ['🟢 Active', '🟢 Testnet', '🟠 Dormant', '🔴 Closed'], required: true };

// Shared by developers/tools and developers/ai-agents: both catalogue third-party
// projects, and the pages move between them. If only one node declared these keys,
// moving a page would leave its status/licence/links in the JSON column but render
// nothing, and `status` would stop being required on edit.
const TOOL_METADATA_KEYS: MetadataKeyDefinition[] = [
  PROJECT_STATUS,
  { key: 'website', label: 'Website:', type: 'url' },
  { key: 'github', label: 'GitHub:', type: 'url' },
  { key: 'x', label: 'X:', type: 'url' },
  { key: 'telegram', label: 'Telegram:', type: 'url' },
  { key: 'license', label: 'License:', type: 'text' },
  { key: 'team', label: 'Team:', type: 'text' },
  { key: 'founded', label: 'Founded:', type: 'date' },
];

export const TAG_HIERARCHY: TagNode[] = [
  { name: 'Homepage', slug: '', hidden: true, xrd: { edit: 100_000 } },
  {
    name: '📚 Contents',
    slug: 'contents',
    description: 'The encyclopedic core of RADIX Wiki — protocol fundamentals, ecosystem history, research, releases, and reference material on the Radix DLT.',
    children: [
      {
        name: 'Tech',
        slug: 'tech',
        description: 'Deep technical coverage of the Radix protocol — Cerberus consensus, Radix Engine, Scrypto, scalability research, and core architecture.',
        children: [
          { name: 'Comparisons', slug: 'comparisons', description: 'Side-by-side comparisons of Radix against Ethereum, Solana, and other ledgers — feature, performance, and architecture differences.' },
          { name: 'Core Concepts', slug: 'core-concepts', description: 'Foundational ideas behind Radix — assets as primitives, atomic composability, finality, sharding, and DeFi-native design.' },
          // `assets` so the $XRD article names its token: its infobox shows the live price,
          // and /charts and the token page link back to it.
          { name: 'Core Protocols', slug: 'core-protocols', mainArticle: 'contents/tech/core-protocols/radix-engine', description: 'The protocols that power Radix — Cerberus consensus, Radix Engine state machine, transaction manifests, and the ledger model.',
            metadataKeys: [{ key: 'assets', label: 'Asset:', type: 'resource_address' }] },
          { name: 'Releases', slug: 'releases', mainArticle: 'contents/tech/releases/protocol-updates', description: 'Major Radix protocol upgrades and Babylon-era release notes — what shipped, when, and what each release unlocks.' },
          { name: 'Research', slug: 'research', description: 'Active research efforts driving the Radix roadmap — Xi’an, Hyperscale, MFA Security Shield, RAC, and academic papers behind them.' },
          { name: 'Operations', slug: 'operations', hidden: true },
        ],
      },
      {
        name: 'History / Events',
        slug: 'history',
        sort: 'recent',
        // No `mainArticle`: History of Radix is this category's hub article (the
        // empty slug), not a topic its pages are part of. It traces the protocol's
        // lineage and says nothing about the workshops and hackathons filed here,
        // so it must not head them as a series.
        description: 'A chronological record of Radix milestones — conferences, hackathons, mainnet upgrades, and pivotal community moments.',
        metadataKeys: [
          { key: 'attendees', label: 'Attendees:', type: 'text'},
          { key: 'date', label: 'Date:', type: 'date' },
          { key: 'endDate', label: 'End date:', type: 'date' },
          { key: 'location', label: 'Location:', type: 'text' },
          { key: 'type', label: 'Type:', type: 'select', options: ['Conference', 'Hackathon', 'Milestone', 'Workshop'] },
          { key: 'website', label: 'Website:', type: 'url' }
        ]},
      { name: 'Resources', slug: 'resources', description: 'Practical resources for Radix users and builders — legal templates, Python scripts, and external tooling references.', children: [
        { name: 'Legal', slug: 'legal', description: 'Legal templates, terms, and compliance references relevant to building and operating on Radix.' },
        { name: 'Python Scripts', slug: 'python-scripts', description: 'Reusable Python utilities for interacting with the Radix Gateway, Babylon transactions, and on-chain data.' },
      ] },
    ],
  },
  { name: '👾 Developers',
    slug: 'developers',
    metadataKeys: [
      { key: 'difficulty', label: 'Difficulty:', type: 'select', options: ['Beginner', 'Intermediate', 'Advanced'] },
      { key: 'estimatedTime', label: 'Est. Time:', type: 'text' },
      { key: 'prerequisites', label: 'Prerequisites:', type: 'text' },
      { key: 'language', label: 'Language:', type: 'text' },
      // 'text', not 'url': these carry a human label ("Getting Rust & Scrypto") that a
      // url-typed field would flatten to a bare hostname in the infobox.
      { key: 'officialDocs', label: 'Official Docs:', type: 'text' },
    ],
    description: 'Build on Radix — tutorials, guides, design patterns, and API references for Scrypto, transaction manifests, and the Radix stack.',
    children: [
      { name: 'Getting Started', slug: 'getting-started', description: 'Install Scrypto, write your first blueprint, and deploy to the network.' },
      { name: 'Scrypto', slug: 'scrypto', mainArticle: 'contents/tech/core-protocols/scrypto-programming-language', seoTitle: 'Scrypto Developer Guides: Resources, Auth and Testing', description: 'Scrypto is Radix’s Rust SDK for writing smart contracts. Tokens and NFTs are resources a contract holds in vaults, rather than balances it records in a table. These guides cover resources, authorization, testing and design patterns.',
        metadataKeys: [
          { key: 'patternType', label: 'Pattern Type:', type: 'text' },
          { key: 'concepts', label: 'Concepts:', type: 'text' },
        ] },
      { name: 'Transactions', slug: 'transactions', mainArticle: 'contents/tech/core-protocols/transaction-manifests', description: 'Transaction manifests, lifecycle, and submission.' },
      { name: 'Frontend', slug: 'frontend', description: 'Connect wallets, read ledger state, and authenticate users.' },
      { name: 'Infrastructure', slug: 'infrastructure', description: 'Run a node, use the APIs, and integrate off-ledger services with Radix.' },
      { name: 'AI Agents', slug: 'ai-agents',
        description: 'Building AI agents on Radix — x402 agentic payments, policy-constrained agent wallets, MCP servers, and context packs for coding agents.',
        metadataKeys: TOOL_METADATA_KEYS },
      { name: 'Tools', slug: 'tools', sort: 'recent',
        description: 'Open-source developer tools, libraries, SDKs, and utilities for building on Radix — with status, source, and license metadata.',
        metadataKeys: TOOL_METADATA_KEYS },
    ] },
  { name: '🌐 Ecosystem',
    slug: 'ecosystem',
    sort: 'recent',
    description: 'Projects building on Radix — DeFi protocols, NFT platforms, infrastructure, DAOs, and tooling, with status, team, and asset metadata.',
    metadataKeys: [
      { key: 'assets', label: 'Asset:', type: 'resource_address' },
      PROJECT_STATUS,
      { key: 'category', label: 'Category:', type: 'select', options: ['DAO Platform', 'DeSci', 'Education', 'Finance', 'Gaming', 'Infrastructure', 'Launchpad', 'Media', 'NFT Platform', 'Oracle', 'Stablecoin', 'Staking', 'Studio', 'Token'], required: true },
      // Free text, not a facet: the values range from mainnet against Stokenet to
      // the other chains a project ships on, and carry their own dates and links.
      { key: 'network', label: 'Network:', type: 'text' },
      { key: 'founded', label: 'Founded:', type: 'date' },
      { key: 'website', label: 'Website:', type: 'url' },
      { key: 'x', label: 'X:', type: 'url' },
      { key: 'telegram', label: 'Telegram:', type: 'url' },
      { key: 'github', label: 'GitHub:', type: 'url' },
      { key: 'team', label: 'Team:', type: 'text' },
      { key: 'open positions', label: 'Open Positions:', type: 'text' },
    ],
    xrd: { create: 20_000 } },
  { name: '✍️ Blog', slug: 'blog', sort: 'recent', seoTitle: 'Radix News: Week in Review and Analysis',
    description: 'Radix news every week: the Week in Review covers releases, governance, exchanges and the ledger, alongside essays on the protocol and its ecosystem.',
    metadataKeys: [{ key: 'date', label: 'Published:', type: 'date' }], xrd: { create: 50_000 } },
  {
    name: '💡 Ideas Pipeline',
    slug: 'ideas',
    sort: 'recent' as SortOrder,
    description: 'A community-curated pipeline of proposals, feature requests, and research ideas for Radix — tracked from discussion through delivery.',
    metadataKeys: [
      { key: 'status', label: 'Status:', type: 'select', options: ['🔴 Discussion', '🟠 Proposed', '🟡 Approved', '🔵 In Progress', '🟢 Done'], required: true },
      { key: 'priority', label: 'Priority:', type: 'select', options: ['㆔ High', '㆓ Medium', '⼀ Low'] },
      { key: 'workingGroup', label: 'Working Group:', type: 'select', options: ['📈 Marketing', '💻 Developer', '📊 Market Maker', '🌐 Server / Infrastructure', '💼 Business Development', '🗂️ Other'] },
      { key: 'assignee', label: 'Assignee:', type: 'user' },
      { key: 'deputy', label: 'Deputy:', type: 'user' },
      { key: 'target', label: 'Target:', type: 'date' },
    ],
    // No $XRD bar: anyone signed in, a passkey account with no wallet included, works the board.
    xrd: { create: 0, edit: 0 },
  },
  {
    name: '⚖️ Policy',
    slug: 'policy',
    description: 'RADIX Wiki editorial policy: the seven standards every article is held to, namely verifiability, neutral point of view, no original research, notability, conflict of interest, freshness and editorial notices.',
  },
];

// Article-assessment grade — a global key merged onto every page (Wikipedia-style quality scale).
const GLOBAL_METADATA_KEYS: MetadataKeyDefinition[] = [
  { key: 'quality', label: 'Quality:', type: 'select', options: ['📄 Stub', '🌱 Start', '🥉 C-class', '🥈 B-class', '🥇 Good', '⭐ Featured'] },
];

const AUTHOR_ONLY_PATHS = new Set(['blog']);
// Ideas are shared work items on a board, not authored articles: whoever files a
// card does not own it, so any editor may retire one the way any editor may move it.
export const SHARED_PATHS = new Set(['ideas']);
const LOCKED_PAGES = new Set(['ecosystem/radix-namespace','ecosystem/xrd-domains']);
export const isLockedPage = (tagPath: string, slug: string): boolean => LOCKED_PAGES.has(`${tagPath}/${slug}`);

/** `tagPath` is `under` or nested beneath it, matched by whole segment: `ecosystem` does not take `ecosystem-news`. */
export const isWithin = (tagPath: string, under: string): boolean =>
  tagPath === under || tagPath.startsWith(under + '/');

/** A path is under `paths` when it is one of them or nested beneath one. */
const isUnder = (paths: Set<string>, tagPath: string): boolean =>
  [...paths].some(p => isWithin(tagPath, p));

/** Pages here belong to the board, not to their author — any editor can delete them. */
const isSharedPath = (tagPath: string): boolean => isUnder(SHARED_PATHS, tagPath);

/**
 * The Ideas cards under each status the board offers, matched by label so an
 * option whose decoration changed still matches. A card with any other status
 * gets a last column of its own. The board and get_ideas_board both place cards
 * by this, so a card cannot sit on one and be missing from the other.
 */
export function boardColumns<T extends { metadata?: Record<string, string> | null }>(cards: T[]): { label: string; items: T[] }[] {
  const labels = (getMetadataKeys(['ideas']).find(k => k.key === 'status')?.options ?? []).map(o => categoryLabel(o));
  const under = (card: T) => categoryLabel(card.metadata?.status);
  const unplaced = cards.filter(c => !labels.includes(under(c)));
  return [
    ...labels.map(label => ({ label, items: cards.filter(c => under(c) === label) })),
    ...(unplaced.length ? [{ label: 'Uncategorized', items: unplaced }] : []),
  ];
}

export const TAG_TREE = createTree<TagNode>(TAG_HIERARCHY, { globalKeys: GLOBAL_METADATA_KEYS });

interface TagPathContext {
  node: TagNode | null;
  isValid: boolean;
  isAuthorOnly: boolean;
  sort: SortOrder;
  /** Inherited down the trail — the topic an article says it is part of. */
  mainArticle?: string | undefined;
  xrdRequirements: NonNullable<TagNode['xrd']>;
  metadataKeys: MetadataKeyDefinition[];
}

/** The shared walk (`wiki-formant/tree`), plus the two things only this wiki reads: XRD gates and author-only paths. */
function resolveTagPath(pathSegments: string[]): TagPathContext {
  const r = TAG_TREE.resolve(pathSegments);
  return {
    node: r.node,
    isValid: r.valid,
    isAuthorOnly: r.valid && isUnder(AUTHOR_ONLY_PATHS, pathSegments.join('/')),
    sort: r.sort === 'recent' ? 'recent' : 'title',
    mainArticle: r.mainArticle,
    // The homepage is no category, so its gate is the root node's, read directly.
    xrdRequirements: Object.assign({}, ...(pathSegments.join('/') ? r.trail : TAG_HIERARCHY.filter(n => !n.slug)).map(n => n.xrd ?? {})),
    metadataKeys: r.metadataKeys as MetadataKeyDefinition[],
  };
}

export const findTagByPath = (pathSegments: string[]): TagNode | null => resolveTagPath(pathSegments).node;
export const isValidTagPath = (pathSegments: string[]): boolean => resolveTagPath(pathSegments).isValid;
/** A tag path's display name: its declared name, else its last segment unslugged. */
export const tagLabel = (pathSegments: string[]): string =>
  categoryLabel(findTagByPath(pathSegments)?.name) || (pathSegments.at(-1) ?? '').replace(/-/g, ' ');
export const isAuthorOnlyPath = (tagPath: string): boolean => resolveTagPath(tagPath.split('/')).isAuthorOnly;
export const canEditAuthorOnlyPage = (page: { authorId: string | null; editorIds?: string[] }, userId: string): boolean =>
  page.authorId === userId || (page.editorIds ?? []).includes(userId);
/**
 * Whether a user may delete a page: the one rule the editor's button, the API and
 * delete_page apply. Its author may; on a shared board, so may anyone who clears
 * the bar to edit it (`board`, which the caller checks against the wallet). The
 * homepage, a hub article, a locked page and someone else's page are refused.
 */
export function deleteRight(
  page: { tagPath: string; slug: string; authorId: string | null; editorIds?: string[] },
  userId: string,
): { kind: 'author' | 'board' } | { kind: 'refused'; reason: string } {
  const refused = (reason: string) => ({ kind: 'refused' as const, reason });
  if (!page.slug) return refused(page.tagPath ? 'A hub article is its category\'s own page and cannot be deleted' : 'The homepage cannot be deleted');
  if (isLockedPage(page.tagPath, page.slug)) return refused('This page is locked and cannot be deleted');
  if (isAuthorOnlyPath(page.tagPath) && !canEditAuthorOnlyPage(page, userId)) return refused('You can only delete your own pages in this category');
  if (page.authorId === userId) return { kind: 'author' };
  if (isSharedPath(page.tagPath)) return { kind: 'board' };
  return refused('Only its author can delete this page');
}

const XRD_DEFAULTS = { create: 10_000, edit: 20_000 } as const;

export function getXrdRequired(action: 'create' | 'edit', tagPath: string): number {
  return resolveTagPath(tagPath.split('/')).xrdRequirements[action] ?? XRD_DEFAULTS[action];
}

/**
 * An action's $XRD bar in words, for the agent-facing descriptions: the default
 * and every path that sets its own, which then holds beneath it too.
 */
export function xrdGates(action: 'create' | 'edit'): string {
  const own = TAG_TREE.paths().filter(p => !p.hidden && p.node.xrd?.[action] !== undefined)
    .map(p => `${p.path} ${p.node.xrd![action]!.toLocaleString('en')}`);
  return `${XRD_DEFAULTS[action].toLocaleString('en')} $XRD${own.length ? ` (${own.join(', ')})` : ''}`;
}

// $XRD requirements are a minimum wallet balance, not a fee — the balance is read, never spent.
export const XRD_NOT_A_FEE = 'Your XRD is never spent — this is a wallet balance check, not a fee.';
export const getMetadataKeys = (pathSegments: string[]): MetadataKeyDefinition[] => resolveTagPath(pathSegments).metadataKeys;
/**
 * The article a page under this tag path is "part of a series on". Inherited,
 * unlike `TagNode.mainArticle` read directly — a category page names *its own*
 * main article, an article names the nearest topic above it.
 */
export const getMainArticle = (tagPath: string): string | undefined => resolveTagPath(tagPath.split('/')).mainArticle;
export const getSortOrder = (pathSegments: string[]): SortOrder => resolveTagPath(pathSegments).sort;
export const getVisibleTags = (hierarchy: TagNode[] = TAG_HIERARCHY): TagNode[] => hierarchy.filter(n => !n.hidden);

/** Every tag path in the tree, depth-first, parents before children, with `hidden` inherited. */
export const tagPaths = () => TAG_TREE.paths();

/** Tag paths declared hidden — wiki-internal surfaces (operations logs), not article space. */
export const HIDDEN_TAG_PATHS: string[] = TAG_TREE.hiddenPaths;
