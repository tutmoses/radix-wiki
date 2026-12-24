// ═══════════════════════════════════════════════════════════════════════════
//  RADIX WIKI STUDIO – how to edit an article
//  Edit an article, filmed on the staking guide: its editor
//  opened, a sentence added, words made a link, and the edit summed up and
//  saved.
// ═══════════════════════════════════════════════════════════════════════════
import { howto } from "../howto.mjs";

export const meta = { name: "howto-edit", title: "How to edit an article" };

const PAGE = "/contents/resources/how-to-stake-and-unstake-xrd";
const TEXT = ".page-main-content .ProseMirror";
const BLOCK = ".block-list > * >> nth=0";

export default async (ctx) => howto(ctx, {
  title: "Edit an article", path: PAGE, as: await ctx.data.account("Sam"), warm: [`${PAGE}/edit`],
  items: ["Open the editor from the pencil", "Click into the text and type", "Turn words into a link", "Say what changed, and save"],
}, async (s) => {
  // ① Open
  await s.caption("① Open", "Signed in, every article shows a pencil at the top. Press it to edit.");
  await s.kenBurnsOn('.page-action[aria-label="Edit"]', { scale: 1.8, zoomMs: 800, holdMs: 1300, restMs: 600 });
  await s.follow('.page-action[aria-label="Edit"]', `${TEXT} p`);

  // ② Write
  await s.caption("② Write", "Click into the text and type, as in any word processor.");
  await s.bring(TEXT, 0.3);
  const last = `${TEXT} >> nth=0 >> p >> nth=-1`;
  await s.cursorTo(last);
  await s.loc(last).click();
  await s.page.keyboard.press("ControlOrMeta+ArrowDown");
  await s.kenBurnsOn(BLOCK, {
    scale: 1.35, zoomMs: 800, restMs: 600, pad: 34,
    during: async () => { await s.keys(" Rewards arrive every epoch, about every 5 minutes."); await s.wait(900); },
  });

  // ③ Link
  await s.caption("③ Link", "Select words and press Link, then type a page of the wiki or a full address.");
  await s.selectWords(TEXT, "validators");
  await s.cursorClick('.page-main-content .toolbar-btn[aria-label="Link"] >> nth=0');
  await s.kenBurnsOn(BLOCK, {
    scale: 1.35, zoomMs: 800, restMs: 600, pad: 20,
    during: async () => {
      await s.keys("/contents/tech/core-concepts/validator-nodes", 30);
      await s.wait(500);
      await s.cursorClick('.page-main-content button:text-is("Apply") >> nth=0');
      await s.caption("③ Link", "Link each new claim to its source too, so a reader can check it.");
      await s.wait(2000);
    },
  });

  // ④ Save
  await s.hideCaption();
  await s.scrollTo(0, 1100);
  await s.caption("④ Save", "Say what you changed and why. It shows in the article's history.");
  const summary = 'input[placeholder^="Edit summary"]';
  await s.cursorClick(summary);
  await s.kenBurnsOn(summary, { scale: 1.3, zoomMs: 800, restMs: 600, during: async () => { await s.keys("How often rewards arrive, and a link to validators"); await s.wait(500); } });
  await s.caption("④ Save", "Tick the box if you checked the article's facts against its sources.");
  await s.cursorTo('label:has-text("I checked this page") input');
  await s.wait(1800);
  await s.caption("④ Save", "Then press Save Changes.");
  await s.cursorTo('button:has-text("Save Changes")');
  await s.wait(700);
  await s.cut(async () => {
    await s.page.locator('button:has-text("Save Changes")').click();
    await s.page.waitForURL((u) => u.pathname === PAGE, { timeout: 60_000 });
    await s.page.locator('.page-main-content p:has-text("Rewards arrive every epoch")').first().waitFor({ timeout: 60_000 });
  });
  await s.caption("④ Save", "The change is live at once, and the version before it is kept.");
  await s.kenBurnsOn('.page-main-content p:has-text("Rewards arrive every epoch") >> nth=0', { scale: 1.4, zoomMs: 800, holdMs: 2000, restMs: 600 });
});
