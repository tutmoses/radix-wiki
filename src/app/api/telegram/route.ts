// src/app/api/telegram/route.ts — Telegram link + subscription management

import { NextRequest } from 'next/server';
import { randomBytes } from 'crypto';
import { prisma } from '@/lib/prisma/client';
import { json, errors, handleRoute } from 'wiki-formant/http';
import { clientKey } from 'wiki-formant/rate-limit';
import { IP_LIMITS, overBudget, requireAuth } from '@/lib/api';
import { subscriptionEvents, VALID_EVENTS, type WebhookEvent } from '@/lib/webhooks';
import { moveTelegram, readTelegram } from '@/lib/telegram';

const BOT_USERNAME = process.env.TELEGRAM_SUB_BOT_USERNAME;

// GET: the chat's state (not-connected, connected, or paused by /stop) and its subscriptions.
export async function GET(request: NextRequest) {
  return handleRoute(async () => {
    const auth = await requireAuth(request);
    if ('error' in auth) return auth.error;

    const [state, links] = await Promise.all([
      readTelegram(auth.session.userId),
      prisma.telegramLink.findMany({
        // Until the contract (`prisma/pending/`): not the connection marker.
        where: { userId: auth.session.userId, tagPath: { not: '' } },
        select: { id: true, tagPath: true, pageSlug: true, events: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const chatId = state.status === 'not-connected' ? null : state.chatId;
    // `connected`, `chatId` and each subscription's `active` are what this answered before `state`.
    return json({
      state: state.status,
      connected: state.status !== 'not-connected',
      chatId,
      subscriptions: links.map((l) => ({ ...l, chatId, active: state.status === 'connected' })),
    });
  }, 'Failed to get Telegram subscriptions');
}

// POST: an empty body asks for a connect link; a body naming `tagPath` adds a
// subscription, which needs the chat a connect link binds, and resumes a paused one.
export async function POST(request: NextRequest) {
  return handleRoute(async () => {
    const auth = await requireAuth(request);
    if ('error' in auth) return auth.error;
    // Each call writes a link token or a subscription, for a wallet that costs nothing.
    const limited = overBudget(clientKey('telegram', request.headers), IP_LIMITS.settings);
    if (limited) return limited;

    const body = await request.json();
    const { tagPath, pageSlug, events } = body as {
      tagPath?: string;
      pageSlug?: string;
      events?: string[];
    };
    const userId = auth.session.userId;
    const state = await readTelegram(userId);

    if (state.status === 'not-connected') {
      // A subscription before a chat exists is refused, not answered with a connect
      // link: the caller asked to watch something and must not read a 201 as done.
      if (tagPath) return notConnected();

      const token = `tg_${userId}_${randomBytes(8).toString('hex')}`;
      await prisma.challenge.create({
        data: { challenge: token, expiresAt: new Date(Date.now() + 10 * 60 * 1000) },
      });
      return json({ deepLink: `https://t.me/${BOT_USERNAME}?start=${token}`, token }, 201);
    }

    if (!tagPath) return errors.badRequest('tagPath is required for subscriptions');

    if (events) {
      const invalid = events.filter((e) => !VALID_EVENTS.includes(e as WebhookEvent));
      if (invalid.length > 0) return errors.badRequest(`Invalid events: ${invalid.join(', ')}`);
    }

    const to = await moveTelegram(userId, state, { move: 'subscribe' });
    if (!to || to.status === 'not-connected') return notConnected();

    const slug = pageSlug || '';
    // A subscription sent again without events takes the default again, which
    // repairs a section row stored before sections included new pages.
    const subEvents = events ?? subscriptionEvents(pageSlug);
    const sub = await prisma.telegramLink.upsert({
      where: { userId_tagPath_pageSlug: { userId, tagPath, pageSlug: slug } },
      // Until the contract (`prisma/pending/`): `chatId` and `active`.
      create: { userId, tagPath, pageSlug: slug, events: subEvents, chatId: to.chatId, active: true },
      update: { events: subEvents },
    });

    return json(sub, 201);
  }, 'Failed to manage Telegram subscription');
}

const notConnected = () =>
  json({ error: 'Telegram is not connected. POST an empty body for a connect link, then press Start in Telegram.', conflict: 'not-connected' }, 409);

// DELETE: `?id=` removes one subscription; without it, disconnects the chat and removes them all.
export async function DELETE(request: NextRequest) {
  return handleRoute(async () => {
    const auth = await requireAuth(request);
    if ('error' in auth) return auth.error;
    const userId = auth.session.userId;

    const subId = new URL(request.url).searchParams.get('id');
    if (subId) {
      // Until the contract (`prisma/pending/`): never the connection marker.
      await prisma.telegramLink.deleteMany({ where: { userId, id: subId, tagPath: { not: '' } } });
    } else {
      await moveTelegram(userId, await readTelegram(userId), { move: 'disconnect' });
    }

    return json({ success: true });
  }, 'Failed to delete Telegram subscription');
}
