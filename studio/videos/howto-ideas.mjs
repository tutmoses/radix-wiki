// ═══════════════════════════════════════════════════════════════════════════
//  RADIX WIKI STUDIO – how to use the Ideas board
//  Use the Ideas board, filmed as an account that signed in with
//  a passkey: an idea added with its deliverables, claimed, replied to, and
//  found on the board.
// ═══════════════════════════════════════════════════════════════════════════
import { howto } from "../howto.mjs";

export const meta = { name: "howto-ideas", title: "How to use the Ideas board" };

const BOARD = "/ideas";
const TITLE = "Translate the staking guide into Spanish";

export default async (ctx) => howto(ctx, {
  title: "Use the Ideas board", path: BOARD, as: await ctx.data.account("Sam", { wallet: false }), warm: [`${BOARD}?new`, `${BOARD}/dao-stokenet-hosting`],
  items: ["Read the board", "Add an idea and its deliverables", "Claim it", "Reply to it"],
}, async (s) => {
  // ① Board
  await s.caption("① Board", "The board follows each idea for Radix from discussion to done.");
  await s.wait(2600);
  await s.caption("① Board", "Anyone signed in can work on it. A passkey is enough: no wallet, no $XRD.");
  await s.wait(2400);

  // ② Add
  await s.follow('a:has-text("New Idea")', ".page-editor-head");
  await s.caption("② Add", "New Idea opens a card. Give it a title and a status.");
  await s.cursorClick('input[placeholder="Page Title"]');
  await s.keys(TITLE, 40);
  await s.bring(".metadata-panel", 0.3, 1000);
  await s.choose(".metadata-panel select >> nth=0", "🔴 Discussion");
  await s.wait(900);
  await s.caption("② Add", "Say what it is, then list its deliverables. Ticked ones count as progress.");
  await s.bring(".block-list", 0.14, 1000);
  const text = ".page-main-content .ProseMirror >> nth=0";
  await s.cursorTo(`${text} >> p >> nth=0`);
  await s.loc(`${text} >> p >> nth=0`).click();
  await s.keys("A Spanish version of the guide to staking and unstaking $XRD.", 28);
  await s.cursorTo(`${text} >> li p >> nth=0`);
  await s.loc(`${text} >> li p >> nth=0`).click();
  await s.keys("Translate the guide", 40);
  await s.page.keyboard.press("Enter");
  await s.keys("Have a Spanish speaker check it", 40);
  await s.wait(900);
  await s.cursorTo('button:has-text("Create Page")');
  await s.cut(async () => {
    await s.page.locator('button:has-text("Create Page")').click();
    await s.page.waitForURL((u) => u.pathname.startsWith(`${BOARD}/translate`), { timeout: 60_000 });
    await s.page.locator('button:has-text("Claim Assignee")').waitFor({ timeout: 60_000 });
  });

  // ③ Claim
  await s.caption("③ Claim", "Claim Assignee puts your name on an idea nobody has taken.");
  await s.kenBurnsOn('button:has-text("Claim Assignee")', { scale: 1.6, zoomMs: 800, holdMs: 1400, restMs: 600 });
  await s.follow('button:has-text("Claim Assignee")', 'button:has-text("Step down as Assignee")', { keep: true });
  await s.wait(1300);

  // ④ Reply
  await s.caption("④ Reply", "Replies sit under the card, as in a forum topic.");
  await s.bring("#comments", 0.2, 1400);
  await s.follow('section:has(#comments) button:has-text("Reply")', ".comment-composer .ProseMirror", { keep: true });
  await s.loc(".comment-composer .ProseMirror").click();
  await s.keys("I can check the Spanish.", 45);
  await s.wait(500);
  await s.follow('.comment-composer button:text-is("Reply")', "article.comment", { keep: true });
  await s.wait(1600);

  // ① Back on the board
  await s.visit(BOARD, { ready: ".board-card", caption: ["① Board", "Back on the board, the card shows who has it, its progress and its replies."] });
  await s.kenBurnsOn(`.board-card:has-text("${TITLE}")`, { scale: 1.7, zoomMs: 900, holdMs: 2400, restMs: 600 });
});
