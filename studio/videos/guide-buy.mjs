// ═══════════════════════════════════════════════════════════════════════════
//  RADIX WIKI STUDIO – how to buy $XRD
//  The guide of that name, filmed on its own page, where each venue's state is
//  kept up to date: the exchanges, the move to a wallet of your own, the
//  swaps, and what to check first. No price, and no venue picked for anyone.
// ═══════════════════════════════════════════════════════════════════════════
import { howto } from "../howto.mjs";

export const meta = { name: "guide-buy", title: "How to buy $XRD" };

const GUIDE = "/contents/resources/how-to-buy-xrd";
const heading = (words) => `.page-main-content h2:has-text("${words}")`;

export default (ctx) => howto(ctx, {
  title: "Buy $XRD", path: GUIDE, end: "The full guide is at radix.wiki", warm: ["/contents/tech/core-protocols/radix-wallet"],
  items: ["Find an exchange that lets $XRD out", "Move it to a wallet of your own", "Or swap another token for it", "Check these things first"],
}, async (s) => {
  // ① Exchange
  await s.caption("① Exchange", "$XRD is the token of the Radix network. The guide lists the exchanges that trade it.");
  await s.bring(heading("Where can I buy"), 0.14, 1400);
  await s.wait(1600);
  await s.caption("① Exchange", "For each, it says whether $XRD can be paid in and taken out, and when that was checked.");
  await s.kenBurnsOn(".page-main-content table >> nth=0", { scale: 1.25, zoomMs: 900, holdMs: 2800, restMs: 600 });
  await s.caption("① Exchange", "Before you pay in, check on the exchange itself that $XRD withdrawals are open.");
  await s.wait(2600);

  // ② Wallet
  await s.visit("/contents/tech/core-protocols/radix-wallet", { caption: ["② Wallet", "Only $XRD in a wallet of your own can be staked or spent. The Radix Wallet is a phone app."] });
  await s.wait(2800);
  await s.hideCaption();
  await s.agenda("Move it to your wallet", [
    "Copy your account's address from the Radix Wallet",
    "On the exchange, withdraw $XRD on the Radix network to that address",
    "Check the exchange's minimum and fee before you do",
  ], { kicker: "Withdraw", hold: 5800 });

  // ③ Swap
  await s.visit(GUIDE, { at: heading("Can I pay with a card"), caption: ["③ Swap", "These services turn a card payment, or a token from another network, into $XRD."] });
  await s.wait(2800);
  await s.caption("③ Swap", "If you already hold tokens on Radix, swap them on one of its own exchanges.");
  await s.bring(heading("How do I swap for"), 0.14, 1200);
  await s.wait(2200);

  // ④ Check
  await s.caption("④ Check", "Do not use Instabridge. It has closed, and its old web address now belongs to someone else.");
  await s.bring(heading("What should I check"), 0.14, 1400);
  await s.wait(2800);
  await s.caption("④ Check", "Nobody from Radix will message you first. Never share your seed phrase.");
  await s.wait(2600);
});
