// scripts/seed-infographics.mjs – embed radix.wiki infographics (drawn by
// brand-assets/generate-infographics.mjs) into their wiki pages as a responsive <figure> content block.
//
// Idempotent: keyed on data-graphic="<marker>" (re-run replaces in place). Writes
// one revisions row per changed page. Skips locked pages. Run: node scripts/seed-infographics.mjs
// [--dry-run] [--message "why the figures changed"]
import { isLockedPage, withClient, embedFigure, readPage, argOf } from './wiki-utils.ts';
import { figureBlock } from '../brand-assets/kit.mjs';
import { svgOf } from '../brand-assets/generate-infographics.mjs';

/** Where a figure goes: after the block holding `marker`, which must be on the page. */
const after = (marker) => (blocks) => {
  const i = blocks.findIndex((b) => b.text?.includes(marker));
  if (i < 0) throw new Error(`${marker} missing`);
  return i + 1;
};

const SPECS = [
  {
    file: '01-radix-engine', marker: 'radix-engine',
    tagPath: 'contents/tech/core-protocols', slug: 'radix-engine',
    heading: 'The Radix Engine',
    intro: 'The Radix Engine executes every Scrypto smart contract across four layers, resting on Cerberus consensus. Unlike a general-purpose VM, it is asset-oriented – tokens and NFTs are native primitives rather than balances in a mapping.',
    caption: 'The Radix Engine stack – four layers on Cerberus consensus.',
  },
  {
    file: '02-org-structure', marker: 'radix-org-structure',
    tagPath: 'ecosystem', slug: 'radix-foundation',
    heading: 'Organizational Structure at a Glance',
    intro: 'Radix is run by a <a href="/contents/history/radix-corporate-structure" rel="noopener">family of legal entities</a>: the not-for-profit Radix Foundation, registered in the UK and in Jersey, and its subsidiaries. RDX Works, a separate company the Foundation paid under contract, built the core protocol until February 2025, when the Foundation took development in-house. Since 2026 the Foundation has been handing governance over to Radix DAO LLC, owned by the community, with the elected Radix Accountability Council as the bridge.',
    caption: 'The Radix entity group and the 2026 Foundation-to-DAO governance handover.',
  },
  {
    file: '02-org-structure', marker: 'radix-org-structure',
    tagPath: 'contents/tech/core-concepts', slug: 'radix-governance',
    heading: 'The Radix Governance Map',
    intro: 'Radix governance spans a family of legal entities and an in-progress handover from the Radix Foundation to a community-owned DAO. The map below shows who holds what today and where authority is heading.',
    caption: 'The Radix entity group and the 2026 Foundation-to-DAO governance handover.',
  },
  {
    // Figure only: it illustrates the question-headed section it follows, which carries the prose.
    file: '04-cerberus-commit', marker: 'cerberus-commit',
    tagPath: 'contents/tech/core-protocols', slug: 'cerberus-consensus-protocol',
    heading: 'Cerberus Cross-Shard Commit',
    caption: 'Core-Cerberus, from section 4 of the academic paper: four steps per shard, with no vote between shards.',
    after: 'id="cross-shard-commit"',
  },
  // Figure only, each after the section it draws.
  { file: '11-token-company-flows', marker: 'token-company-flows', heading: 'Where the Money Went',
    tagPath: 'ecosystem', slug: 'radix-foundation', after: "<h2>What do the token company's accounts show?</h2>",
    caption: 'Totals from the audited accounts of Radix Tokens (Jersey), 2021 to 2023: what the company made, which named payees it paid or lost money to, and what was left at the end of 2023.' },
  { file: '09-manifest-anatomy', marker: 'manifest-anatomy', heading: 'Anatomy of a Manifest',
    tagPath: 'developers/transactions', slug: '01-manifest-language', after: '<h2>Common Patterns</h2>',
    caption: 'The Simple Token Transfer above, instruction by instruction: the fee is locked, then the tokens move from vault to worktop to bucket to vault.' },
  { file: '10-badge-proof-auth', marker: 'badge-proof-auth', heading: 'Badge, Proof, Auth Zone',
    tagPath: 'contents/tech/core-concepts', slug: 'access-rules-and-auth-zones', after: '<h2>How a check is resolved</h2>',
    caption: 'A badge never leaves its vault: a proof of it goes onto the auth zone, and the access rule is tested against the zone before the method body runs.' },
  { file: '13-package-code', marker: 'package-code', heading: 'What a Package Stores',
    tagPath: 'contents/tech/core-concepts', slug: 'blueprints-and-packages', after: 'id="what-a-package-holds"',
    caption: 'Publishing a package puts its code on the ledger twice, as uploaded and with metering added, beside its definitions, schemas, royalties and dependencies.' },
  { file: '14-gateway-v2', marker: 'gateway-v2-storage', heading: 'How Gateway v2 Stores History',
    tagPath: 'ecosystem', slug: 'gateway-v2', after: '<h2>Introduction</h2>',
    caption: 'Gateway v2 keeps recent data in its own database and publishes older history as archives anyone can download.' },
  ...[
    { file: '05-hyperscale-layers', marker: 'hyperscale-layers', heading: 'Three Layers, One Clock', after: 'id="how-it-works"',
      caption: 'hyperscale-rs runs three consensus mechanisms: the beacon chain assigns committees, each shard orders its own transactions, and execution is voted on separately.' },
    { file: '06-hyperscale-commit', marker: 'hyperscale-commit', heading: 'Cross-Shard Commitment', after: 'id="cross-shard"',
      caption: 'A transaction that touches several shards commits on all of them or aborts on all of them, with no coordinator and no vote between shards.' },
    { file: '07-hyperscale-split', marker: 'hyperscale-split', heading: 'Splitting a Shard', after: 'id="network-shape"',
      caption: 'A shard splits while it keeps producing blocks, and its children take over once both can seat a full committee.' },
    { file: '08-hyperscale-leg-local', marker: 'hyperscale-leg-local', heading: 'Leg Local Execution', after: 'id="contention"',
      caption: 'Leg local execution confines the atomically committed part of a cross-shard swap to the pool shard.' },
    { file: '12-pq-quorum', marker: 'hyperscale-pq-quorum', heading: 'Post-Quantum Quorums', after: '<h2>What happens next?</h2>',
      caption: 'One shard\'s quorum certificate with BLS signatures and with Falcon signatures, drawn to the same scale, and the beacon committee the redesign sends shard headers to.' },
  ].map((s) => ({ ...s, tagPath: 'contents/tech/research', slug: 'hyperscale-rs' })),
];

