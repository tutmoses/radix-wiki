// src/app/api/comments/[[...path]]/route.ts
//
// The comments under an Ideas card, read as one flat thread, oldest first.
//   GET    ?pageId=          the thread
//   POST                     { pageId, content, parentId? } a new comment
//   PATCH  /<id>             { content } its author rewrites it
//   DELETE /<id>             its author deletes it; the comments answering it stay
//   PUT    /<id>/like        like it; DELETE takes the like back
// Writing takes what editing the card takes, which on the board is an account and no $XRD.

import { NextRequest, after } from 'next/server';
import { revalidateTag } from 'next/cache';
import { prisma } from '@/lib/prisma/client';
import { errors, handleRoute, json } from 'wiki-formant/http';
import { requireAuth, type RouteContext } from '@/lib/api';
import { AUTHOR_SELECT, pageTag } from '@/lib/wiki';
import { isWithin } from '@/lib/tags';
import { sanitizeHtml } from '@/lib/sanitize';
import type { NotificationType, WikiComment } from '@/types';

type PathParams = { path?: string[] };

/** The longest comment, as stored HTML. */
const MAX_HTML = 50_000;
/** The longest thread read at once. */
const MAX_THREAD = 1_000;

const INCLUDE = { author: AUTHOR_SELECT, likes: { select: { userId: true } } } as const;

type Row = { id: string; pageId: string; parentId: string | null; content: string; createdAt: Date; updatedAt: Date; author: WikiComment['author']; likes: { userId: string }[] };
const toComment = ({ likes, createdAt, updatedAt, ...c }: Row): WikiComment =>
  ({ ...c, likes: likes.map(l => l.userId), createdAt: createdAt.toISOString(), updatedAt: updatedAt.toISOString() });

/** The card a comment goes under: only an Ideas card takes them. */
async function cardOf(pageId: unknown) {
  if (typeof pageId !== 'string') return null;
  const page = await prisma.wikiPage.findUnique({ where: { id: pageId }, select: { id: true, tagPath: true, authorId: true } });
  return page && isWithin(page.tagPath, 'ideas') ? page : null;
}

/** HTML from the editor, cleaned, or the refusal it earns. */
function cleanContent(content: unknown): { html: string } | { error: Response } {
  if (typeof content !== 'string') return { error: errors.badRequest('Content is required') };
  if (content.length > MAX_HTML) return { error: errors.badRequest('That comment is too long.') };
  const html = sanitizeHtml(content).trim();
  // A picture or an embed says something with no words; empty paragraphs do not.
  const said = html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim() || /<(img|iframe)\b/i.test(html);
  return said ? { html } : { error: errors.badRequest('Write something first.') };
}

/** The board counts each card's comments, so a comment added or taken away expires it. */
const expireBoard = (tagPath: string) => revalidateTag(pageTag(tagPath), { expire: 0 });

export async function GET(request: NextRequest) {
  return handleRoute(async () => {
    const pageId = new URL(request.url).searchParams.get('pageId');
    if (!pageId) return errors.badRequest('pageId is required');
    const rows = await prisma.comment.findMany({ where: { pageId }, include: INCLUDE, orderBy: { createdAt: 'asc' }, take: MAX_THREAD });
    return json(rows.map(toComment), { headers: { 'Cache-Control': 'no-store' } });
  }, 'Failed to read comments');
}

export async function POST(request: NextRequest) {
  return handleRoute(async () => {
    const body = await request.json().catch(() => ({})) as { pageId?: unknown; parentId?: unknown; content?: unknown };
    const page = await cardOf(body.pageId);
    if (!page) return errors.notFound('Only an Ideas card takes comments');

    const auth = await requireAuth(request, { type: 'edit', tagPath: page.tagPath });
    if ('error' in auth) return auth.error;
    const content = cleanContent(body.content);
    if ('error' in content) return content.error;

    const parent = typeof body.parentId === 'string'
      ? await prisma.comment.findUnique({ where: { id: body.parentId }, select: { pageId: true, authorId: true } })
      : null;
    if (body.parentId && parent?.pageId !== page.id) return errors.badRequest('The comment it answers is not on this card');

    const row = await prisma.comment.create({
      data: { pageId: page.id, parentId: parent ? (body.parentId as string) : null, content: content.html, authorId: auth.session.userId },
      include: INCLUDE,
    });
    expireBoard(page.tagPath);

    // Written after the response, never failing the comment: the card's author
    // hears of a comment, and a comment's author of an answer to it.
    const me = auth.session.userId;
    const told = new Set([me]);
    const notify = (userId: string | null | undefined, type: NotificationType) => {
      if (!userId || told.has(userId)) return;
      told.add(userId);
      after(() => prisma.notification.create({ data: { userId, actorId: me, type, pageId: page.id } }).catch(() => {}));
    };
    notify(parent?.authorId, 'comment_reply');
    notify(page.authorId, 'comment_on_page');

    return json(toComment(row), 201);
  }, 'Failed to post comment');
}

/** The comment `/<id>` names and the card it is under, for a signed-in caller within the write budget. */
async function own(request: NextRequest, context: RouteContext<PathParams>) {
  const [id, sub] = (await context.params).path ?? [];
  if (!id || (sub && sub !== 'like')) return { error: errors.notFound() };
  const comment = await prisma.comment.findUnique({ where: { id }, select: { id: true, pageId: true, authorId: true } });
  const page = comment && await cardOf(comment.pageId);
  if (!comment || !page) return { error: errors.notFound('Comment not found') };
  const auth = await requireAuth(request, { type: 'edit', tagPath: page.tagPath });
  if ('error' in auth) return auth;
  return { comment, page, userId: auth.session.userId, like: sub === 'like' };
}

export async function PATCH(request: NextRequest, context: RouteContext<PathParams>) {
  return handleRoute(async () => {
    const found = await own(request, context);
    if ('error' in found) return found.error;
    if (found.like) return errors.notFound();
    if (found.comment.authorId !== found.userId) return errors.forbidden('Only its author can edit a comment');
    const content = cleanContent((await request.json().catch(() => ({}))).content);
    if ('error' in content) return content.error;
    const row = await prisma.comment.update({ where: { id: found.comment.id }, data: { content: content.html }, include: INCLUDE });
    return json(toComment(row));
  }, 'Failed to edit comment');
}

export async function PUT(request: NextRequest, context: RouteContext<PathParams>) {
  return handleRoute(async () => {
    const found = await own(request, context);
    if ('error' in found) return found.error;
    if (!found.like) return errors.notFound();
    if (found.comment.authorId === found.userId) return errors.badRequest('You cannot like your own comment');
    const key = { commentId: found.comment.id, userId: found.userId };
    await prisma.commentLike.upsert({ where: { commentId_userId: key }, create: key, update: {} });
    return json({ liked: true });
  }, 'Failed to like comment');
}

export async function DELETE(request: NextRequest, context: RouteContext<PathParams>) {
  return handleRoute(async () => {
    const found = await own(request, context);
    if ('error' in found) return found.error;
    if (found.like) {
      await prisma.commentLike.deleteMany({ where: { commentId: found.comment.id, userId: found.userId } });
      return json({ liked: false });
    }
    if (found.comment.authorId !== found.userId) return errors.forbidden('Only its author can delete a comment');
    await prisma.comment.delete({ where: { id: found.comment.id } });
    expireBoard(found.page.tagPath);
    return json({ success: true });
  }, 'Failed to delete comment');
}
