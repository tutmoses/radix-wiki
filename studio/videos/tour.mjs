// ═══════════════════════════════════════════════════════════════════════════
//  RADIX WIKI STUDIO – tour
//  What a reader finds on radix.wiki: an article with its key facts and a
//  link's preview, the search as it is typed, a category and its filters, the
//  ledger charts with a measure picked, the Ideas board and a page's history.
// ═══════════════════════════════════════════════════════════════════════════
export const meta = { name: "tour", title: "A tour of RADIX Wiki" };

const ARTICLE = "/contents/tech/core-concepts/liquid-stake-units";
const HISTORY = "/ecosystem/ociswap/history";
const QUERY = "hyperscale";

export default async function tour({ director }) {
  await director.warm([ARTICLE, "/ecosystem", "/charts", "/ideas", HISTORY, `/search?q=${QUERY}`, "/api/wiki/preview?path=contents"]);
  await director.headless(async (s) => { director.brand.logotype = await s.logotype(); });

  await director.segment("main", async (s) => {
    await s.visit(ARTICLE);
    await s.agenda("A tour of RADIX Wiki", [
      "Articles on Radix, with their key facts",
      "Search, and categories to filter",
      "Charts read from the Radix ledger",
      "A board of ideas, open to anyone",
      "Every edit kept",
    ], { hold: 3000 });

    // ① Read
    await s.caption("① Read", "RADIX Wiki is an encyclopedia of Radix, written by its community.");
    await s.wait(2000);
    await s.caption("① Read", "An article's key facts sit beside it.");
    await s.kenBurnsOn("aside.infobox", { scale: 1.3, zoomMs: 900, holdMs: 1900, restMs: 600 });
    const link = ".page-main-content p a[href^='/contents/'] >> nth=0";
    await s.caption("① Read", "Rest on a link to preview the page it leads to.");
    await s.bring(link, 0.35, 1200);
    await s.hoverLink(link);
    await s.wait(2600);
    await s.page.mouse.move(5, 5);

    // ② Find
    await s.caption("② Find", "Search reads every page, and answers as you type.");
    await s.search(QUERY);
    await s.kenBurnsOn(".search-field__list", { scale: 1.2, zoomMs: 900, holdMs: 2200, restMs: 600 });
    await s.visit("/ecosystem", { ready: ".category-rail", at: ".results-bar", caption: ["② Find", "A category lists its pages. This one holds the projects built on Radix."] });
    await s.wait(2000);
    await s.caption("② Find", "Filter them by status, kind or first letter.");
    await s.follow('.category-rail a:has-text("Finance") >> nth=0', ".facet-option[aria-current]", { at: ".results-bar", keep: true });
    await s.wait(1900);

    // ③ Charts
    await s.visit("/charts", { ready: "#network-activity", at: "#network-activity", caption: ["③ Charts", "Charts show the network's activity, read from the ledger every day."] });
    await s.wait(600);
    await s.cursorClick('main button:has-text("Active accounts") >> nth=0');
    await s.wait(1100);
    await s.cursorClick('section:has(#network-activity) button:text-is("All") >> nth=0');
    await s.wait(2200);

    // ④ Ideas
    await s.visit("/ideas", { ready: ".board-card", caption: ["④ Ideas", "The Ideas board follows proposals for Radix from discussion to done."] });
    await s.wait(2400);
    await s.caption("④ Ideas", "Anyone can add one or claim one. A passkey is enough to sign in.");
    await s.wait(2400);

    // ⑤ Edit
    await s.visit(HISTORY, { ready: ".revision", caption: ["⑤ Edit", "With a Radix Wallet you can edit articles too. Every version is kept."] });
    await s.wait(1400);
    await s.scrollTo(0.4, 1800);
    await s.wait(1200);

    await s.outro("Read it, and write it, at radix.wiki", 2400);
  });
}
