// ═══════════════════════════════════════════════════════════════════════════
//  RADIX WIKI STUDIO – how to create a page
//  Create a page, filmed in Resources: New Page pressed, the
//  page titled, written and given its key facts, then created and found in
//  its category.
// ═══════════════════════════════════════════════════════════════════════════
import { howto } from "../howto.mjs";

export const meta = { name: "howto-create", title: "How to create a page" };

const SECTION = "/contents/resources";

export default async (ctx) => howto(ctx, {
  title: "Create a page", path: SECTION, as: await ctx.data.account("Sam"), warm: [`${SECTION}?new`],
  items: ["Open the category it belongs in", "Give it a title", "Write it, with its key facts beside it", "Create it"],
}, async (s) => {
  // ① Category
  await s.caption("① Category", "Open the category the page belongs in, and press New Page.");
  const add = 'a:has-text("New Page") >> nth=0';
  await s.bring(add, 0.4, 1200);
  await s.kenBurnsOn(add, { scale: 1.6, zoomMs: 800, holdMs: 900, restMs: 600 });
  await s.follow(add, ".page-editor-head");

  // ② Title
  await s.caption("② Title", "Name the subject. The page's address follows the title.");
  await s.cursorClick('input[placeholder="Page Title"]');
  await s.kenBurnsOn(".page-editor-head", {
    scale: 1.35, zoomMs: 800, restMs: 600,
    during: async () => { await s.keys("Reading a transaction receipt", 55); await s.wait(1100); },
  });

  // ③ Write
  await s.caption("③ Write", "Open with one sentence saying what the subject is.");
  const text = ".page-main-content .ProseMirror >> nth=0";
  await s.bring(".block-list", 0.16, 1200);
  await s.cursorClick(text);
  await s.keys("A transaction receipt is the record a Radix node returns once a transaction is committed: its status, the fees it paid and every change it made to the ledger.", 22);
  await s.wait(900);
  await s.caption("③ Write", "The sidebar holds the infobox, a short table of the key facts.");
  await s.kenBurnsOn(".infobox-editor", { scale: 1.3, zoomMs: 800, holdMs: 1900, restMs: 600 });

  // ④ Create
  await s.caption("④ Create", "Create Page publishes it and lists it in the category.");
  await s.cursorTo('button:has-text("Create Page")');
  await s.wait(900);
  await s.cut(async () => {
    await s.page.locator('button:has-text("Create Page")').click();
    await s.page.waitForURL((u) => u.pathname.startsWith(`${SECTION}/reading`), { timeout: 60_000 });
    await s.page.locator("main h1").first().waitFor({ timeout: 60_000 });
  });
  await s.caption("④ Create", "It is live at its own address, for anyone to read and improve.");
  await s.wait(2600);
});
