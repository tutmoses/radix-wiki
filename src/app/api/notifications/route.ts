// src/app/api/notifications/route.ts

import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma/client';
import { json, handleRoute } from 'wiki-formant/http';
import { requireAuth } from '@/lib/api';
import { AUTHOR_SELECT } from '@/lib/wiki';

export async function GET(request: NextRequest) {
  return handleRoute(async () => {
    const auth = await requireAuth(request);
    if ('error' in auth) return auth.error;

    // Notification.pageId names a WikiPage row without a relation, so the pages are
    // joined here, and a deleted page's rows are dropped before the list and the
    // unread count are taken, so both count the same rows.
    const { userId } = auth.session;
    const pageIds = await prisma.notification.findMany({ where: { userId, pageId: { not: null } }, distinct: ['pageId'], select: { pageId: true } });
    const pages = await prisma.wikiPage.findMany({
      where: { id: { in: pageIds.flatMap(n => n.pageId ?? []) } },
      select: { id: true, title: true, tagPath: true, slug: true },
    });
    const byId = new Map(pages.map(p => [p.id, p]));

    const where = { userId, pageId: { in: [...byId.keys()] } };
    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        include: { actor: AUTHOR_SELECT },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      prisma.notification.count({ where: { ...where, read: false } }),
    ]);

    const items = notifications.map(n => ({ ...n, page: (n.pageId && byId.get(n.pageId)) || null }));
    return json({ items, unreadCount });
  }, 'Failed to fetch notifications');
}

export async function PATCH(request: NextRequest) {
  return handleRoute(async () => {
    const auth = await requireAuth(request);
    if ('error' in auth) return auth.error;

    const { ids } = await request.json() as { ids?: string[] };
    // The ids named, or every unread one.
    await prisma.notification.updateMany({
      where: { userId: auth.session.userId, ...(ids?.length ? { id: { in: ids } } : { read: false }) },
      data: { read: true },
    });

    return json({ success: true });
  }, 'Failed to update notifications');
}
