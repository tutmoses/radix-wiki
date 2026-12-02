// src/lib/webhooks.ts — notification fan-out: HTTP webhooks and Telegram
//
// Both channels answer the same question ("what changed, on which page, by whom")
// and were answering it twice, through two entry points and five copies of the
// same parameter list. One `Notification` is built per change and handed to each.

import { createHash, createHmac, randomBytes } from 'crypto';
import { after } from 'next/server';
import { prisma } from '@/lib/prisma/client';
import { pageUrl, shortenAddress } from '@/lib/utils';
import { SITE_URL } from '@/lib/site';
import { isWithin } from '@/lib/tags';
import { escXml } from 'wiki-formant/feed';
import type { ChangeType } from 'wiki-formant/versioning';

export type WebhookEvent = 'page.created' | 'page.updated' | 'page.deleted';

/** Every event, with the icon and label a Telegram message leads with. */
const EVENTS: Record<WebhookEvent, [icon: string, label: string]> = {
  'page.created': ['📄', 'New Page'],
  'page.updated': ['📝', 'Page Updated'],
  'page.deleted': ['🗑', 'Page Deleted'],
};

/** Subscribable events, derived so the accepted list cannot drift from the table. */
export const VALID_EVENTS = Object.keys(EVENTS) as WebhookEvent[];

/**
 * What a Telegram subscription that names no events delivers: a page's edits,
 * and a section's new pages too – without `page.created` a subscription
 * to `blog` never delivered an issue. Watch and /settings send none and take this.
 */
export const subscriptionEvents = (pageSlug: string | null | undefined): WebhookEvent[] =>
  pageSlug ? ['page.updated'] : ['page.created', 'page.updated'];

const BOT_TOKEN = process.env.TELEGRAM_SUB_BOT_TOKEN;

interface Notification {
  event: WebhookEvent;
  page: { slug: string; title: string; tagPath: string; version: string };
  revision?: { changeType: ChangeType; message?: string | null; version: string } | null;
  actor?: { displayName?: string | null; radixAddress?: string | null } | null;
}

/** The homepage row carries no tag path, and its URL is the site root, not a path. */
const notificationUrl = (page: Notification['page']): string =>
  page.tagPath ? pageUrl(page.tagPath, page.slug) : SITE_URL;

export function generateWebhookSecret(): string {
  return randomBytes(32).toString('hex');
}

/**
 * The one entry point for a notified change. Both channels run after the
 * response, through `after`, so a serverless function is kept alive until they
 * finish instead of freezing mid-delivery. Errors are logged, never thrown to
 * the caller, so a dead subscriber can never fail a wiki write.
 */
export function deliverWebhooks(
  event: WebhookEvent,
  page: Notification['page'],
  revision?: Notification['revision'],
  actor?: Notification['actor'],
): void {
  const notification: Notification = { event, page, revision, actor };
  after(() => Promise.all([
    deliverHttp(notification).catch((err) => console.error('Webhook delivery error:', err)),
    BOT_TOKEN && deliverTelegram(notification).catch((err) => console.error('Telegram delivery error:', err)),
  ]));
}

// ---- HTTP webhooks ----

async function deliverHttp({ event, page, revision, actor }: Notification): Promise<void> {
  const webhooks = await prisma.webhook.findMany({
    where: { active: true, events: { has: event } },
  });

  const matching = webhooks.filter(
    (w) => !w.tagPathFilter || isWithin(page.tagPath, w.tagPathFilter),
  );

  if (matching.length === 0) return;

  const body = JSON.stringify({
    event,
    timestamp: new Date().toISOString(),
    page: {
      slug: page.slug,
      title: page.title,
      tagPath: page.tagPath,
      version: page.version,
      url: notificationUrl(page),
    },
    ...(revision && { revision }),
    // External subscribers get the same truncated address the site shows.
    ...(actor && { actor: { displayName: actor.displayName, address: shortenAddress(actor.radixAddress) } }),
  });

  // Each attempt's outcome is recorded on its hook, which settings reads back
  // through `webhookHealth`. A failing hook stays active: it is shown, not disabled.
  await Promise.allSettled(
    matching.map(async (webhook) => {
      const error = await fetch(webhook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Signature': createHmac('sha256', webhook.secret).update(body).digest('hex'),
          'X-Webhook-Event': event,
        },
        body,
        signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
      }).then((res) => (res.ok ? null : `HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ''}`), deliveryError);
      if (error) console.error(`Webhook ${webhook.id} delivery failed: ${error}`);
      const now = new Date();
      // updateMany: a hook deleted while its delivery was in flight is no error.
      await prisma.webhook.updateMany({
        where: { id: webhook.id },
        data: error === null
          ? { lastDeliveredAt: now, lastError: null, failingSince: null }
          : { lastError: error, failingSince: webhook.failingSince ?? now },
      });
    }),
  );
}

const DELIVERY_TIMEOUT_MS = 5000;

/** Why a request never got an answer, in words the hook's owner can act on. */
function deliveryError(err: unknown): string {
  if (err instanceof Error && err.name === 'TimeoutError') return `No answer within ${DELIVERY_TIMEOUT_MS / 1000} seconds`;
  const cause = err instanceof Error && err.cause instanceof Error ? (err.cause as Error & { code?: string }).code ?? err.cause.message : null;
  const message = err instanceof Error ? err.message : String(err);
  return (cause ? `${message}: ${cause}` : message).slice(0, 300);
}

