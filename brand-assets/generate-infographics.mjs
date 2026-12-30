// The brand + drawing kit lives in kit.mjs (shared with scripts/wir-figure.mjs).
// Only the durable NN-* builders and their org-chart-specific helpers live here.
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { BRAND, C, MONO, t, paras, card, sectionLabel, numChip, arrowR, statMini, frame, renderPngs } from './kit.mjs';

const ASSETS = dirname(fileURLToPath(import.meta.url));

// ============================ The Radix Engine =============================
// Layers + one-liners grounded in radix.wiki's own pages
// (contents/tech/core-protocols/{application,system,vm,kernel}-layer, radix-engine,
// cerberus-consensus-protocol, scrypto-programming-language).
function radixEngine() {
  // 760 is the width figureBlock actually displays at; drawing wider shrinks every label.
  const W = 760, H = 671, L = 48, R = W - L, w = R - L;
  let b = paras(L, 150, 'The Radix Engine is the execution environment for every Scrypto smart contract – purpose-built for DeFi, where tokens and NFTs are native assets rather than balances in a mapping.', 93, { size: 14, lh: 21, fill: C.text2 });
  b += sectionLabel(L, 227, 'FOUR LAYERS, TOP TO BOTTOM');
  const layers = [
    { name: 'Application', tag: 'topmost', desc: 'Your Scrypto blueprints, packages, and components execute here.' },
    { name: 'System', desc: 'Objects, the resource model, and modules – Metadata · Royalty · Role Assignment.' },
    { name: 'VM', desc: 'Runs blueprint code in two VMs: Scrypto (WebAssembly) and Native.' },
    { name: 'Kernel', tag: 'lowest', desc: 'Substates, actors, ownership transfer, and execution costing.' },
  ];
  const y0 = 245;
  b += stepCards(layers, y0);
  const kb = y0 + layers.length * (62 + 10);
  b += t(W / 2, kb + 2, 'runs on', { size: 11, w: 700, fill: C.muted, anchor: 'middle', ls: '0.1em' });
  b += `<path d="M${W / 2 - 6},${kb + 10} L${W / 2},${kb + 18} L${W / 2 + 6},${kb + 10}" fill="none" stroke="${C.muted}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  const cy = kb + 26, ch = 60;
  b += card(L, cy, w, ch, true);
  b += t(L + 20, cy + 27, 'Cerberus consensus', { size: 16, w: 700, fill: C.getaway });
  b += t(L + 20, cy + 47, 'Runs unsharded on Babylon: one shard, ordered by a variant of the original HotStuff.', { size: 13, w: 400, fill: C.text2 });
  return { W, H, title: 'The Radix Engine', tag: 'EXECUTION STACK', note: 'Written in Scrypto (Rust) · asset-oriented · Scrypto VM + Native VM.', body: b };
}


// ============================ Radix Organizational Structure ===============
// Boxes-and-connectors org chart grounded in radix.wiki's own pages
// (ecosystem/radix-foundation, ecosystem/rdx-works, ecosystem/radix-accountability-council,
// ideas/radix-network-dao-charter) and cross-checked against the Radix blog/knowledge base.
function line(x1, y1, x2, y2, col = C.hair, o = {}) {
  const { w = 1, dash = '' } = o;
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
}
function triDown(cx, cy, col) { return `<path d="M${cx - 5},${cy - 6} L${cx + 5},${cy - 6} L${cx},${cy} Z" fill="${col}"/>`; }
function triUp(cx, cy, col) { return `<path d="M${cx - 5},${cy + 6} L${cx + 5},${cy + 6} L${cx},${cy} Z" fill="${col}"/>`; }
function chip(x, y, label, col) {
  // 7.4px per character is the 11px mono advance; the box has to grow with the type.
  const w = label.length * 7.4 + 16;
  return `<rect x="${x}" y="${y - 13}" width="${w}" height="18" rx="4" fill="none" stroke="${col}" stroke-width="0.9"/>`
    + t(x + w / 2, y - 0.5, label, { size: 11, w: 700, fill: col, font: MONO, anchor: 'middle', ls: '0.05em' });
}
// A titled node box: accent left-bar, wrapped title/desc lines, bottom-anchored tag chip.
// `titleSlot` reserves N title rows so sibling boxes align their descriptions even when
// titles differ in line count. The chip is bottom-anchored, so h just needs to clear the text.
function node(x, y, w, h, o) {
  const { titleLines, descLines = [], tag, accent = C.hair, fill = C.surf1, dash = '', chipCol = C.muted, titleCol = C.text, titleSlot } = o;
  const slots = titleSlot || titleLines.length;
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${BRAND.radius}" fill="${fill}" stroke="${accent}" stroke-width="${dash ? 1 : 0.9}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
  if (!dash) s += `<rect x="${x}" y="${y}" width="3" height="${h}" fill="${accent}"/>`;
  titleLines.forEach((ln, i) => { s += t(x + 15, y + 24 + i * 15, ln, { size: 12.5, w: 700, fill: titleCol }); });
  const descY0 = y + 24 + slots * 15 + 4;
  descLines.forEach((ln, i) => { s += t(x + 15, descY0 + i * 15, ln, { size: 11, w: 400, fill: C.muted }); });
  if (tag) s += chip(x + 15, y + h - 12, tag, chipCol);
  return s;
}

function radixOrgChart() {
  // 760 is the width figureBlock displays at. Four subsidiary boxes across at that width
  // leave 124px of inner space for a 144px title, so the row is two-by-two instead.
  const W = 760, H = 870, L = 48, R = W - L;
  let b = paras(L, 146, 'How Radix is organized: the not-for-profit Radix Foundation, in the UK and Jersey, and its subsidiaries steward the network while governance passes to Radix DAO LLC.', 95, { size: 14, lh: 20, fill: C.text2 });

  // --- Section A: the Foundation group -------------------------------------
  b += sectionLabel(L, 198, 'THE FOUNDATION GROUP');
  // legend (line semantics), right-aligned to the margin
  b += line(520, 194, 542, 194, C.getaway, { w: 2 }) + t(548, 198, 'owns', { size: 11, w: 600, fill: C.muted });
  b += line(600, 194, 622, 194, C.jupiter, { w: 2, dash: '4 3' }) + t(628, 198, 'paid to 2025', { size: 11, w: 600, fill: C.muted });

  // top tier: Foundation (owner) + RDX Works (funded, separate)
  const fdX = 202, fdW = 214, fdY = 212, topH = 92, fdCx = fdX + fdW / 2; // 309
  b += node(fdX, fdY, fdW, topH, {
    titleLines: ['Radix Foundation'],
    descLines: ['UK company (2019) and', 'Jersey company (2024)'],
    accent: C.getaway, fill: C.gTint, chipCol: C.getaway, tag: 'NOT-FOR-PROFIT',
  });
  const rwX = 488, rwW = 224; // right-aligned to R
  b += node(rwX, fdY, rwW, topH, {
    titleLines: ['RDX Works Ltd'],
    descLines: ['Core developer to Feb 2025;', 'owned by RDX Holdings Ltd'],
    accent: C.jupiter, fill: C.oTint, dash: '4 3', chipCol: C.jupiter, tag: 'SEPARATE COMPANY',
  });
  // dashed funding link Foundation -> RDX Works
  const linkY = fdY + topH / 2;
  b += line(fdX + fdW, linkY, rwX, linkY, C.jupiter, { w: 1.4, dash: '4 3' });
  b += `<path d="M${rwX - 9},${linkY - 5} L${rwX},${linkY} L${rwX - 9},${linkY + 5}" fill="none" stroke="${C.jupiter}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;
  // 'grant funding' is 73px at 11px and the gap between the boxes is 72; the legend
  // already names the dashed line, so the inline label only has to disambiguate it.
  b += t((fdX + fdW + rwX) / 2, linkY - 8, 'contract', { size: 11, w: 700, fill: C.muted, anchor: 'middle', ls: '0.04em' });

  // ownership bus down to four subsidiaries, two by two
  const gap = 16, subW = (R - L - gap) / 2, subH = 100;
  const cols = [L, L + subW + gap];
  const centers = cols.map((x) => x + subW / 2); // 210, 550
  const busY = 320, subY1 = 338, busY2 = 460, subY2 = 478;
  const gutter = L + subW + gap / 2; // 380, clear of both boxes
  b += line(fdCx, fdY + topH, fdCx, busY, C.getaway, { w: 1.2 });
  b += line(centers[0], busY, centers[1], busY, C.getaway, { w: 1.2 });
  b += line(gutter, busY, gutter, busY2, C.getaway, { w: 1.2 });
  b += line(centers[0], busY2, centers[1], busY2, C.getaway, { w: 1.2 });
  [subY1, subY2].forEach((sy, r) => {
    const from = r === 0 ? busY : busY2;
    centers.forEach((cx) => { b += line(cx, from, cx, sy, C.getaway, { w: 1.2 }) + triDown(cx, sy, C.getaway); });
  });
  b += t(430, busY - 7, 'subsidiaries', { size: 11, w: 700, fill: C.muted, anchor: 'middle', ls: '0.06em' });

  const subs = [
    { titleLines: ['Radix Tokens (Jersey) Ltd'], titleSlot: 1, descLines: ['Issues & manages XRD;', 'JFSC-regulated treasury'], tag: 'TOKENS', accent: C.xrd, chipCol: C.xrd, fill: C.xTint },
    { titleLines: ['Radix Publishing (UK) Ltd'], titleSlot: 1, descLines: ['Dormant; holds the Radix', "Wallet's app-store listings"], tag: 'APP STORES' },
    { titleLines: ['Archetype Ltd'], titleSlot: 1, descLines: ['Holds non-open-source', 'intellectual property'], tag: 'IP' },
    { titleLines: ['Exosphere Ltd'], titleSlot: 1, descLines: ['Jersey; role not published;', 'formerly Radix Ecosystem Holding'], tag: 'JERSEY' },
  ];
  subs.forEach((s, i) => { b += node(cols[i % 2], i < 2 ? subY1 : subY2, subW, subH, s); });

  // --- divider -------------------------------------------------------------
  b += line(L, 602, R, 602, C.hair, { w: 0.5 });

  // --- Section B: governance in transition ---------------------------------
  b += sectionLabel(L, 628, 'GOVERNANCE IN TRANSITION – 2026');
  // titleSlot 2 throughout: the RAC's name needs two lines in a 198px box, and the
  // siblings reserve the same rows so their descriptions stay on one baseline.
  const flY = 646, flH = 106, aGap = 34, flW = (R - L - 2 * aGap) / 3; // 198.67
  const fx = [0, 1, 2].map((i) => L + i * (flW + aGap));
  const fc = fx.map((x) => x + flW / 2);
  b += node(fx[0], flY, flW, flH, {
    titleLines: ['Radix Foundation'], titleSlot: 2, descLines: ['Maintenance mode since', 'May 2026; pre-funds infra'], tag: 'WINDING DOWN',
  });
  b += node(fx[1], flY, flW, flH, {
    titleLines: ['Radix Accountability', 'Council'], titleSlot: 2, descLines: ['5 community-elected;', 'multi-sig steward · Feb 2026'], tag: 'BRIDGE BODY (RAC)', accent: C.getaway, fill: C.gTint, chipCol: C.getaway,
  });
  b += node(fx[2], flY, flW, flH, {
    titleLines: ['Radix DLT DAO (RDD)'], titleSlot: 2, descLines: ['Radix DAO LLC (Marshall', 'Islands, 2026); gets treasury'], tag: 'FUTURE OWNER', accent: C.getaway, fill: C.surf1, chipCol: C.muted,
  });
  // arrows between flow stages
  [[fx[0] + flW, fx[1], 'hands over'], [fx[1] + flW, fx[2], 'formed']].forEach(([x1, x2, lab]) => {
    const mid = (x1 + x2) / 2;
    b += arrowR(mid + 6, flY + flH / 2, C.neut);
    b += line(x1 + 4, flY + flH / 2, mid, flY + flH / 2, C.neut, { w: 1.4 });
    b += t(mid, flY - 6, lab, { size: 11, w: 700, fill: C.muted, anchor: 'middle' });
  });

  // community strip feeding the RAC
  const commY = 770, commH = 42;
  b += card(L, commY, R - L, commH);
  b += `<rect x="${L}" y="${commY}" width="3" height="${commH}" fill="${C.xrd}"/>`;
  b += t(L + 16, commY + 18, 'COMMUNITY', { size: 11, w: 700, fill: C.xrd, ls: '0.1em' });
  b += t(L + 16, commY + 34, 'XRD holders elect the RAC and vote on proposals – 1 XRD = 1 vote, non-custodial balance snapshot.', { size: 12, w: 400, fill: C.text2 });
  // up-arrow: community elects RAC
  b += line(fc[1], commY, fc[1], flY + flH, C.xrd, { w: 1.4 }) + triUp(fc[1], flY + flH, C.xrd);
  b += t(fc[1] + 10, commY - 6, 'elects', { size: 11, w: 700, fill: C.muted, anchor: 'start' });

  return {
    W, H,
    title: 'Radix Organizational Structure',
    tag: 'ENTITIES',
    note: 'Grounded in radix.wiki – Radix Foundation & RAC pages · the 2026 Foundation-to-DAO transition.',
    body: b,
  };
}

