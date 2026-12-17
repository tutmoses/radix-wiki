// ═══════════════════════════════════════════════════════════════════════════
//  RADIX WIKI STUDIO – how to sign in
//  Sign in, filmed: the header's two ways in, an account made
//  with a passkey saved by a virtual authenticator, its menu, and the same
//  account signed out and back in.
// ═══════════════════════════════════════════════════════════════════════════
import { howto } from "../howto.mjs";

export const meta = { name: "howto-sign-in", title: "How to sign in" };

const SIGN_IN = 'header button:has-text("Sign in") >> nth=0';

export default (ctx) => howto(ctx, {
  title: "Sign in", path: "/ideas",
  items: ["With a Radix Wallet, to edit articles", "With a passkey, to work on the Ideas board", "Back in with the same passkey"],
}, async (s) => {
  await s.passkeys();

  // ① Wallet
  await s.caption("① Wallet", "Sign in, at the top of every page, offers two ways in.");
  await s.cursorClick(SIGN_IN);
  await s.menuShot(async () => {
    await s.wait(1200);
    await s.caption("① Wallet", "Radix Wallet asks the wallet app on your phone to approve the sign-in.");
    await s.cursorTo('.signin-menu button:has-text("Radix Wallet")');
    await s.wait(2000);
    await s.caption("① Wallet", "To edit most articles the wallet must hold 20,000 $XRD. It is checked, never spent.");
    await s.wait(2600);

    // ② Passkey
    await s.caption("② Passkey", "With no wallet, pick a name and save a passkey.");
    await s.cursorClick("#signin-name");
    await s.keys("Sam", 110);
    await s.wait(500);
    await s.cursorTo('.signin-menu button:has-text("Create account")');
    await s.wait(400);
  });
  await s.cut(async () => {
    await s.page.locator('.signin-menu button:has-text("Create account")').evaluate((b) => b.click());
    await s.page.locator('header button[aria-label="Account menu"]').waitFor({ timeout: 30_000 });
  }, { keep: true });
  await s.caption("② Passkey", "A passkey account can add ideas to the board, claim them and reply.");
  await s.kenBurnsOn('a:has-text("New Idea")', { scale: 1.7, zoomMs: 800, holdMs: 1900, restMs: 600 });

  // ③ Account
  await s.caption("③ Account", "The account menu connects a wallet later, saves another passkey and signs you out.");
  await s.cursorClick('header button[aria-label="Account menu"]');
  await s.menuShot(async () => {
    await s.cursorTo('button:has-text("Connect a wallet")');
    await s.wait(1500);
    await s.cursorTo('button:has-text("Save a passkey")');
    await s.wait(1500);
    await s.cursorTo('button:text-is("Sign out")');
    await s.wait(400);
  });
  await s.cut(async () => {
    await s.page.locator('button:text-is("Sign out")').evaluate((b) => b.click());
    await s.page.locator(SIGN_IN).waitFor({ timeout: 30_000 });
  });
  await s.caption("③ Account", "Next time, choose Passkey. There is no password to type.");
  await s.cursorClick(SIGN_IN);
  await s.menuShot(async () => {
    await s.cursorTo('.signin-menu button:text-is("Passkey")');
    await s.wait(1000);
  });
  await s.cut(async () => {
    await s.page.locator('.signin-menu button:text-is("Passkey")').evaluate((b) => b.click());
    await s.page.locator('header button[aria-label="Account menu"]').waitFor({ timeout: 30_000 });
  }, { keep: true });
  await s.wait(1600);
});
