// ═══════════════════════════════════════════════════════════════════════════
//  RADIX WIKI STUDIO – how to undo a change
//  Undo a change, filmed on the staking guide after another
//  editor got a fact wrong: the edit found in its history, opened to see what
//  it did, and the version before it restored.
// ═══════════════════════════════════════════════════════════════════════════
import { howto } from "../howto.mjs";

export const meta = { name: "howto-undo", title: "How to undo a change" };

const PATH = ["contents/resources", "how-to-stake-and-unstake-xrd"];
const PAGE = `/${PATH.join("/")}`;
const RIGHT = "a delay of about 7 days", WRONG = "a delay of about 2 days";

export default async (ctx) => {
  await ctx.data.editAs("Alex", ...PATH, (blocks) => JSON.parse(JSON.stringify(blocks).replace(RIGHT, WRONG)), "Unstaking delay");
  return howto(ctx, {
    title: "Undo a change", path: PAGE, as: await ctx.data.account("Sam"), warm: [`${PAGE}/history`],
    items: ["Open an article's history", "See what an edit changed", "Restore the version before it"],
  }, async (s) => {
    // ① History
    await s.caption("① History", "Say an edit gets a fact wrong: unstaking takes 7 days, not 2.");
    const fact = `.page-main-content p:has-text("${WRONG}") >> nth=0`;
    await s.kenBurnsOn(fact, { scale: 1.4, zoomMs: 800, holdMs: 2000, restMs: 600 });
    await s.caption("① History", "The count of revisions at its foot opens the article's history.");
    const count = '.article-meta a[href$="/history"]';
    await s.bring(count, 0.6, 1600);
    await s.kenBurnsOn(count, { scale: 1.8, zoomMs: 800, holdMs: 1100, restMs: 600 });
    await s.follow(count, ".revision");
    await s.caption("① History", "Every version is kept: who saved it, when, and what they said about it.");
    await s.wait(2600);

    // ② What changed
    const changed = ".revision >> nth=0 >> summary";
    await s.caption("② What changed", "The arrow opens an edit to show what it did.");
    await s.cursorClick(changed);
    await s.kenBurnsOn(".revision-changes >> nth=0", { scale: 1.3, zoomMs: 800, holdMs: 2200, restMs: 600 });
    await s.cursorClick(changed);

    // ③ Restore
    await s.caption("③ Restore", "Press Restore on the version you want back, and confirm.");
    const back = ".revision-restore >> nth=0";
    await s.kenBurnsOn(".revision >> nth=1", { scale: 1.25, zoomMs: 800, restMs: 500, during: async () => { await s.cursorTo(back); await s.wait(1400); } });
    await s.cut(async () => {
      await s.loc(back).click();
      await s.page.waitForURL((u) => u.pathname === PAGE, { timeout: 60_000 });
      await s.page.locator(`.page-main-content p:has-text("${RIGHT}")`).first().waitFor({ timeout: 60_000 });
    });
    await s.caption("③ Restore", "The article reads as it did before. The edit stays in its history.");
    await s.kenBurnsOn(`.page-main-content p:has-text("${RIGHT}") >> nth=0`, { scale: 1.4, zoomMs: 800, holdMs: 2200, restMs: 600 });
  });
};