// ============================ Cerberus cross-shard commit ==================
// Core-Cerberus, section 4 of arXiv 2008.04450 (Hellings, Hughes, Primero, Sadoghi; JSys 2023),
// as set out on contents/tech/core-protocols/cerberus-consensus-protocol#cross-shard-commit.
function cerberusCommit() {
  const W = 760, H = 650, L = 48, R = W - L, w = R - L;
  let b = paras(L, 150, 'In the Cerberus paper, every shard a transaction touches runs the same four steps on its own consensus. The shards never vote together.', 93, { size: 14, lh: 21, fill: C.text2 });
  b += sectionLabel(L, 210, 'ONE TRANSACTION, EVERY SHARD IT TOUCHES');
  const steps = [
    { n: 1, name: 'Local inputs', tag: 'CONSENSUS', desc: 'Agree which of its inputs the shard holds and which are still available.' },
    { n: 2, name: 'Cross-shard exchange', tag: 'CLUSTER-SENDING', desc: 'Send that finding to every other shard involved, and wait for theirs.' },
    { n: 3, name: 'Decide outcome', tag: 'SAME RULE', desc: 'Commit if every shard had all its inputs; abort if any shard lacked one.' },
    { n: 4, name: 'Inform', tag: 'CLIENT', desc: 'Each validator reports; the client needs matching reports from every shard.' },
  ];
  const y0 = 228, h = 62, gap = 10;
  steps.forEach((st, i) => {
    const y = y0 + i * (h + gap);
    b += card(L, y, w, h, i === 2);
    b += `<rect x="${L}" y="${y}" width="3" height="${h}" fill="${i === 2 ? C.getaway : C.jupiter}"/>`;
    b += numChip(L + 34, y + h / 2, st.n, i === 2 ? C.getaway : C.jupiter);
    b += t(L + 62, y + 27, st.name, { size: 16, w: 700, fill: C.text });
    b += t(L + 62, y + 47, st.desc, { size: 13, w: 400, fill: C.text2 });
    b += t(R - 16, y + 27, st.tag, { size: 11, w: 700, fill: C.muted, anchor: 'end', ls: '0.08em', font: MONO });
  });
  const oy = y0 + steps.length * (h + gap) + 14, ow = (w - 14) / 2, oh = 68;
  b += card(L, oy, ow, oh);
  b += t(L + 18, oy + 27, 'Two transactions, one input', { size: 14, w: 700, fill: C.jupiter });
  b += paras(L + 18, oy + 47, 'Each shard pledges its input to the one it saw first, so both abort.', 44, { size: 12, lh: 15, fill: C.text2 });
  b += card(L + ow + 14, oy, ow, oh);
  b += t(L + ow + 32, oy + 27, 'An honest client', { size: 14, w: 700, fill: C.xrd });
  b += paras(L + ow + 32, oy + 47, 'Never signs a competing transaction, so it never sees an abort.', 44, { size: 12, lh: 15, fill: C.text2 });
  return { W, H, title: 'Cerberus Cross-Shard Commit', tag: 'CORE-CERBERUS', note: 'Hellings, Hughes, Primero, Sadoghi · arXiv 2008.04450 · JSys 2023', body: b };
}

