// src/app/api/webhooks/route.ts

import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma/client';
import { json, errors, handleRoute } from 'wiki-formant/http';
import { clientKey } from 'wiki-formant/rate-limit';
import { IP_LIMITS, overBudget, requireAuth } from '@/lib/api';
import { generateWebhookSecret, VALID_EVENTS, webhookHealth, type WebhookEvent } from '@/lib/webhooks';

export async function GET(request: NextRequest) {
  return handleRoute(async () => {
    const auth = await requireAuth(request);
    if ('error' in auth) return auth.error;

    const webhooks = await prisma.webhook.findMany({
      where: { userId: auth.session.userId },
      orderBy: { createdAt: 'desc' },
    });

    // The secret is returned in full once, on creation; a listing only identifies it.
    // `health` is where its deliveries stand: never delivered, healthy, or failing.
    return json(webhooks.map((w) => ({ ...w, secret: `...${w.secret.slice(-8)}`, health: webhookHealth(w) })));
  }, 'Failed to list webhooks');
}

export async function POST(request: NextRequest) {
  return handleRoute(async () => {
    const auth = await requireAuth(request);
    if ('error' in auth) return auth.error;

    const { url, events, tagPathFilter } = await request.json() as
      { url?: string; events?: string[]; tagPathFilter?: string };

    if (!url || !url.startsWith('https://')) return errors.badRequest('url must be a valid HTTPS URL');
    if (!Array.isArray(events) || events.length === 0) return errors.badRequest('events must be a non-empty array');

    const invalidEvents = events.filter((e) => !VALID_EVENTS.includes(e as WebhookEvent));
    if (invalidEvents.length > 0) {
      return errors.badRequest(`Invalid events: ${invalidEvents.join(', ')}. Valid: ${VALID_EVENTS.join(', ')}`);
    }

    const count = await prisma.webhook.count({ where: { userId: auth.session.userId } });
    if (count >= 10) return errors.badRequest('Maximum 10 webhooks per user');
    // Ten per user is no cap when a user is a wallet minted for free.
    const limited = overBudget(clientKey('webhooks', request.headers), IP_LIMITS.settings);
    if (limited) return limited;

    const webhook = await prisma.webhook.create({
      data: {
        userId: auth.session.userId,
        url,
        secret: generateWebhookSecret(),
        events,
        // Matched by whole segment, so `contents/tech/` would match nothing below it.
        tagPathFilter: tagPathFilter?.replace(/^\/+|\/+$/g, '') || null,
      },
    });

    return json({ ...webhook, health: webhookHealth(webhook) }, 201);
  }, 'Failed to create webhook');
}