// The strip/wrap transform is kit.figureBlock, so the border colour cannot drift from the kit's.
function figureHtml(s) {
  const figure = figureBlock(svgOf(s.file).svg.trim(), {
    marker: s.marker,
    label: `radix.wiki infographic – ${s.heading}`,
    caption: s.caption,
  });
  return s.intro ? `<h2>${s.heading}</h2>\n<p>${s.intro}</p>\n${figure}` : figure;
}

await withClient(async (client) => {
  for (const s of SPECS) {
    if (isLockedPage(s.tagPath, s.slug)) { console.log(`LOCKED, skip ${s.tagPath}/${s.slug}`); continue; }
    const page = await readPage(client, s.tagPath, s.slug);
    if (!page) { console.log(`SKIP ${s.tagPath}/${s.slug} – not found`); continue; }

    const res = await embedFigure(client, page, {
      marker: s.marker,
      html: figureHtml(s),
      place: s.after && after(s.after),
      message: argOf('--message') ?? `Add the "${s.heading}" infographic.`,
      dry: process.argv.includes('--dry-run'),
    });
    if (!res) { console.log(`${s.tagPath}/${s.slug}: unchanged, skip`); continue; }
    console.log(`${s.tagPath}/${s.slug}: ${res.action}; ${res.blocks.length} blocks; rev ${res.version}`);
  }
});