// ============================ hyperscale-rs ================================
// Four figures for contents/tech/research/hyperscale-rs, every label taken from the
// page's own sections (Architecture, Dynamic Topology, Contention), which cite the
// project's docs/ and its Telegram channel.

// A numbered card per step, the cerberusCommit layout; `hero` marks the step the figure turns on.
function stepCards(steps, y0, { h = 62, gap = 10, hero = -1, maxChars = 84 } = {}) {
  const L = 48, w = 664;
  let b = '';
  steps.forEach((st, i) => {
    const y = y0 + i * (h + gap), col = i === hero ? C.getaway : C.jupiter;
    b += card(L, y, w, h, i === hero);
    b += `<rect x="${L}" y="${y}" width="3" height="${h}" fill="${col}"/>`;
    b += numChip(L + 34, y + h / 2, i + 1, col);
    b += t(L + 62, y + 27, st.name, { size: 16, w: 700, fill: C.text });
    b += paras(L + 62, y + 47, st.desc, maxChars, { size: 13, lh: 17, fill: C.text2 });
    if (st.tag) b += t(L + w - 16, y + 27, st.tag, { size: 11, w: 700, fill: C.muted, anchor: 'end', ls: '0.08em', font: MONO });
  });
  return b;
}
const down = (cx, y1, y2, col = C.muted) =>
  `<line x1="${cx}" y1="${y1}" x2="${cx}" y2="${y2 - 2}" stroke="${col}" stroke-width="1.5"/>`
  + `<path d="M${cx - 6},${y2 - 9} L${cx},${y2} L${cx + 6},${y2 - 9}" fill="none" stroke="${col}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;
const up = (cx, y1, y2, col = C.muted) =>
  `<line x1="${cx}" y1="${y1}" x2="${cx}" y2="${y2 + 2}" stroke="${col}" stroke-width="1.5"/>`
  + `<path d="M${cx - 6},${y2 + 9} L${cx},${y2} L${cx + 6},${y2 + 9}" fill="none" stroke="${col}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;

function hyperscaleLayers() {
  const W = 760, L = 48, R = W - L, w = R - L;
  let b = paras(L, 150, 'What is loosely called the consensus is three mechanisms. Shards order transactions side by side, execution is voted on separately, and the beacon chain assigns committees on a clock every quorum certificate carries.', 93, { size: 14, lh: 21, fill: C.text2 });
  // Beacon
  const by = 210, bh = 70;
  b += card(L, by, w, bh, true);
  b += t(L + 20, by + 28, 'Beacon consensus', { size: 16, w: 700, fill: C.getaway });
  b += t(R - 16, by + 28, 'CONTROL PLANE', { size: 11, w: 700, fill: C.muted, anchor: 'end', ls: '0.08em', font: MONO });
  b += t(L + 20, by + 50, 'Decides which validators govern which shard, and when. Never sees a transaction.', { size: 13, fill: C.text2 });
  // Lift and lower
  const ay1 = by + bh + 6, ay2 = ay1 + 62;
  b += up(L + 40, ay2, ay1, C.jupiter);
  b += t(L + 56, ay1 + 18, 'lift', { size: 12, w: 700, fill: C.jupiter });
  b += t(L + 56, ay1 + 35, 'staking, registration, jailing', { size: 12, fill: C.text2 });
  b += t(L + 56, ay1 + 51, 'and missed proposals', { size: 12, fill: C.text2 });
  b += down(R - 40, ay1, ay2, C.xrd);
  b += t(R - 56, ay1 + 18, 'lower', { size: 12, w: 700, fill: C.xrd, anchor: 'end' });
  b += t(R - 56, ay1 + 35, 'committee assignments,', { size: 12, fill: C.text2, anchor: 'end' });
  b += t(R - 56, ay1 + 51, 'frozen one epoch ahead', { size: 12, fill: C.text2, anchor: 'end' });
  // Shards
  const sy = ay2 + 6, sh = 84, sg = 14, sw = (w - 2 * sg) / 3;
  ['Shard 1', 'Shard 2', 'Shard N'].forEach((name, i) => {
    const x = L + i * (sw + sg);
    b += card(x, sy, sw, sh);
    b += `<rect x="${x}" y="${sy}" width="3" height="${sh}" fill="${C.jupiter}"/>`;
    b += t(x + 16, sy + 27, name, { size: 15, w: 700, fill: C.text });
    b += paras(x + 16, sy + 48, 'Orders its own transactions with a two-chain commit', 30, { size: 12, lh: 16, fill: C.text2 });
  });
  b += t(L, sy + sh + 20, 'SHARD CONSENSUS, ONE CHAIN PER SHARD, RUNNING CONCURRENTLY', { size: 11, w: 700, fill: C.muted, ls: '0.08em' });
  // Execution
  const ey = sy + sh + 52;
  b += down(W / 2, sy + sh + 28, ey, C.muted);
  b += t(W / 2 + 12, sy + sh + 44, 'committed blocks', { size: 12, fill: C.muted });
  const eh = 62;
  b += card(L, ey, w, eh);
  b += `<rect x="${L}" y="${ey}" width="3" height="${eh}" fill="${C.jupiter}"/>`;
  b += t(L + 20, ey + 27, 'Execution consensus', { size: 16, w: 700, fill: C.text });
  b += t(L + 20, ey + 47, 'Runs each committed block\'s transactions; the shard\'s committee votes on the outcome.', { size: 13, fill: C.text2 });
  // Clock
  const cy = ey + eh + 14, ch = 50;
  b += `<rect x="${L}" y="${cy}" width="${w}" height="${ch}" rx="${BRAND.radius}" fill="none" stroke="${C.xrd}" stroke-width="1" stroke-dasharray="4 4"/>`;
  b += t(L + 20, cy + 21, 'One clock', { size: 13, w: 700, fill: C.xrd });
  b += t(L + 20, cy + 39, 'Every QC carries a weighted timestamp; every committee lookup is schedule.at(weighted_timestamp).', { size: 12, fill: C.text2 });
  const H = cy + ch + 72;
  return { W, H, title: 'Three Layers, One Clock', tag: 'HYPERSCALE-RS', note: 'hyperscale-rs docs/01-consensus-layers.md · docs/00-overview.md', body: b };
}

