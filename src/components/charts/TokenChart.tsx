// src/components/charts/TokenChart.tsx – a token's USD price from OciSwap, as wiki-formant's TimeChart

'use client';

import { useCallback } from 'react';
import { TimeChart, type ChartMarker, type ChartRange, type ChartResolution } from 'wiki-formant/chart';
import { formatChartPrice } from './format';
import { OCISWAP_API } from '@/lib/radix/config';

/** OciSwap's UDF resolution for each one the chart asks for. */
const UDF_RESOLUTION: Record<ChartResolution, string> = { hour: '60', '4h': '240', day: '1D' };

// The UDF response is columnar – parallel time, open, high, low, close and volume
// arrays, prices and volume as decimal strings – or `no_data` for a span without a
// trade, or an error.
type Column = (string | number)[];
type UdfResponse = { s?: string; t?: number[]; o?: Column; h?: Column; l?: Column; c?: Column; v?: Column };

export function TokenChart({ resourceAddress, defaultTimeframe = '30d', height = 260, markers }: { resourceAddress: string; defaultTimeframe?: ChartRange; height?: number; markers?: ChartMarker[] }) {
  const load = useCallback(async (resolution: ChartResolution, from: number) => {
    const to = Math.floor(Date.now() / 1000);
    const res = await fetch(`${OCISWAP_API}/udf/history?symbol=${resourceAddress}&resolution=${UDF_RESOLUTION[resolution]}&from=${from}&to=${to}&countback=5000&currencyCode=USD`);
    const json: UdfResponse = await res.json();
    if (json.s === 'no_data') return [];
    if (json.s !== 'ok' || !Array.isArray(json.t)) throw new Error('No chart data');
    // A figure that does not parse was never quoted: undefined, not $0, and a bar without a close is left out.
    const at = (column: Column | undefined, i: number) => {
      const n = column ? parseFloat(String(column[i])) : NaN;
      return Number.isFinite(n) ? n : undefined;
    };
    return json.t.flatMap((time, i) => {
      const [value, open, high, low, volume] = [json.c, json.o, json.h, json.l, json.v].map(c => at(c, i));
      if (value === undefined) return [];
      return [{ time, value, ...(open !== undefined && { open }), ...(high !== undefined && { high }), ...(low !== undefined && { low }), ...(volume !== undefined && { volume }) }];
    });
  }, [resourceAddress]);

  return <TimeChart series={load} label="Price in USD" range={defaultTimeframe} format={formatChartPrice} height={height} {...(markers && { markers })} />;
}
