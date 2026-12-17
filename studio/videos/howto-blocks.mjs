// ═══════════════════════════════════════════════════════════════════════════
//  RADIX WIKI STUDIO – how to add a block
//  Add a block, filmed on an article about transactions per
//  second: a chart of the network found in the block list and set, moved,
//  copied and deleted, then saved and drawn on the page.
// ═══════════════════════════════════════════════════════════════════════════
import { howto } from "../howto.mjs";

export const meta = { name: "howto-blocks", title: "How to add a block" };

const PAGE = "/contents/tech/core-concepts/transactions-per-second-tps";
const FIRST = ".block-list > * >> nth=0";
const CHART = '.block-list > *:has(.block-toolbar__label:text-is("Network Chart"))';

export default async (ctx) => howto(ctx, {
  title: "Add a block", path: `${PAGE}/edit`, ready: ".block-list .ProseMirror", as: await ctx.data.account("Sam"), warm: [PAGE],
  items: ["Find a block and add it", "Choose what it shows", "Move, copy or delete it", "Put a picture or a video in the text"],
}, async (s) => {
  // ① Add
  await s.bring(FIRST, 0.2, 1000);
  await s.caption("① Add", "An article is made of blocks. The + on any of them adds another below it.");
  await s.cursorClick(`${FIRST} >> [aria-label="Add a block below"]`);
  await s.wait(1600);
  await s.kenBurnsOn(".block-menu__panel", {
    scale: 1.45, zoomMs: 800, restMs: 600,
    during: async () => {
      await s.caption("① Add", "Text, columns, charts, code, references: type to find one.");
      await s.ringOff(); // the list shrinks to what is typed, and the ring would not
      await s.keys("network", 90);
      await s.wait(900);
    },
  });
  await s.cut(async () => {
    await s.page.locator('.block-menu__item:has-text("Network Chart")').first().click();
    await s.page.locator(CHART).first().waitFor();
  }, { keep: true });

  // ② Set
  await s.caption("② Set", "Each block has its own settings. This one charts the network's daily activity.");
  await s.bring(CHART, 0.16, 900);
  await s.choose(`${CHART} >> select`, "Transactions");
  await s.wait(700);
  await s.cursorClick(`${CHART} >> button:text-is("All")`);
  await s.wait(1500);

  // ③ Arrange
  await s.caption("③ Arrange", "The arrows move a block up or down the page.");
  await s.cursorTo(`${CHART} >> [aria-label="Move Network Chart down"]`);
  await s.wait(1600);
  await s.caption("③ Arrange", "The next two copy it and delete it.");
  await s.cursorTo(`${CHART} >> [aria-label="Duplicate Network Chart"]`);
  await s.wait(700);
  await s.cursorTo(`${CHART} >> [aria-label="Delete Network Chart"]`);
  await s.wait(1300);

  // ④ Pictures
  await s.caption("④ Pictures", "Pictures and videos go inside a text block, from its toolbar.");
  await s.bring(FIRST, 0.3, 1000);
  await s.kenBurnsOn(`${FIRST} >> .toolbar`, {
    scale: 1.5, zoomMs: 800, restMs: 600,
    during: async () => {
      await s.cursorTo(`${FIRST} >> .toolbar-btn[aria-label="Picture"]`);
      await s.wait(1500);
      await s.caption("④ Pictures", "The globe takes the address of a YouTube video, a post on X or a map.");
      await s.cursorTo(`${FIRST} >> .toolbar-btn[aria-label="Video, post or map"]`);
      await s.wait(2200);
    },
  });

  // ⑤ Save
  await s.cursorTo('button:has-text("Save Changes")');
  await s.cut(async () => {
    await s.page.locator('button:has-text("Save Changes")').click();
    await s.page.waitForURL((u) => u.pathname === PAGE, { timeout: 60_000 });
    await s.page.locator("main .chart-canvas, main canvas").first().waitFor({ timeout: 60_000 });
  });
  await s.caption("⑤ Save", "Save Changes puts it on the page, where the chart updates itself every day.");
  await s.bring("main .chart-canvas, main canvas", 0.3, 1400);
  await s.wait(2400);
});
