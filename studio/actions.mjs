// ═══════════════════════════════════════════════════════════════════════════
//  RADIX WIKI STUDIO – scene actions
//  The wiki's storyboard verbs on top of radix-studio's generic Scene and its
//  code window. Filmed frame-stepped, the page's clock is paused, so every wait
//  on a fetch runs inside `live` or `cut`.
// ═══════════════════════════════════════════════════════════════════════════
import { CodeScene } from "radix-studio";

const ease = "(t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)";

export class WikiScene extends CodeScene {
  constructor(...args) {
    super(...args);
    // Restoring a version and leaving a draft ask first.
    this.page.on("dialog", (d) => d.accept());
  }

  /** Signs the browser in with a session cookie from data.mjs. */
  signIn({ name, value }) { return this.page.context().addCookies([{ name, value, url: this.base }]); }

  /** A virtual authenticator, so saving a passkey succeeds as it would on a phone. */
  async passkeys() {
    const cdp = await this.page.context().newCDPSession(this.page);
    await cdp.send("WebAuthn.enable");
    await cdp.send("WebAuthn.addVirtualAuthenticator", {
      options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
    });
  }

  /** Opens `path`, the wiki's or a full address, off camera, scrolled to `at` where it names a part of the page, and fades in once `ready` shows. */
  async visit(path, { ready = "main h1", at, caption } = {}) {
    await this.cut(async () => {
      await this.page.goto(new URL(path, this.base).href, { waitUntil: "load" });
      await this.arrive(ready, at);
    });
    if (caption) await this.caption(...caption);
  }

  /** Points at `target`, clicks it off camera, and fades in once `ready` shows. */
  async follow(target, ready, { at, keep = false } = {}) {
    await this.cursorTo(target);
    await this.wait(250);
    await this.cut(async () => {
      await this.loc(target).first().click();
      await this.arrive(ready, at);
    }, { keep });
  }

  /** Off camera: waits for `ready`, scrolls `at` under the header, and takes the mouse off the page, where it would open a link's preview. */
  async arrive(ready, at) {
    await this.page.locator(ready).first().waitFor({ timeout: 60_000 });
    await this.page.mouse.move(2, 2);
    if (at) await this.loc(at).first().evaluate((e) => scrollTo(0, e.getBoundingClientRect().top + scrollY - 110));
  }

  /** Scrolls until `target`'s top sits `at` of the way down the window. */
  async bring(target, at = 0.3, dur = 1300) {
    const top = await this.loc(target).first().evaluate((e) => e.getBoundingClientRect().top + scrollY);
    await this.animate(dur, `({ top, at }) => {
      const box = document.scrollingElement, s = box.scrollTop, e = ${ease};
      const to = Math.min(box.scrollHeight - box.clientHeight, Math.max(0, top - innerHeight * at));
      return (t) => { box.scrollTop = s + (to - s) * e(t); };
    }`, { top, at });
  }

  /**
   * The open header menu magnified from its top right corner while `fn` runs. It
   * is a native popover, drawn over the page and apart from it, so a zoom of
   * the page would leave it behind.
   */
  async menuShot(fn, scale = 1.7) {
    const zoom = (from, to, dur) => this.animate(dur, `({ from, to }) => {
      const el = document.querySelector(".menu:popover-open"), e = ${ease};
      if (el) el.style.transformOrigin = "100% 0";
      return (t) => { if (el) el.style.transform = t >= 1 && to === 1 ? "" : "scale(" + (from + (to - from) * e(t)) + ")"; };
    }`, { from, to });
    // The cursor is made a popover too while the menu is open, or it would move behind it.
    const cursor = (over) => this.page.evaluate((over) => {
      const c = document.getElementById("dcur");
      if (!c) return;
      if (over) { c.popover = "manual"; c.style.cssText += ";right:auto;bottom:auto;margin:-4px 0 0 -3px;border:0;padding:0;background:none;overflow:visible"; c.showPopover(); }
      else c.removeAttribute("popover");
    }, over);
    await cursor(true);
    await zoom(1, scale, 600);
    await fn();
    await zoom(scale, 1, 400);
    await cursor(false);
  }

  /**
   * Shows RadixScan's Dashboard and Console, from their next load, as they stand
   * once a wallet is connected. The sites read that from the browser's storage,
   * and the account is the wiki's own public address: there is no key behind it,
   * so a film ends at the button that hands a transaction to the wallet.
   */
  connectWallet() {
    return this.page.context().addInitScript((address) => {
      if (!location.hostname.endsWith(".radixscan.io")) return;
      localStorage.setItem("rdt:account_rdx1297h89vgxt5wjvj9hf2w99rfepty2vg4fny6h7t3pxe5kencyml39p:1:state", JSON.stringify({
        loggedInTimestamp: String(Date.now()), sharedData: {},
        walletData: { accounts: [{ address, label: "Main account", appearanceId: 0 }], personaData: [], proofs: [], persona: { identityAddress: "identity_rdx1studio", label: "Sam" } },
      }));
    }, process.env.NEXT_PUBLIC_RADIX_DAPP_DEFINITION_ADDRESS);
  }

  /** Runs `fn` with the caption at the head of the window, clear of what it is about at the foot. */
  async captionAbove(fn) {
    await this.hideCaption();
    await this.page.evaluate(() => window.__demo.capMove(28));
    await fn();
    await this.hideCaption();
    await this.page.evaluate(() => window.__demo.capHome());
  }