function hyperscaleCommit() {
  const W = 760, L = 48, R = W - L, w = R - L;
  let b = paras(L, 150, 'A transaction that touches several shards commits on all of them or aborts on all of them. No coordinator collects votes, and the shards never vote with each other.', 93, { size: 14, lh: 21, fill: C.text2 });
  b += sectionLabel(L, 210, 'ONE TRANSACTION, EVERY SHARD IT TOUCHES');
  const steps = [
    { name: 'Declare', tag: 'ROUTING', desc: 'The transaction names every object it reads and writes, which fixes the shards involved.' },
    { name: 'Provision', tag: 'PROVISIONS', desc: 'Each source shard commits it and sends the state others need, proven against its QC-attested root.' },
    { name: 'Execute and certify', tag: 'TICK', desc: 'Each shard runs it once over its own and provisioned state; 2f+1 matching votes form a certificate.' },
  ];
  b += stepCards(steps, 228, { h: 76, hero: 2, maxChars: 76 });
  const oy = 228 + 3 * 86 + 14, ow = (w - 14) / 2, oh = 76;
  b += card(L, oy, ow, oh);
  b += t(L + 18, oy + 27, 'Commit', { size: 14, w: 700, fill: C.xrd });
  b += paras(L + 18, oy + 47, 'Every participating shard\'s certificate records success.', 44, { size: 12, lh: 15, fill: C.text2 });
  b += card(L + ow + 14, oy, ow, oh);
  b += t(L + ow + 32, oy + 27, 'Abort everywhere', { size: 14, w: 700, fill: C.jupiter });
  b += paras(L + ow + 32, oy + 47, 'One shard aborts, or the batch times out before its provisions arrive.', 44, { size: 12, lh: 15, fill: C.text2 });
  const H = oy + oh + 72;
  return { W, H, title: 'Cross-Shard Commitment', tag: 'HYPERSCALE-RS', note: 'hyperscale-rs docs/04-atomic-commitment.md', body: b };
}

function hyperscaleSplit() {
  const W = 760, L = 48, R = W - L, w = R - L;
  let b = paras(L, 150, 'A shard splits without halting: the parent keeps producing blocks until its children can each seat a full committee.', 93, { size: 14, lh: 21, fill: C.text2 });
  b += sectionLabel(L, 210, 'LIVE RESHARDING');
  const steps = [
    { name: 'Threshold', tag: 'PROPOSER', desc: 'Committed state passes the split threshold; the proposer asserts a split and every replica checks it.' },
    { name: 'Observers', tag: 'BEACON', desc: 'The beacon assigns observers to each child, which snap-sync its subtree and follow the parent.' },
    { name: 'Seating', tag: '2F+1 READY', desc: 'Once both children can seat 2f+1 ready members, the beacon schedules the cut.' },
    { name: 'Cut', tag: 'TERMINAL BLOCK', desc: 'The parent\'s last block carries both child roots and fixes the cross-shard work it settled.' },
  ];
  b += stepCards(steps, 228, { h: 76, hero: 3, maxChars: 76 });
  // The trie: one parent root, two child subtrees.
  const ty = 228 + 4 * 86 + 6, th = 128;
  b += card(L, ty, w, th);
  const px = L + 150, py = ty + 26, c1 = L + 80, c2 = L + 220, cy2 = ty + 82;
  b += `<line x1="${px}" y1="${py}" x2="${c1}" y2="${cy2 - 10}" stroke="${C.getaway}" stroke-width="1.5"/><line x1="${px}" y1="${py}" x2="${c2}" y2="${cy2 - 10}" stroke="${C.getaway}" stroke-width="1.5"/>`;
  b += `<circle cx="${px}" cy="${py}" r="9" fill="${C.surf2}" stroke="${C.text2}" stroke-width="1.2"/>`;
  [c1, c2].forEach((cx) => { b += `<path d="M${cx},${cy2 - 10} L${cx - 22},${cy2 + 14} L${cx + 22},${cy2 + 14} Z" fill="${C.gTint}" stroke="${C.getaway}" stroke-width="1.2"/>`; });
  b += t(px + 16, py + 4, 'parent root', { size: 11, w: 700, fill: C.muted, ls: '0.06em' });
  [c1, c2].forEach((cx) => { b += t(cx, cy2 + 30, 'child shard', { size: 11, w: 700, fill: C.muted, anchor: 'middle', ls: '0.06em' }); });
  b += t(L + 320, ty + 40, 'State is one global merkle trie.', { size: 13, w: 700, fill: C.text });
  b += paras(L + 320, ty + 60, 'A split hands each child one of the parent root\'s two children; a merge joins them under one hash. Nothing is re-keyed.', 46, { size: 12, lh: 16, fill: C.text2 });
  const H = ty + th + 72;
  return { W, H, title: 'Splitting a Shard', tag: 'HYPERSCALE-RS', note: 'hyperscale-rs docs/02-dynamic-sharding.md', body: b };
}

