// ═══════════════════════════════════════════════════════════════════════════
//  RADIX WIKI STUDIO – how to stake and unstake $XRD
//  The guide of that name, filmed on the real Radix Dashboard as it stands
//  once a wallet is connected: validators compared and selected, an amount
//  entered, and the steps back out. It stops at the button that hands the
//  transaction to the wallet, and nothing is sent.
// ═══════════════════════════════════════════════════════════════════════════
import { howto } from "../howto.mjs";

export const meta = { name: "guide-stake", title: "How to stake and unstake $XRD" };

const STAKING = "https://dashboard.radixscan.io/network-staking";
const row = (n) => `.validator-row >> nth=${n}`;

export default (ctx) => howto(ctx, {
  title: "Stake and unstake $XRD", path: "/contents/resources/how-to-stake-and-unstake-xrd", end: "The full guide is at radix.wiki",
  items: ["Connect your wallet to the Radix Dashboard", "Choose validators", "Stake, and sign in the wallet", "Unstake, and claim about 7 days later"],
}, async (s) => {
  // ① Connect
  await s.visit(STAKING, { ready: ".validator-row", caption: ["① Connect", "Staking puts $XRD behind a validator, a computer that runs Radix, to earn new $XRD."] });
  await s.wait(2800);
  await s.caption("① Connect", "At dashboard.radixscan.io, press Connect and approve it in the Radix Wallet.");
  await s.cursorTo("radix-connect-button");
  await s.wait(2600);
  await s.connectWallet();
  await s.visit(STAKING, { ready: '.validator-row button:has-text("SELECT")', caption: ["① Connect", "Connected, it shows the $XRD you can stake."] });
  await s.wait(2000);

  // ② Choose
  await s.caption("② Choose", "Compare each validator's fee, its uptime and its share of all the $XRD staked.");
  await s.bring(row(0), 0.2, 1300);
  await s.kenBurnsOn(row(2), { scale: 1.2, zoomMs: 800, holdMs: 2200, restMs: 600 });
  await s.caption("② Choose", "Only the top 100 earn. The Dashboard advises against any with over 4% of all stake.");
  await s.wait(2600);
  await s.caption("② Choose", "Select one or more. These two are an example, not a recommendation.");
  for (const n of [2, 3]) { await s.cursorClick(`${row(n)} >> button:has-text("SELECT")`); await s.wait(500); }
  await s.wait(1200);

  // ③ Stake
  await s.caption("③ Stake", "Press Stake to Selected, choose the account and type an amount.");
  await s.follow('button:has-text("Stake to Selected")', ".side-panel input[type=number]", { keep: true });
  await s.cursorClick(".side-panel input[type=number] >> nth=0");
  await s.keys("1000", 140);
  await s.wait(1500);
  await s.caption("③ Stake", "Keep some $XRD back: every transaction, unstaking included, has a small fee.");
  await s.wait(2600);
  await s.caption("③ Stake", "Sign in the wallet. You get stake units, each worth more $XRD as rewards arrive.");
  await s.cursorTo('.side-panel button:has-text("Send to the Radix Wallet")');
  await s.wait(3000);

  // ④ Unstake
  await s.visit("/contents/resources/how-to-stake-and-unstake-xrd", { at: '.page-main-content h2:has-text("How do you unstake")' });
  await s.agenda("To get your $XRD back", [
    "Under Your Stakes, select the validator",
    "Press Request Unstake, enter an amount and sign",
    "Wait about 7 days, which no validator can shorten",
    "Press Ready to Claim, and sign once more",
  ], { kicker: "Unstake", hold: 6500 });
  await s.caption("Stay safe", "Nobody from Radix will message you first. Never share your seed phrase.");
  await s.wait(2800);
});
