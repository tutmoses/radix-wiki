// ═══════════════════════════════════════════════════════════════════════════
//  RADIX WIKI STUDIO – config
//  The wiki's brand and boot seam for the shared radix-studio engine, with the
//  dev server pointed at the render's own copy of the wiki (data.mjs).
// ═══════════════════════════════════════════════════════════════════════════
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { WikiScene } from "./actions.mjs";
import * as data from "./data.mjs";

const ROOT = join(import.meta.dirname, "..");
// The mark is the file the site header renders, inlined, and the accent is the stylesheet's, so neither can drift from the site.
const LOGO = `<img src="data:image/png;base64,${readFileSync(join(ROOT, "public/logo.png")).toString("base64")}" alt="">`;
const accent = readFileSync(join(ROOT, "src/styles/globals.css"), "utf8").match(/--color-accent:\s*([^;]+);/)[1];

// The articles the films open the history of.
await data.open(["contents/resources/how-to-stake-and-unstake-xrd", "ecosystem/ociswap"]);

export default {
  distDir: ".next/studio",
  devEnv: { DATABASE_URL: data.LOCAL_DB, DIRECT_URL: data.LOCAL_DB, JWT_SECRET: data.JWT_SECRET },
  readySelector: ".search-field__toggle",
  out: (n) => `radixwiki-${n}.mp4`,
  // Frame-stepped at 60fps, 16:9 at 1920x1080, so every scroll lands on every frame.
  fps: 60,
  size: "1440x810",
  brand: {
    logo: LOGO,
    accent,
    watermark: "radix.wiki",
    wordmark: "radix.wiki",
    bigCaption: true,
    sans: "var(--font-sans, Inter),system-ui,-apple-system,sans-serif",
    disp: "Georgia,serif",
  },
  sceneClass: WikiScene,
  context: { data },
  cleanup: () => data.close(),
};