function hyperscaleLegLocal() {
  const W = 760, L = 48, R = W - L;
  let b = paras(L, 150, 'Twelve users on twelve shards swap against one XYZ/USDC pool. Leg local execution keeps the part that must succeed or fail together on the pool\'s shard alone.', 93, { size: 14, lh: 21, fill: C.text2 });
  const cw = 196, gx = (R - L - 3 * cw) / 2, xs = [L, L + cw + gx, L + 2 * (cw + gx)];
  const top = 222;
  b += t(xs[0], top, 'INBOUND LEGS', { size: 11, w: 700, fill: C.jupiter, ls: '0.1em' });
  b += t(xs[1], top, 'ATOMIC CORE', { size: 11, w: 700, fill: C.getaway, ls: '0.1em' });
  b += t(xs[2], top, 'OUTBOUND LEGS', { size: 11, w: 700, fill: C.xrd, ls: '0.1em' });
  const rows = ['Taker shard 1', 'Taker shard 2', 'Taker shard 12'], rh = 44, rg = 14, ry0 = top + 16;
  rows.forEach((name, i) => {
    const y = ry0 + i * (rh + rg) + (i === 2 ? 22 : 0);
    b += card(xs[0], y, cw, rh); b += t(xs[0] + 14, y + 27, name, { size: 13, w: 700, fill: C.text });
    b += card(xs[2], y, cw, rh); b += t(xs[2] + 14, y + 27, name, { size: 13, w: 700, fill: C.text });
  });
  b += t(xs[0] + cw / 2, ry0 + 2 * (rh + rg) + 12, '…', { size: 16, w: 700, fill: C.muted, anchor: 'middle' });
  b += t(xs[2] + cw / 2, ry0 + 2 * (rh + rg) + 12, '…', { size: 16, w: 700, fill: C.muted, anchor: 'middle' });
  const colH = 3 * rh + 2 * rg + 22, coreY = ry0, coreH = colH;
  b += card(xs[1], coreY, cw, coreH, true);
  b += t(xs[1] + 14, coreY + 28, 'Pool shard', { size: 15, w: 700, fill: C.getaway });
  b += paras(xs[1] + 14, coreY + 52, 'Runs the swap logic and processes every swap in one tick. Succeeds or fails as a unit.', 26, { size: 12, lh: 16, fill: C.text2 });
  b += arrowR(xs[1] - gx / 2, coreY + coreH / 2, C.jupiter);
  b += arrowR(xs[2] - gx / 2, coreY + coreH / 2, C.xrd);
  const ky = ry0 + colH + 30;
  b += paras(xs[0], ky, 'Value reserved and held in escrow.', 30, { size: 12, lh: 16, fill: C.text2 });
  b += paras(xs[1], ky, 'The only part committed atomically.', 30, { size: 12, lh: 16, fill: C.text2 });
  b += paras(xs[2], ky, 'Deliveries that cannot fail, applied if the core succeeds.', 30, { size: 12, lh: 16, fill: C.text2 });
  const ny = ky + 50;
  b += `<line x1="${L}" y1="${ny}" x2="${R}" y2="${ny}" stroke="${C.hair}" stroke-width="0.75" stroke-dasharray="4 4"/>`;
  b += paras(L, ny + 24, 'Certificates still reach the other eleven shards, off the critical path. A core that spans shards runs full atomic commitment.', 100, { size: 12, lh: 16, fill: C.muted });
  const H = ny + 40 + 72;
  return { W, H, title: 'Leg Local Execution', tag: 'HYPERSCALE-RS', note: 'hyperscale-rs PR #156 · project channel, 4 September 2026', body: b };
}

// ============================ Manifest and auth =============================
// Two figures for developers/transactions/01-manifest-language and
// contents/tech/core-concepts/access-rules-and-auth-zones. The transfer is that page's
// Simple Token Transfer; the worktop, fee and proof rules are docs.radixdlt.com's
// (learning-to-create-and-use-transaction-manifests, transactions, using-proofs).

// Four places in a row, a numbered arrow between each pair: where the thing is at each step.
function flowStrip(boxes, y, { h = 80, gap = 40, chips = [] } = {}) {
  const L = 48, w = 664, bw = (w - (boxes.length - 1) * gap) / boxes.length;
  let b = '';
  boxes.forEach((bx, i) => {
    const x = L + i * (bw + gap);
    b += card(x, y, bw, h, bx.hero);
    b += `<rect x="${x}" y="${y}" width="3" height="${h}" fill="${bx.col}"/>`;
    b += t(x + 16, y + 28, bx.name, { size: 15, w: 700, fill: bx.col });
    b += paras(x + 16, y + 48, bx.sub, 20, { size: 11.5, lh: 15, fill: C.text2 });
    if (i < boxes.length - 1) {
      const cx = x + bw + gap / 2;
      if (chips[i] != null) b += numChip(cx, y + 26, chips[i], C.jupiter);
      b += arrowR(cx + 1, y + 56, C.neut);
    }
  });
  return b;
}

// Numbered cards carrying a line of manifest code between the name and the description.
function codeSteps(steps, y0, { h = 80, gap = 10 } = {}) {
  const L = 48, w = 664;
  let b = '';
  steps.forEach((st, i) => {
    const y = y0 + i * (h + gap), col = st.hero ? C.getaway : C.jupiter;
    b += card(L, y, w, h, st.hero);
    b += `<rect x="${L}" y="${y}" width="3" height="${h}" fill="${col}"/>`;
    b += numChip(L + 34, y + h / 2, i + 1, col);
    b += t(L + 62, y + 25, st.name, { size: 16, w: 700, fill: C.text });
    b += t(L + w - 16, y + 25, st.tag, { size: 11, w: 700, fill: C.muted, anchor: 'end', ls: '0.08em', font: MONO });
    const descY = st.code ? y + 63 : y + 47;
    if (st.code) b += t(L + 62, y + 44, st.code, { size: 11.5, w: 500, fill: C.xrd, font: MONO });
    b += paras(L + 62, descY, st.desc, 84, { size: 13, lh: 17, fill: C.text2 });
  });
  return b;
}

// Two cards side by side: the outcomes a figure ends on.
function outcomes(y, pair, h = 68) {
  const L = 48, ow = (664 - 14) / 2;
  return pair.map((o, i) => {
    const x = L + i * (ow + 14);
    return card(x, y, ow, h)
      + t(x + 18, y + 27, o.name, { size: 14, w: 700, fill: o.col })
      + paras(x + 18, y + 47, o.desc, 46, { size: 12, lh: 15, fill: C.text2 });
  }).join('');
}

