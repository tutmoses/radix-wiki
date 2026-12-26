// src/lib/locked-pages.ts — the pages nobody edits, through the app or by a script.
//
// It imports nothing, so `scripts/wiki-utils.ts` reads the same list: a script
// that writes straight to the database never passes the API's check.

const LOCKED_PAGES = new Set(['ecosystem/radix-namespace', 'ecosystem/xrd-domains']);

export const isLockedPage = (tagPath: string, slug: string): boolean => LOCKED_PAGES.has(`${tagPath}/${slug}`);
