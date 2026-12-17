// ═══════════════════════════════════════════════════════════════════════════
//  RADIX WIKI STUDIO – installing Scrypto
//  The tutorial of that name, filmed in a code window: its commands for macOS
//  and Linux, a step at a time. They are written out, not run, so no output is
//  shown for them.
// ═══════════════════════════════════════════════════════════════════════════
import { howto } from "../howto.mjs";

export const meta = { name: "guide-install", title: "Installing Scrypto" };

// As the guide's steps 1 to 4 give them.
const COMMANDS = `# 1. Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"

# 2. The WebAssembly target
rustup target add wasm32-unknown-unknown

# On a Mac, LLVM too
brew install llvm
export CC_wasm32_unknown_unknown="$(brew --prefix llvm)/bin/clang"
export AR_wasm32_unknown_unknown="$(brew --prefix llvm)/bin/llvm-ar"

# 3. The Radix command-line tools
cargo install --force radix-clis@1.4.0

# 4. Check
rustc --version
scrypto --version
resim --version`;

export default (ctx) => howto(ctx, {
  title: "Install Scrypto", path: "/developers/getting-started/01-install-scrypto", end: "Copy the commands at radix.wiki/developers",
  items: ["Install Rust", "Add the WebAssembly target", "Install the Radix command-line tools", "Check that they work"],
}, async (s) => {
  const file = "install.sh";
  await s.code({ title: "Install Scrypto on macOS or Linux", files: [{ name: file, lang: "bash", code: COMMANDS }] });

  await s.caption("① Rust", "Scrypto is Radix's Rust SDK for smart contracts, so Rust comes first.");
  await s.typeTo(file, 3, 2600);
  await s.wait(1200);
  await s.caption("① Rust", "Press Enter at the installer's prompt for the standard installation.");
  await s.wait(2400);

  await s.caption("② Target", "Radix runs WebAssembly, a compact bytecode, so add Rust's target for it.");
  await s.typeTo(file, 6, 1500);
  await s.wait(2000);
  await s.caption("② Target", "On a Mac, add LLVM too: Apple's C compiler cannot build WebAssembly.");
  await s.typeTo(file, 11, 2800);
  await s.wait(2400);

  await s.caption("③ Tools", "One command installs scrypto, which builds packages, and resim, a ledger to test on.");
  await s.typeTo(file, 14, 1500);
  await s.wait(2200);
  await s.caption("③ Tools", "It compiles from source, so the first time takes several minutes.");
  await s.wait(2400);

  await s.caption("④ Check", "Each of these should print a version number.");
  await s.typeTo(file, 19, 1800);
  await s.wait(2000);
  await s.caption("④ Check", "The guide also covers Windows, a ready-made container, and what to do if a step fails.");
  await s.wait(2600);
});