function manifestAnatomy() {
  const W = 760, L = 48;
  let b = paras(L, 150, 'A transaction manifest is the list of instructions a Radix transaction carries, run in order. In a transfer the tokens pass through two holding places the transaction creates and clears: the worktop and a named bucket.', 93, { size: 14, lh: 21, fill: C.text2 });
  b += sectionLabel(L, 225, 'WHERE THE TOKENS ARE');
  b += flowStrip([
    { name: 'Vault', sub: "in the sender's account", col: C.xrd },
    { name: 'Worktop', sub: 'held by the transaction', col: C.jupiter },
    { name: 'Bucket', sub: 'named "tokens" by the manifest', col: C.jupiter },
    { name: 'Vault', sub: "in the recipient's account", col: C.xrd },
  ], 243, { chips: [2, 3, 4] });
  const steps = [
    { name: 'Lock the fee', tag: 'FEE', code: 'CALL_METHOD sender "lock_fee" Decimal("5")',
      desc: "Reserves up to 5 $XRD in the sender's vault for the fee; the unspent part stays." },
    { name: 'Withdraw', tag: 'VAULT → WORKTOP', code: 'CALL_METHOD sender "withdraw" XRD Decimal("100")',
      desc: "Takes 100 $XRD out of the sender's vault, and they land on the worktop." },
    { name: 'Take into a bucket', tag: 'WORKTOP → BUCKET', code: 'TAKE_ALL_FROM_WORKTOP XRD Bucket("tokens")',
      desc: 'Moves them off the worktop into a bucket the next instruction can pass.' },
    { name: 'Deposit', tag: 'BUCKET → VAULT', hero: true, code: 'CALL_METHOD recipient "try_deposit_or_abort" Bucket("tokens")',
      desc: "Hands the bucket to the recipient's account, which deposits it or aborts." },
  ];
  b += codeSteps(steps, 345);
  const oy = 345 + 4 * 90 + 4;
  b += outcomes(oy, [
    { name: 'The worktop ends empty', col: C.jupiter, desc: 'A resource still on it when the manifest ends fails the transaction.' },
    { name: 'All or nothing', col: C.xrd, desc: 'If any instruction fails, nothing moves, and the fee spent up to that point is paid.' },
  ]);
  const H = oy + 68 + 72;
  return { W, H, title: 'Anatomy of a Manifest', tag: 'TRANSACTIONS', note: 'docs.radixdlt.com · transaction manifests, transactions · Babylon', body: b };
}

function badgeProofAuth() {
  const W = 760, L = 48;
  let b = paras(L, 150, 'A badge is an ordinary resource used as a credential, and it never leaves its vault. The holder shows a proof of it, and the Radix Engine checks the method\'s access rule against the proofs in the caller\'s auth zone before the method runs.', 93, { size: 14, lh: 21, fill: C.text2 });
  b += sectionLabel(L, 225, 'FROM BADGE TO CHECK');
  b += flowStrip([
    { name: 'Vault', sub: 'holds the badge, which stays here', col: C.xrd },
    { name: 'Proof', sub: 'shows the badge exists and locks it', col: C.jupiter },
    { name: 'Auth zone', sub: 'the proofs of one call frame', col: C.jupiter },
    { name: 'Access rule', sub: 'require(badge)', col: C.getaway, hero: true },
  ], 243, { chips: [2, 3, 4] });
  const steps = [
    { name: 'Hold a badge', tag: 'VAULT',
      desc: "The badge is a resource like any token, held in a vault inside the account." },
    { name: 'Create a proof', tag: 'PROOF', code: 'CALL_METHOD account "create_proof_of_amount" badge Decimal("1")',
      desc: 'The badge stays in its vault, locked there while the proof exists.' },
    { name: 'Fill the auth zone', tag: 'AUTH ZONE',
      desc: 'A proof a method returns to the manifest goes straight onto the auth zone. Each signature on the transaction adds a virtual badge.' },
    { name: 'Check the rule', tag: 'BEFORE THE BODY', hero: true,
      desc: "The engine resolves the called method's role to its access rule and tests the rule against the auth zone." },
  ];
  b += codeSteps(steps, 345, { h: 80 });
  const oy = 345 + 4 * 90 + 4;
  b += outcomes(oy, [
    { name: 'Rule met', col: C.xrd, desc: 'The method body runs.' },
    { name: 'Rule not met', col: C.jupiter, desc: 'The call fails before the body runs, and the transaction fails with it.' },
  ]);
  const ny = oy + 68 + 30;
  b += paras(L, ny, 'The zone belongs to one call frame. A call into another component starts a fresh zone, so calling a component does not hand it your proofs.', 100, { size: 12, lh: 16, fill: C.muted });
  const H = ny + 16 + 72;
  return { W, H, title: 'Badge, Proof, Auth Zone', tag: 'AUTHORIZATION', note: 'docs.radixdlt.com · auth, using proofs · radixdlt-scrypto auth_module.rs', body: b };
}

