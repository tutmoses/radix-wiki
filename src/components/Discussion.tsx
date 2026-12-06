// src/components/Discussion.tsx

'use client';

// The comments under an Ideas card, read as a forum topic reads: one flat
// thread, oldest first, each post with its author, when, who it answers, and
// its likes. A post is written in the page editor's rich text field.

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { CornerUpLeft, Heart, MessageSquare, Pencil, Reply, Trash2, X } from 'lucide-react';
import { relativeTime } from 'wiki-formant/freshness';
import { EmptyState } from 'wiki-formant/react-server';
import { BlockRenderer } from '@/components/BlockRenderer';
import { UserAvatar } from '@/components/UserAvatar';
import { Button } from '@/components/ui';
import { useAuth, useStore } from '@/hooks';
import { AGO, useNow } from '@/lib/now';
import { cn, sendJson } from '@/lib/utils';
import type { WikiComment } from '@/types';

const RichTextEditor = dynamic(() => import('@/components/BlockEditor').then(m => m.RichTextEditor), {
  ssr: false,
  loading: () => <div className="h-32 skeleton" />,
});

/** A comment rewritten a minute or more after it was posted says so. */
const EDITED_AFTER_MS = 60_000;

type Thread = { kind: 'loading' } | { kind: 'failed' } | { kind: 'loaded'; comments: WikiComment[] };

/** What the reader is writing: a new post, possibly answering one, or a rewrite of their own. */
type Draft = { kind: 'closed' } | { kind: 'post'; replyTo: WikiComment | null } | { kind: 'edit'; id: string };

const authorName = (c: WikiComment) => c.author.displayName || c.author.shortAddress || 'Someone';

/** A route's refusal in its own words. */
async function ok(res: Response): Promise<any> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'That did not go through. Try again.');
  return data;
}

function Composer({ initial = '', submitLabel, onSubmit, onCancel, children }: {
  initial?: string; submitLabel: string; onSubmit: (html: string) => Promise<void>; onCancel: () => void; children?: React.ReactNode;
}) {
  const [html, setHtml] = useState(initial);
  const [state, setState] = useState<{ kind: 'idle' } | { kind: 'sending' } | { kind: 'failed'; error: string }>({ kind: 'idle' });
  // A picture still uploading would be lost from the post.
  const uploading = useStore(s => s.uploads > 0);
  const submit = async () => {
    setState({ kind: 'sending' });
    try { await onSubmit(html); } catch (e) { setState({ kind: 'failed', error: (e as Error).message }); }
  };
  return (
    <div className="comment-composer stack-sm">
      {children}
      <RichTextEditor value={html} onChange={setHtml} placeholder="Write your reply..." />
      {state.kind === 'failed' && <div role="alert" data-callout="error"><p>{state.error}</p></div>}
      <div className="row justify-end">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
        <Button type="button" size="sm" onClick={submit} disabled={uploading} isLoading={state.kind === 'sending'}>{submitLabel}</Button>
      </div>
    </div>
  );
}

function Post({ comment, parent, me, editing, onReply, onEdit, onSave, onCancel, onDelete, onLike }: {
  comment: WikiComment; parent: WikiComment | null; me: string | null; editing: boolean;
  onReply: () => void; onEdit: () => void; onSave: (html: string) => Promise<void>; onCancel: () => void;
  onDelete: () => Promise<void>; onLike: () => void;
}) {
  const now = useNow();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const mine = me === comment.author.id;
  const liked = !!me && comment.likes.includes(me);
  const edited = Date.parse(comment.updatedAt) - Date.parse(comment.createdAt) > EDITED_AFTER_MS;

  return (
    <article id={`comment-${comment.id}`} className="comment">
      <UserAvatar seed={comment.author.id} avatarUrl={comment.author.avatarUrl} size="md" />
      <div className="comment-main">
        <header className="comment-head">
          <span className="font-semibold">{authorName(comment)}</span>
          {parent && (
            <a href={`#comment-${parent.id}`} className="comment-reply-to" title={`Replying to ${authorName(parent)}`}>
              <CornerUpLeft size={12} />{authorName(parent)}
            </a>
          )}
          <span className="comment-when">
            {edited && <span title={`Edited ${new Date(comment.updatedAt).toLocaleString()}`}><Pencil size={12} /></span>}
            <time dateTime={comment.createdAt} title={new Date(comment.createdAt).toLocaleString()}>{relativeTime(comment.createdAt, now, AGO)}</time>
          </span>
        </header>
        {editing
          ? <Composer initial={comment.content} submitLabel="Save edit" onSubmit={onSave} onCancel={onCancel} />
          : <BlockRenderer content={[{ id: comment.id, type: 'content', text: comment.content }]} />}
        {!editing && (
          <footer className="comment-actions">
            {mine && (
              <>
                <button type="button" className="comment-action" onClick={onEdit} title="Edit"><Pencil size={14} /></button>
                <button type="button" className="comment-action comment-action-danger" title="Delete"
                  onClick={async () => {
                    if (!confirm('Delete this comment? Replies to it stay.')) return;
                    setDeleteError(null);
                    await onDelete().catch(e => setDeleteError((e as Error).message));
                  }}>
                  <Trash2 size={14} />
                </button>
              </>
            )}
            <button type="button" className={cn('comment-action', liked && 'comment-liked')} onClick={onLike}
              disabled={!me || mine} aria-pressed={liked} title={mine ? 'Your own comment' : me ? (liked ? 'Unlike' : 'Like') : 'Sign in to like'}>
              {comment.likes.length > 0 && <span>{comment.likes.length}</span>}
              <Heart size={14} fill={liked ? 'currentColor' : 'none'} />
            </button>
            {me && <button type="button" className="comment-action" onClick={onReply}><Reply size={14} />Reply</button>}
          </footer>
        )}
        {deleteError && <p className="text-error text-small">{deleteError}</p>}
      </div>
    </article>
  );
}

