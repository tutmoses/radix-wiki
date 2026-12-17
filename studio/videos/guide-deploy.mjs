// ═══════════════════════════════════════════════════════════════════════════
//  RADIX WIKI STUDIO – deploying a package
//  The tutorial Deploying to Stokenet and Mainnet, filmed: the build, then the
//  real Developer Console as it stands once a wallet is connected, up to the
//  button that hands each transaction to the wallet. Nothing is sent.
// ═══════════════════════════════════════════════════════════════════════════
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { howto } from "../howto.mjs";

export const meta = { name: "guide-deploy", title: "Deploying to Mainnet" };

const CONSOLE = "https://console.radixscan.io";
// Radiswap, an example package built in Radix's Scrypto repository, from the checkout the `radix` skill keeps.
const PACKAGE = resolve(import.meta.dirname, "../../../.radix-skill-cache/.repos/radixdlt-scrypto/radix-transaction-scenarios/assets/radiswap");

// The end of a real build's output, as recorded for the film of Your First Blueprint.
const BUILD = `   Compiling gumball_machine v1.0.0 (~/gumball_machine)
    Finished \`release\` profile [optimized] target(s) in 3.56s`;

const MANIFEST = `CALL_FUNCTION
  Address("<PACKAGE_ADDRESS>")
  "GumballMachine"
  "instantiate"
  Decimal("5")
;

CALL_METHOD
  Address("<YOUR_ACCOUNT>")
  "deposit_batch"
  Expression("ENTIRE_WORKTOP")
;`;

export default (ctx) => howto(ctx, {
  title: "Deploy a Scrypto package", path: "/developers/getting-started/03-deploying", end: "The full guide is at radix.wiki/developers",
  items: ["Build the package", "Upload it to the Developer Console", "Sign in the Radix Wallet", "Create a component from it"],
}, async (s) => {
  for (const ext of ["wasm", "rpd"]) if (!existsSync(`${PACKAGE}.${ext}`)) throw new Error(`no ${PACKAGE}.${ext} to upload`);

  // ① Build
  await s.code({ title: "gumball_machine", files: [], terminal: true, cwd: "~/gumball_machine" });
  await s.caption("① Build", "Build the package from its own folder.");
  await s.run("scrypto build", BUILD, { ms: 900 });
  await s.wait(1400);
  await s.caption("① Build", "The build leaves two files to upload: the .wasm is the code, the .rpd describes it.");
  await s.run("cd target/wasm32-unknown-unknown/release", "", { ms: 1200 });
  await s.wait(2200);

  // ② Upload
  await s.visit(`${CONSOLE}/deploy-package`, { ready: "text=Please connect your Radix Wallet", caption: ["② Console", "Open console.radixscan.io, which deploys to Mainnet, and connect your wallet."] });
  await s.cursorTo("radix-connect-button");
  await s.wait(2200);
  await s.connectWallet();
  await s.visit(`${CONSOLE}/deploy-package`, { ready: "input[type=file]", caption: ["② Console", "Add both files. Here, Radiswap, an example from Radix's Scrypto repository."] });
  for (const [i, ext] of ["wasm", "rpd"].entries()) {
    await s.cursorTo(`.filepond--root >> nth=${i}`);
    await s.cut(async () => { await s.page.locator("input[type=file]").nth(i).setInputFiles(`${PACKAGE}.${ext}`); await s.page.waitForTimeout(1500); }, { keep: true });
    await s.wait(500);
  }
  await s.wait(700);
  await s.captionAbove(async () => {
    await s.caption("② Console", "Owner role sets who may change the package's metadata later. None means nobody.");
    await s.cursorClick(".select >> nth=0");
    await s.wait(900);
    await s.cursorClick("text=/^None$/ >> nth=0");
    await s.page.locator('.select:has-text("None")').first().waitFor({ timeout: 5000 });
    await s.wait(2000);

    // ③ Sign
    await s.caption("③ Sign", "Send it to the wallet, which shows the transaction and its fee for you to approve.");
    await s.cursorTo('button:has-text("Send to the Radix Wallet")');
    await s.wait(2800);
    await s.caption("③ Sign", "Once it commits, the console shows the package's address. Save it.");
    await s.wait(2400);
  });

  // ④ Instantiate
  await s.visit(`${CONSOLE}/transaction-manifest`, { ready: "textarea", caption: ["④ Component", "A package is a template. Send a manifest that calls it to create a working component."] });
  await s.cursorClick("textarea");
  await s.keys(MANIFEST, 12);
  await s.wait(1200);
  await s.caption("④ Component", "Put in your package's and your account's addresses. The guide has this to copy.");
  await s.wait(2800);

  await s.visit("/developers/getting-started/03-deploying", { at: "#deploying-to-stokenet" });
  await s.agenda("Test on Stokenet first", [
    "Stokenet is Radix's test network, where $XRD is free",
    "The hosted console serves Mainnet only",
    "The guide shows how to run one for Stokenet",
  ], { kicker: "Before Mainnet", hold: 5200 });
});
