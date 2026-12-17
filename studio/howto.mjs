// ═══════════════════════════════════════════════════════════════════════════
//  RADIX WIKI STUDIO – how-to films
//  The frame every how-to shares: the agenda over the page it opens on, the
//  film's own shots, the closing plate.
// ═══════════════════════════════════════════════════════════════════════════

/** Films `shots(s)` from `path`, signed in as `as` (a cookie from data.mjs) where the film needs an account, closing on `end`. */
export async function howto({ director }, { title, items, path, ready, as, warm = [], end = "More at radix.wiki/about" }, shots) {
  await director.warm([path, ...warm]);
  await director.headless(async (s) => { director.brand.logotype = await s.logotype(); });
  await director.segment("main", async (s) => {
    if (as) await s.signIn(as);
    await s.visit(path, { ready });
    await s.agenda(title, items, { kicker: "How to", hold: 2400 });
    await shots(s);
    await s.outro(end, 2000);
  });
}