export function Discussion({ pageId }: { pageId: string }) {
  const { user } = useAuth();
  const me = user?.id ?? null;
  const [thread, setThread] = useState<Thread>({ kind: 'loading' });
  const [draft, setDraft] = useState<Draft>({ kind: 'closed' });

  const load = useCallback(async () => {
    try {
      const comments: WikiComment[] = await ok(await fetch(`/api/comments?pageId=${encodeURIComponent(pageId)}`));
      setThread({ kind: 'loaded', comments });
    } catch {
      setThread(t => (t.kind === 'loaded' ? t : { kind: 'failed' }));
    }
  }, [pageId]);
  useEffect(() => { void load(); }, [load]);

  const comments = useMemo(() => (thread.kind === 'loaded' ? thread.comments : []), [thread]);
  const byId = useMemo(() => new Map(comments.map(c => [c.id, c])), [comments]);
  const update = (fn: (cs: WikiComment[]) => WikiComment[]) =>
    setThread(t => (t.kind === 'loaded' ? { kind: 'loaded', comments: fn(t.comments) } : t));

  const post = async (html: string, replyTo: WikiComment | null) => {
    const comment: WikiComment = await ok(await sendJson('/api/comments', 'POST', { pageId, parentId: replyTo?.id, content: html }));
    update(cs => [...cs, comment]);
    setDraft({ kind: 'closed' });
    requestAnimationFrame(() => document.getElementById(`comment-${comment.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  };

  const save = async (id: string, html: string) => {
    const comment: WikiComment = await ok(await sendJson(`/api/comments/${id}`, 'PATCH', { content: html }));
    update(cs => cs.map(c => (c.id === id ? comment : c)));
    setDraft({ kind: 'closed' });
  };

  // The comments answering a deleted one stay, answering nothing now.
  const remove = async (id: string) => {
    await ok(await fetch(`/api/comments/${id}`, { method: 'DELETE' }));
    update(cs => cs.filter(c => c.id !== id).map(c => (c.parentId === id ? { ...c, parentId: null } : c)));
  };

  // Shown at once and put back if the route refuses.
  const like = async (comment: WikiComment) => {
    if (!me) return;
    const liked = comment.likes.includes(me);
    const flip = (cs: WikiComment[]) => cs.map(c => (c.id !== comment.id ? c
      : { ...c, likes: c.likes.includes(me) ? c.likes.filter(u => u !== me) : [...c.likes, me] }));
    update(flip);
    const res = await fetch(`/api/comments/${comment.id}/like`, { method: liked ? 'DELETE' : 'PUT' }).catch(() => null);
    if (!res?.ok) update(flip);
  };

  const count = comments.length;
  return (
    <section className="section-divider stack" aria-labelledby="comments">
      <h2 id="comments" className="row m-0!">
        <MessageSquare size={20} className="text-accent" />
        {thread.kind === 'loaded' ? `${count} ${count === 1 ? 'reply' : 'replies'}` : 'Replies'}
      </h2>

      {thread.kind === 'loading' ? <div className="stack">{[1, 2].map(i => <div key={i} className="h-20 skeleton" />)}</div>
        : thread.kind === 'failed' ? <EmptyState title="The replies could not be loaded." action={<Button variant="ghost" size="sm" onClick={() => { setThread({ kind: 'loading' }); void load(); }}>Try again</Button>} />
        : count > 0 && (
          <div className="comment-list">
            {comments.map(c => (
              <Post key={c.id} comment={c} parent={c.parentId ? byId.get(c.parentId) ?? null : null} me={me}
                editing={draft.kind === 'edit' && draft.id === c.id}
                onReply={() => setDraft({ kind: 'post', replyTo: c })}
                onEdit={() => setDraft({ kind: 'edit', id: c.id })}
                onSave={html => save(c.id, html)}
                onCancel={() => setDraft({ kind: 'closed' })}
                onDelete={() => remove(c.id)}
                onLike={() => like(c)} />
            ))}
          </div>
        )}

      {!me ? (
        <p className="comment-signin">Sign in to reply. A passkey works: no wallet or $XRD needed.</p>
      ) : draft.kind === 'post' ? (
        // Keyed, so answering another comment opens an empty field.
        <Composer key={draft.replyTo?.id ?? 'card'} submitLabel="Reply" onSubmit={html => post(html, draft.replyTo)} onCancel={() => setDraft({ kind: 'closed' })}>
          {draft.replyTo && (
            <div className="comment-reply-to">
              <CornerUpLeft size={12} />Replying to {authorName(draft.replyTo)}
              <button type="button" className="comment-action" onClick={() => setDraft({ kind: 'post', replyTo: null })} title="Reply to the card instead"><X size={12} /></button>
            </div>
          )}
        </Composer>
      ) : thread.kind === 'loaded' && (
        <div className="row justify-end">
          <Button size="sm" onClick={() => setDraft({ kind: 'post', replyTo: null })}><Reply size={14} />Reply</Button>
        </div>
      )}
    </section>
  );
}