// ======================= Where the Token Company's Money Went ================
// Totals from the audited accounts of Radix Tokens (Jersey) Limited (JFSC 132555)
// for 2021 (from 16 October 2020), 2022 and 2023, in US dollars: related-party
// notes (RDX Works, Metaverse (Radix), Cavendish Fiduciary), note 4 of 2023
// (market-maker loans, connected-party loans) and the 2023 statement of financial
// position. Sums: RDX Works services 2,622,439 + 11,012,265 + 11,617,347; code
// and trademarks 14,868,284 (2021); market-maker impairment 7,924,458 at end 2023;
// connected-party loans 1,463,181 at end 2023; Metaverse services 700,834 + 700,384;
// Cavendish 538,236 + 325,589 + 293,757; realised crypto gains 23,054,859 +
// 4,417,737 + 37,428,595; staking 4,019,900 + 2,962,712 + 660,391.
function tokenCompanyFlows() {
  const W = 760, L = 48, R = W - L, w = R - L;
  let b = paras(L, 150, 'Radix Tokens (Jersey) issued $XRD and sold it to pay for the network. Its audited accounts for 2021 to 2023 show where the money went.', 93, { size: 14, lh: 21, fill: C.text2 });

  b += sectionLabel(L, 222, 'CAME IN, 2021 TO 2023');
  const half = (w - 12) / 2;
  b += statMini(L, 236, half, 'GAINS ON SELLING CRYPTOCURRENCY', '$64.9m', C.xrd);
  b += statMini(L + half + 12, 236, half, 'STAKING INCOME', '$7.6m', C.xrd);

  b += sectionLabel(L, 330, 'WENT OUT, 2021 TO 2023');
  const x0 = 360, maxW = 270, scale = maxW / 40.1, rowH = 56, y0 = 346;
  const rows = [
    { name: 'RDX Works', desc: 'Directors: Hughes and Ridyard', segs: [
      { v: 14.9, label: 'CODE 14.9', col: C.getaway }, { v: 25.3, label: 'SERVICES 25.3', col: C.getaway, dim: true }], total: '$40.1m' },
    { name: 'Market makers', desc: '$XRD loans written down', segs: [{ v: 7.9, col: C.jupiter }], total: '$7.9m' },
    { name: 'Group companies', desc: 'Lent, still owed at end of 2023', segs: [{ v: 1.5, col: C.xrd }], total: '$1.5m' },
    { name: 'Metaverse (Radix) Ltd', desc: 'Services, 2022 and 2023', segs: [{ v: 1.4, col: C.xrd }], total: '$1.4m' },
    { name: 'Cavendish Fiduciary', desc: 'Corporate and professional services', segs: [{ v: 1.2, col: C.xrd }], total: '$1.2m' },
  ];
  rows.forEach((r, i) => {
    const y = y0 + i * rowH;
    b += t(L, y + 22, r.name, { size: 15, w: 700, fill: C.text });
    b += t(L, y + 42, r.desc, { size: 14, w: 400, fill: C.muted });
    let x = x0;
    for (const s of r.segs) {
      const bw = s.v * scale;
      b += `<rect x="${x}" y="${y + 14}" width="${bw}" height="24" rx="3" fill="${s.col}"${s.dim ? ' fill-opacity="0.62"' : ''}/>`;
      if (s.label) b += t(x + 8, y + 30, s.label, { size: 11, w: 700, fill: C.bg, font: MONO, ls: '0.04em' });
      x += bw + 2;
    }
    b += t(x + 8, y + 31, r.total, { size: 15, w: 700, fill: C.text, font: MONO });
  });

  const ly = y0 + rows.length * rowH + 30;
  b += sectionLabel(L, ly, 'LEFT AT 31 DECEMBER 2023');
  const third = (w - 24) / 3;
  b += statMini(L, ly + 14, third, 'CASH', '$4.1m');
  b += statMini(L + third + 12, ly + 14, third, 'OTHER CRYPTOCURRENCY', '$6.6m');
  b += statMini(L + 2 * (third + 12), ly + 14, third, 'OWED TO CREDITORS', '$6.5m', C.jupiter);

  const ny = ly + 14 + 54 + 32;
  b += paras(L, ny, 'Only named payees are shown, not staff and other running costs. The accounts carry $XRD from the original token issue at no cost, so the unsold treasury $XRD does not appear in these totals.', 100, { size: 12, lh: 16, fill: C.muted });
  const H = ny + 16 + 72;
  return { W, H, title: 'Where the Money Went', tag: 'RADIX TOKENS (JERSEY)', note: 'Audited accounts of Radix Tokens (Jersey) Ltd, 2021 to 2023 · JFSC registry', body: b };
}

// Post-quantum quorum certificates, for the hyperscale-rs page's "What happens next?" section.
// Sizes from the lead developer in t.me/hyperscale_rs (14217, 14239, 24–25 Nov 2026): a BLS
// signature is 96 bytes and 86 of them aggregate into one; a Falcon signature is 666 bytes and
// does not aggregate. 86 × 666 = 57,276 bytes. The BLS square and the Falcon blocks share a scale.
function pqQuorum() {
  const W = 760, L = 48, R = W - L, w = R - L;
  let b = paras(L, 150, 'A shard header needs the votes of 86 of its committee\'s 128 seats. BLS signatures merge into one and post-quantum signatures don\'t, so hyperscale-rs is redesigning its consensus to send shard headers to one beacon committee.', 93, { size: 14, lh: 21, fill: C.text2 });
  const top = 210, ch = 196, cw = (w - 14) / 2, unit = 9, step = unit + 3;
  // BLS today.
  b += card(L, top, cw, ch);
  b += t(L + 18, top + 30, 'BLS, today', { size: 16, w: 700, fill: C.xrd });
  b += t(L + 18, top + 52, '86 votes merge into one signature', { size: 14, fill: C.text2 });
  const side = Math.sqrt(96 / 666) * unit;
  b += `<rect x="${L + 18}" y="${top + 84}" width="${side.toFixed(2)}" height="${side.toFixed(2)}" fill="${C.xrd}"/>`;
  b += t(L + 30, top + 88, 'to the same scale as the Falcon blocks', { size: 11, fill: C.muted });
  b += t(L + 18, top + 156, '96 bytes', { size: 26, w: 700, fill: C.text, font: MONO });
  b += t(L + 18, top + 178, 'one quorum certificate', { size: 14, fill: C.muted });
  // Falcon.
  const fx = L + cw + 14;
  b += card(fx, top, cw, ch, true);
  b += t(fx + 18, top + 30, 'Falcon, post-quantum', { size: 16, w: 700, fill: C.getaway });
  b += t(fx + 18, top + 52, '86 signatures of 666 bytes each', { size: 14, fill: C.text2 });
  for (let i = 0; i < 86; i++) {
    b += `<rect x="${fx + 18 + (i % 21) * step}" y="${top + 68 + Math.floor(i / 21) * step}" width="${unit}" height="${unit}" rx="1.5" fill="${C.getaway}"/>`;
  }
  b += t(fx + 18, top + 156, 'about 57 KB', { size: 26, w: 700, fill: C.text, font: MONO });
  b += t(fx + 18, top + 178, 'the same certificate, about 600 times larger', { size: 14, fill: C.muted });
  // The new topology.
  const ty = top + ch + 14, th = 176;
  b += card(L, ty, w, th);
  b += `<rect x="${L}" y="${ty}" width="3" height="${th}" fill="${C.jupiter}"/>`;
  b += t(L + 20, ty + 30, 'The new design', { size: 16, w: 700, fill: C.jupiter });
  b += t(L + 20, ty + 52, 'Shards send their headers to one committee, not to every node.', { size: 14, fill: C.text2 });
  const sw = 90, sh = 28, sy = ty + 68, bx = L + 20, bw = w - 40, by = ty + 124, sg = (bw - 4 * sw) / 3;
  ['Shard 1', 'Shard 2', 'Shard 3', 'Shard N'].forEach((s, i) => {
    const sx = bx + i * (sw + sg), cx = sx + sw / 2;
    b += `<rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="5" fill="${C.surf2}" stroke="${C.hair}" stroke-width="0.75"/>`;
    b += t(cx, sy + 19, s, { size: 13, w: 700, fill: C.text2, anchor: 'middle' });
    b += down(cx, sy + sh + 2, by - 2, C.jupiter);
  });
  b += `<rect x="${bx}" y="${by}" width="${bw}" height="36" rx="6" fill="${C.oTint}" stroke="${C.jupiter}" stroke-width="1"/>`;
  b += t(W / 2, by + 23, 'Beacon committee of 100 nodes, each taking about 50 KB more per shard per height', { size: 14, w: 700, fill: C.text, anchor: 'middle' });
  const H = ty + th + 72;
  return { W, H, title: 'Post-Quantum Quorums', tag: 'HYPERSCALE-RS', note: 'Lead developer of hyperscale-rs, t.me/hyperscale_rs, 24–25 Nov 2026', body: b };
}

