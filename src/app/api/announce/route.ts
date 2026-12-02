// src/app/api/announce/route.ts — tell the subscribers an issue exists, once.
//
// Blog pages are seeded by scripts that write `pages` and `revisions` over a raw
// connection, which is the right call for auth and $XRD gating but means the
// webhook and Telegram fan-out in lib/webhooks.ts never fires. A published issue
// reached nobody: no webhook, no Telegram, only whoever polled the feed. This is
// the one call a publish script makes afterwards to close that gap.
//
// The announcement is recorded as `metadata.announcedAt`, so a script that runs
// twice broadcasts once. The answer says what the call did:
//   announced  sent now; `announcedAt` is when, `recorded` whether the stamp landed
//   already    sent before, at `announcedAt`; nothing sent
//   failed     no broadcast chat took it; nothing stamped, so a retry sends
//
// Send, then stamp. Stamping first would turn a send that dies half-way into an
// issue marked announced that reached nobody, the silence this route exists to
// end, and a metadata-only save bumps no version, so a claim would not even stop
// two concurrent calls. A stamp that fails after the send answers `announced`
// with `recorded: false`, so the caller knows not to retry.
//
// Shared-secret rather than wallet auth because the caller is a script, not a
// person. With ANNOUNCE_SECRET unset the route does not exist.

import type { NextRequest } from 'next/server';
import { handleRoute, json, errors } from 'wiki-formant/http';
import { broadcast, broadcastChatIds, deliverWebhooks, formatAnnouncement } from '@/lib/webhooks';
import { pageUrl } from '@/lib/utils';
import { describe } from 'wiki-formant/metadata';
import { openingText } from 'wiki-formant/text';
import { getRecaps } from '@/lib/feed';
import { secretMatches } from '@/lib/api';
import { store } from '@/lib/wiki';
import { RECAP_PREFIX, issueLabel } from '@/lib/week-in-review';

export const dynamic = 'force-dynamic';

const SECRET = process.env.ANNOUNCE_SECRET || '';

export async function POST(request: NextRequest) {
  return handleRoute(async () => {
    if (!SECRET) return errors.notFound();
    if (!secretMatches(request.headers.get('authorization'), `Bearer ${SECRET}`)) return errors.unauthorized();

    const { tagPath, slug, channels = true } = await request.json() as
      { tagPath?: string; slug?: string; channels?: boolean };
    if (!tagPath || !slug) return errors.badRequest('tagPath and slug are required');

    const page = await store.get(tagPath, slug);
    if (!page) return errors.notFound('Page not found');

    const url = pageUrl(page.tagPath, page.slug);
    const { announcedAt, excerpt: savedExcerpt } = page.metadata as { announcedAt?: string; excerpt?: string };
    if (announcedAt) return json({ status: 'already', url, announcedAt });

    // A recap carries its issue number and the running record; anything else is
    // announced as itself.
    let kicker: string | undefined;
    let footer: string | undefined;
    if (tagPath === 'blog' && slug.startsWith(RECAP_PREFIX)) {
      const { recaps, scoreline } = await getRecaps();
      const issue = recaps.find(p => p.slug === slug)?.issue;
      if (issue) kicker = `Radix Week in Review, ${issueLabel(issue)}`;
      footer = scoreline;
    }

    const excerpt = savedExcerpt || describe(openingText(page.content), 240);
    const chats = channels ? broadcastChatIds() : [];
    const results = chats.length
      ? await broadcast(chats, formatAnnouncement({ title: page.title, url, excerpt, kicker, footer }))
      : [];
    if (chats.length && !results.some(r => r.ok)) {
      return json({
        status: 'failed', url, broadcast: results,
        reason: `Telegram took the announcement in none of the ${chats.length} broadcast chat(s); nothing was sent or recorded`,
      }, 502);
    }

    // Subscribers and webhooks, through the same path an API write would take,
    // once the broadcast has gone: a failed one above leaves nothing to repeat.
    deliverWebhooks('page.created', page, null, null);

    const at = new Date().toISOString();
    const record = await stamp(tagPath, slug, at);
    return json({ status: 'announced', url, announcedAt: at, broadcast: results, ...record });
  }, 'Failed to announce');
}

/** Writes `metadata.announcedAt` through the store: metadata alone, so no revision. */
async function stamp(tagPath: string, slug: string, at: string): Promise<{ recorded: true } | { recorded: false; reason: string }> {
  try {
    const page = await store.get(tagPath, slug);
    if (!page) return { recorded: false, reason: 'The page was deleted before the announcement was recorded' };
    await store.save({ tagPath, slug, metadata: { ...page.metadata, announcedAt: at }, baseVersion: page.version });
    return { recorded: true };
  } catch (err) {
    console.error('Announcement stamp failed:', err);
    return { recorded: false, reason: `Sent, but not recorded: ${err instanceof Error ? err.message : String(err)}. Do not retry; a retry sends again` };
  }
}