  /** Opens a code window, built off camera and set large, above where the caption sits. */
  code(workspace) {
    this.typed = 0;
    this.source = Object.fromEntries((workspace.files ?? []).map((f) => [f.name, f.code.split("\n")]));
    return this.cut(async () => {
      this.wait = async () => {}; // openWorkspace holds a beat at its end, which would be filmed before the fade
      try { await this.openWorkspace(workspace); } finally { delete this.wait; }
      await this.page.addStyleTag({ content: "body{align-items:flex-start!important}.ws{height:586px!important;margin-top:20px}.ws-code,.ws-gutter{font-size:18px!important;line-height:25px!important}.ws-term-body{font-size:20px!important;line-height:32px!important}.ws-editor:not(:has(.ws-tab)){display:none!important}" });
    });
  }

  /** Types a file of the code window on to the end of `line`, over `ms`, from where the last pass stopped. */
  async typeTo(name, line, ms) {
    const from = this.typed;
    this.typed = this.source[name].slice(0, line).join("").length; // the window's text holds no newlines
    await this.animate(ms, "({ name, from, to }) => (t) => window.__code.reveal(name, Math.round(from + (to - from) * t))", { name, from, to: this.typed });
  }

  /**
   * A command in the code window's terminal, and the output a real run gave. The
   * typing runs on the page's timers, which only the frames shot move on, so it
   * is started, its length shot, and then awaited.
   */
  async run(cmd, output = "", { ms = 900, lineMs = 90 } = {}) {
    const paced = async (fn, arg, ms) => { const done = this.page.evaluate(fn, arg); await this.wait(ms + 150); await done; };
    await paced(([c, q, m]) => window.__code.prompt(c, q, m), [this.cwd, cmd, ms], ms);
    await this.wait(280);
    if (output) await paced(([t, m]) => window.__code.emit(t, m, null), [output, lineMs], lineMs * output.split("\n").length);
    await this.page.evaluate(() => window.__code.spacer());
  }

  /** Types into whatever has the focus, a key at a time. */
  async keys(text, delay = 45) { for (const ch of text) { await this.page.keyboard.type(ch); await this.wait(delay); } }

  /** Selects `words` in `editor`, the cursor sweeping across them as a drag would. */
  async selectWords(editor, words, dur = 600) {
    await this.animate(dur, `({ editor, words }) => {
      const walk = document.createTreeWalker(document.querySelector(editor), NodeFilter.SHOW_TEXT);
      let n; while ((n = walk.nextNode()) && !n.data.includes(words));
      const i = n.data.indexOf(words), c = document.getElementById("dcur");
      return (t) => {
        const r = document.createRange();
        r.setStart(n, i); r.setEnd(n, i + Math.max(1, Math.round(words.length * (1 - Math.pow(1 - t, 3)))));
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
        const box = r.getBoundingClientRect();
        c.style.left = box.right + "px"; c.style.top = box.top + box.height / 2 + "px"; c.style.opacity = 1;
      };
    }`, { editor, words });
    await this.wait(300);
  }

  /** Points at a dropdown and chooses `option`: the list itself is the browser's, and is not drawn in a screenshot. */
  async choose(select, option) {
    await this.cursorTo(select);
    await this.loc(select).first().selectOption({ label: option });
    await this.wait(250);
  }

  /** Types into the header search and holds once its results are in, its "No pages found" hidden while the paused clock holds the answer back. */
  async search(query) {
    await this.cursorClick(".search-field__toggle");
    await this.page.addStyleTag({ content: ".search-field__list:not(:has(.search-field__item)){visibility:hidden}" });
    await this.typeInto(".search-field__input", query, 90);
    await this.live(async () => {
      await this.page.locator(".search-field__item").first().waitFor({ timeout: 15_000 });
      await this.settle();
    });
  }

  /** Rests the cursor on an article link until its preview card is in. */
  async hoverLink(sel) {
    await this.cursorTo(sel);
    await this.live(async () => {
      await this.page.locator(sel).first().hover();
      await this.page.locator(".link-preview-card").waitFor({ timeout: 15_000 });
      await this.settle();
    });
  }

  /** The header's logo link as one SVG: the mark and the site name in the header's own font, weight and colour, where the header lays them. */
  logotype() {
    return this.page.evaluate(async () => {
      const name = document.querySelector("header .logo-text"), a = name.closest("a"), img = a.querySelector("img");
      const box = a.getBoundingClientRect(), ib = img.getBoundingClientRect(), nb = name.getBoundingClientRect();
      const blob = await (await fetch(img.currentSrc)).blob();
      const src = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
      const cs = getComputedStyle(name);
      const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.ceil(box.width)} ${Math.ceil(box.height)}">`
        + `<image href="${src}" x="${ib.x - box.x}" y="${ib.y - box.y}" width="${ib.width}" height="${ib.height}"/>`
        + `<text x="${nb.x - box.x}" y="${nb.y - box.y + nb.height / 2}" dominant-baseline="central" font-family="${esc(cs.fontFamily)}" font-weight="${cs.fontWeight}" font-size="${cs.fontSize}" fill="${cs.color}">${esc(name.textContent)}</text></svg>`;
    });
  }
}