// What publishing a package writes to the ledger, for the Blueprints & Packages page. Read from
// radixdlt-scrypto: the partitions in blueprints/package/substates.rs; both copies of the code
// written in blueprints/package/package.rs; metering injected in vm/wasm/prepare.rs.
function packageCode() {
  const W = 760, L = 48, R = W - L, w = R - L;
  let b = paras(L, 150, 'Publishing a Scrypto package writes its code to the ledger twice: the file the developer sent, and the same file with metering calls added, which is the one the Radix Engine runs.', 93, { size: 14, lh: 21, fill: C.text2 });
  const top = 212, cw = (w - 14) / 2, ch = 132, fx = L + cw + 14;
  b += card(L, top, w, 62);
  b += t(L + 20, top + 27, 'The developer publishes a package', { size: 16, w: 700, fill: C.text });
  b += t(L + 20, top + 47, 'Compiled WebAssembly, with a definition of each blueprint in it.', { size: 14, fill: C.text2 });
  const y = top + 62 + 34;
  b += down(L + cw / 2, top + 64, y - 3);
  b += down(fx + cw / 2, top + 64, y - 3, C.getaway);
  b += card(L, y, cw, ch);
  b += t(L + 18, y + 30, 'Original code', { size: 16, w: 700, fill: C.xrd });
  b += paras(L + 18, y + 56, 'The file exactly as it was uploaded, so anyone can read what was published.', 40, { size: 14, lh: 20, fill: C.text2 });
  b += card(fx, y, cw, ch, true);
  b += t(fx + 18, y + 30, 'Metered code', { size: 16, w: 700, fill: C.getaway });
  b += paras(fx + 18, y + 56, 'The copy the engine runs. The added calls measure its work as it executes, and the execution fee follows from that.', 40, { size: 14, lh: 20, fill: C.text2 });
  const ly = y + ch + 34;
  b += sectionLabel(L, ly, 'STORED WITH THE CODE');
  const items = [
    ['Blueprint definitions', 'functions, events and rules'], ['Type schemas', 'so a wallet can read its data'],
    ['Royalties', 'the settings and what they earned'], ['Dependencies', 'addresses the code relies on'],
  ];
  const ih = 60;
  items.forEach(([name, desc], i) => {
    const x = i % 2 ? fx : L, iy = ly + 16 + Math.floor(i / 2) * (ih + 10);
    b += card(x, iy, cw, ih);
    b += t(x + 18, iy + 26, name, { size: 15, w: 700, fill: C.text });
    b += t(x + 18, iy + 46, desc, { size: 14, fill: C.muted });
  });
  const ny = ly + 16 + 2 * ih + 10 + 28;
  b += paras(L, ny, 'No function replaces the code of a published package. A new version is a new package at a new address.', 90, { size: 14, lh: 19, fill: C.muted });
  const H = ny + 19 + 72;
  return { W, H, title: 'What a Package Stores', tag: 'SCRYPTO PACKAGES', note: 'radixdlt-scrypto · package/substates.rs, package.rs, wasm/prepare.rs', body: b };
}

// How Gateway v2 stores the ledger, for its ecosystem page. From Temperature Check 8
// (consultation.mountain-top.live/tc/8) and the page's own account of it.
function gatewayV2() {
  const W = 760, L = 48, R = W - L, w = R - L;
  let b = paras(L, 150, 'The Gateway is the API that wallets, dApps and explorers read the Radix ledger through. Gateway v2, written in Rust, moves the ledger\'s older history into public archives.', 93, { size: 14, lh: 21, fill: C.text2 });
  const top = 212, cw = (w - 14) / 2, ch = 108, fx = L + cw + 14;
  b += card(L, top, w, 62);
  b += t(L + 20, top + 27, 'Wallets, dApps and explorers', { size: 16, w: 700, fill: C.text });
  b += t(L + 20, top + 47, 'They keep the Gateway API they use now, v1.10.7.', { size: 14, fill: C.text2 });
  const gy = top + 62 + 34;
  b += down(W / 2, top + 64, gy - 3);
  b += `<rect x="${L}" y="${gy}" width="${w}" height="44" rx="8" fill="${C.oTint}" stroke="${C.jupiter}" stroke-width="1"/>`;
  b += t(W / 2, gy + 28, 'Gateway v2', { size: 16, w: 700, fill: C.text, anchor: 'middle' });
  const y = gy + 44 + 34;
  b += down(L + cw / 2, gy + 46, y - 3, C.getaway);
  b += down(fx + cw / 2, gy + 46, y - 3);
  b += card(L, y, cw, ch, true);
  b += t(L + 18, y + 30, 'Recent data', { size: 16, w: 700, fill: C.getaway });
  b += paras(L + 18, y + 56, 'Kept in the Gateway\'s own database.', 40, { size: 14, lh: 20, fill: C.text2 });
  b += card(fx, y, cw, ch);
  b += t(fx + 18, y + 30, 'Older history', { size: 16, w: 700, fill: C.xrd });
  b += paras(fx + 18, y + 56, 'Published as archives on object storage, which anyone can download.', 40, { size: 14, lh: 20, fill: C.text2 });
  const ny = y + ch + 32;
  b += paras(L, ny, 'In the operator\'s test, a full copy of mainnet made a database of about 531 GB. The Radix Foundation\'s request for proposals had put it at about 2.1 TB.', 90, { size: 14, lh: 19, fill: C.muted });
  const H = ny + 19 + 72;
  return { W, H, title: 'How Gateway v2 Stores History', tag: 'RADIX GATEWAY', note: 'Temperature Check 8 · consultation.mountain-top.live/tc/8', body: b };
}

// ============================ render ========================================
// scripts/seed-infographics.mjs embeds these through `svgOf`, so the page carries what this file draws.
export const GRAPHICS = [
  { file: '01-radix-engine', build: radixEngine },
  { file: '02-org-structure', build: radixOrgChart },
  { file: '04-cerberus-commit', build: cerberusCommit },
  { file: '05-hyperscale-layers', build: hyperscaleLayers },
  { file: '06-hyperscale-commit', build: hyperscaleCommit },
  { file: '07-hyperscale-split', build: hyperscaleSplit },
  { file: '08-hyperscale-leg-local', build: hyperscaleLegLocal },
  { file: '09-manifest-anatomy', build: manifestAnatomy },
  { file: '10-badge-proof-auth', build: badgeProofAuth },
  { file: '11-token-company-flows', build: tokenCompanyFlows },
  { file: '12-pq-quorum', build: pqQuorum },
  { file: '13-package-code', build: packageCode },
  { file: '14-gateway-v2', build: gatewayV2 },
];

/** The finished SVG of one graphic, with the dimensions `renderPngs` takes. */
export function svgOf(file) {
  const { W, H, title, tag, note, body } = GRAPHICS.find((g) => g.file === file).build();
  return { file, W, H, svg: frame(W, H, title, tag, note, body) };
}

if (import.meta.main) await renderPngs(GRAPHICS.map((g) => svgOf(g.file)), ASSETS);
