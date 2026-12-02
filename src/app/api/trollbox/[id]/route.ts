// src/app/api/trollbox/[id]/route.ts – what is done to one line: flag it, show it, restore it, delete it.

import { NextRequest } from 'next/server';
import { errors, handleRoute, json } from 'wiki-formant/http';
import type { RateLimitOptions } from 'wiki-formant/rate-limit';
import { gate } from '@/lib/admin';
import { overBudget, requireAuth, type RouteContext } from '@/lib/api';
import { getSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma/client';
import { GatewayUnavailableError } from '@/lib/radix/gateway';
import { flagsCollapse, HOLDER_XRD, moveLine, nextStanding, readMessage, weightOf } from '@/lib/trollbox/server';

type Ctx = RouteContext<{ id: string }>;

/** What a move reads of a line. */
const STANDING = { standing: true, hiddenAt: true } as const;

const ACT: RateLimitOptions = { capacity: 30, refillPerSec: 1 };

const lineId = async ({ params }: Ctx) => {
  const { id } = await params;
  return /^\d{1,15}$/.test(id) ? Number(id) : null;
};

/**
 * POST /api/trollbox/ID { action }
 *   flag:    a holder's flag. Answers the count and whether the line collapsed.
 *   reveal:  the body of a collapsed line, for a signed-in reader who asks.
 *   restore: an admin puts back a collapsed or removed line.
 */
export async function POST(request: NextRequest, ctx: Ctx) {
  return handleRoute(async () => {
    const id = await lineId(ctx);
    if (id === null) return errors.notFound();
    const { action } = await request.json().catch(() => ({})) as { action?: unknown };

    if (action === 'restore') {
      if (!await gate.allows(request)) return errors.forbidden('Only an admin restores a line.');
      const line = await prisma.chatMessage.findUnique({ where: { id }, select: STANDING });
      if (!line) return errors.notFound();
      await moveLine(id, line, 'restore');
      return json({ message: await readMessage(id) });
    }

    const auth = await requireAuth(request);
    if ('error' in auth) return auth.error;
    const { userId } = auth.session;
    const limited = overBudget(`chat-act:${userId}`, ACT);
    if (limited) return limited;
    const line = await prisma.chatMessage.findUnique({ where: { id }, select: { ...STANDING, authorId: true, body: true } });
    if (!line) return errors.notFound();

    if (action === 'reveal') {
      switch (line.standing) {
        case 'hidden': return json({ body: line.body });
        case 'live':
        case 'cleared': return errors.badRequest('This line is not collapsed.');
        case 'removed':
        case 'retracted': return errors.notFound();
      }
    }
    if (action !== 'flag') return errors.badRequest('Unknown action');

    // A flag is asked whether the collapse it may bring could happen at all.
    nextStanding(line, 'collapse');
    if (line.authorId === userId) return errors.badRequest('You cannot flag your own line. Delete it instead.');

    let weight: number;
    try {
      weight = await weightOf(userId);
    } catch (error) {
      if (!(error instanceof GatewayUnavailableError)) throw error;
      return json({ error: 'Your wallet could not be read just now: the Radix Gateway is not answering. Try again shortly.' }, 503);
    }
    if (weight < HOLDER_XRD) return errors.forbidden(`A flag is weighed by the $XRD behind it, staked $XRD included, and counts from ${HOLDER_XRD.toLocaleString('en')} $XRD.`);

    // One flag a holder a line, with no withdrawal: a second click is the first one again.
    await prisma.chatFlag.upsert({ where: { messageId_userId: { messageId: id, userId } }, create: { messageId: id, userId, weight }, update: {} });
    const hidden = await flagsCollapse(id);
    if (hidden) await moveLine(id, line, 'collapse');
    return json({ flagCount: await prisma.chatFlag.count({ where: { messageId: id } }), hidden });
  }, 'That did not go through');
}

/** DELETE /api/trollbox/ID – an author takes their own line back, or an admin removes anyone's. */
export async function DELETE(request: NextRequest, ctx: Ctx) {
  return handleRoute(async () => {
    const id = await lineId(ctx);
    if (id === null) return errors.notFound();
    const [session, admin] = await Promise.all([getSession(request), gate.allows(request)]);
    if (!session && !admin) return errors.unauthorized();
    const line = await prisma.chatMessage.findUnique({ where: { id }, select: { ...STANDING, authorId: true } });
    if (!line) return errors.notFound();
    const mine = line.authorId === session?.userId;
    if (!mine && !admin) return errors.forbidden('Only its author or an admin deletes a line.');
    await moveLine(id, line, mine ? 'retract' : 'remove');
    return json({ message: await readMessage(id) });
  }, 'The line was not deleted');
}
