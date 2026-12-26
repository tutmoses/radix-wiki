// src/lib/radix/headline.ts – the /charts numbers in one sentence, for the link preview.
//
// Puts the last day's transactions and the $XRD price on the card, from the same cached reads the page uses.

import { formatDay } from 'wiki-formant/freshness';
import { getLedgerDays } from './activity';
import { getTopTokens } from './tokens';
import { XRD_ADDRESS } from './config';
import { changeOnMean } from './metrics';

const pct = (n: number) => `${n >= 0 ? 'up' : 'down'} ${Math.abs(n).toFixed(1)}%`;

/** A source that did not answer leaves its sentence out, so the card never states a figure nobody read. */
export async function chartsHeadline(): Promise<string | null> {
  const [days, tokens] = await Promise.all([getLedgerDays().catch(() => null), getTopTokens().catch(() => null)]);
  const parts: string[] = [];
  const last = days?.at(-1);
  if (days && last) {
    const change = changeOnMean(days.map(d => d.transactions), 30);
    const day = formatDay(last.time * 1000, { locale: 'en-GB', month: 'long', year: undefined });
    parts.push(`${last.transactions.toLocaleString('en-US')} transactions on ${day}${isFinite(change) ? `, ${pct(change)} on the 30-day average` : ''}.`);
  }
  const xrd = tokens?.find(t => t.address === XRD_ADDRESS);
  if (xrd) parts.push(`$XRD at $${xrd.price.toPrecision(3)}${xrd.change24h !== undefined ? `, ${pct(xrd.change24h)} in 24 hours` : ''}.`);
  return parts.length ? parts.join(' ') : null;
}