/**
 * Where a hook stands, from what its last attempts came to: no attempt yet,
 * delivering, or failing with the latest error and since when. The one rule
 * the listing answers and settings shows. `D` is a Date on the server and an
 * ISO string once it has crossed JSON.
 */
export type WebhookHealth<D = Date> =
  | { status: 'never-delivered' }
  | { status: 'healthy'; deliveredAt: D }
  | { status: 'failing'; error: string; since: D; lastDeliveredAt: D | null };

export function webhookHealth(w: { lastDeliveredAt: Date | null; lastError: string | null; failingSince: Date | null }): WebhookHealth {
  // The delivery writes the error and when the failures began together.
  if (w.lastError !== null && w.failingSince !== null) return { status: 'failing', error: w.lastError, since: w.failingSince, lastDeliveredAt: w.lastDeliveredAt };
  return w.lastDeliveredAt ? { status: 'healthy', deliveredAt: w.lastDeliveredAt } : { status: 'never-delivered' };
}

// ---- Telegram ----

async function telegramApi(method: string, body: Record<string, unknown>): Promise<boolean> {
  if (!BOT_TOKEN) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch (err) {
    console.error(`Telegram API ${method} failed:`, err);
    return false;
  }
}

/**
 * The `secret_token` the bot's webhook is registered with, which Telegram sends
 * back as `X-Telegram-Bot-Api-Secret-Token` on every update. Derived from the bot
 * token, so it needs no variable of its own; register it once with
 * `setWebhook?url=<SITE_URL>/api/telegram/bot&secret_token=<this>`.
 */
export const telegramWebhookSecret = (): string | null =>
  BOT_TOKEN ? createHash('sha256').update(`webhook:${BOT_TOKEN}`).digest('hex') : null;

export function sendMessage(chatId: string, text: string): Promise<boolean> {
  return telegramApi('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: false });
}

function formatMessage({ event, page, revision, actor }: Notification): string {
  const [icon, label] = EVENTS[event];

  // Blank strings are the message's own spacing, so only nulls are dropped.
  return [
    `${icon} <b>${label}: ${escXml(page.title)}</b>`,
    '',
    page.tagPath ? `Section: ${page.tagPath}` : null,
    revision ? `Version: ${revision.version}` : null,
    `By: ${escXml(actor?.displayName || (actor && shortenAddress(actor.radixAddress)) || 'Someone')}`,
    '',
    `🔗 ${notificationUrl(page)}`,
  ].filter((line) => line !== null).join('\n');
}

/** A page subscription matches that page alone; a section subscription matches the tag path below it. */
function matchesSubscription(
  sub: { tagPath: string; pageSlug: string },
  page: { tagPath: string; slug: string },
): boolean {
  if (sub.pageSlug) return sub.tagPath === page.tagPath && sub.pageSlug === page.slug;
  return isWithin(page.tagPath, sub.tagPath);
}

/** Subscriptions whose chat is connected (`src/lib/telegram.ts`); a paused chat gets nothing. */
async function deliverTelegram(notification: Notification): Promise<void> {
  const links = await prisma.telegramLink.findMany({
    where: {
      events: { has: notification.event },
      user: { telegramChat: { is: { state: 'connected' } } },
      // Until the contract (`prisma/pending/`): not the connection marker.
      tagPath: { not: '' },
    },
    select: { tagPath: true, pageSlug: true, user: { select: { telegramChat: { select: { chatId: true } } } } },
  });

  const chatIds = links
    .filter((l) => matchesSubscription(l, notification.page))
    .flatMap((l) => l.user.telegramChat?.chatId ?? []);
  if (chatIds.length === 0) return;

  const text = formatMessage(notification);
  // Deduplicate by chat — a user may have multiple matching subs (page + section)
  await Promise.allSettled([...new Set(chatIds)].map((chatId) => sendMessage(chatId, text)));
}

// ---- announcements ----

/**
 * An issue announcement, not a page-changed ping. Subscribers to `blog` were being
 * told "Page Updated: Radix Week in Review" with no excerpt and no reason to open
 * it; a publication announcement leads with what the issue says.
 */
export function formatAnnouncement(a: {
  title: string; url: string; excerpt?: string; kicker?: string; footer?: string;
}): string {
  const lines = [
    a.kicker ? `<b>${escXml(a.kicker)}</b>` : null,
    `📰 <b>${escXml(a.title)}</b>`,
    a.excerpt ? `\n${escXml(a.excerpt)}` : null,
    a.footer ? `\n<i>${escXml(a.footer)}</i>` : null,
    `\n🔗 ${a.url}`,
  ];
  return lines.filter(Boolean).join('\n');
}

/**
 * Push one message to explicitly configured chats. Community channels are not
 * subscribers and never opt in through the bot, so the destinations are an env
 * allowlist and the bot has to already be a member with permission to post.
 */
export async function broadcast(chatIds: string[], text: string): Promise<{ chatId: string; ok: boolean }[]> {
  if (!BOT_TOKEN) return chatIds.map(chatId => ({ chatId, ok: false }));
  return Promise.all(chatIds.map(async chatId => ({ chatId, ok: await sendMessage(chatId, text) })));
}

/** Destinations for `broadcast`, comma-separated. Unset means the site announces
 *  to its own subscribers only, which is the safe default. */
export function broadcastChatIds(): string[] {
  return (process.env.TELEGRAM_BROADCAST_CHAT_IDS || '')
    .split(',').map(s => s.trim()).filter(Boolean);
}
