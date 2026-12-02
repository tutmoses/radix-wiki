// src/components/WebhookSettings.tsx

'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Plus, Trash2, Copy, Check, Loader2, ExternalLink, Bell, BellOff } from 'lucide-react';
import { Button } from '@/components/ui';
import { EmptyState } from 'wiki-formant/react-server';
import { cn, sendJson } from '@/lib/utils';
import { tagLabel } from '@/lib/tags';
import { parsePath } from '@/lib/path';
import { toast, useCopy } from 'wiki-formant/react';
import { relativeTime } from 'wiki-formant/freshness';
import { AGO, useNow } from '@/lib/now';
import type { WebhookEvent, WebhookHealth } from '@/lib/webhooks';
import type { TelegramStatus } from '@/lib/telegram';

interface Webhook {
  id: string;
  url: string;
  secret: string;
  events: WebhookEvent[];
  tagPathFilter: string | null;
  active: boolean;
  health: WebhookHealth<string>;
}

interface TelegramSub {
  id: string;
  events: WebhookEvent[];
  tagPath: string;
  pageSlug: string;
}

/** What `/api/telegram` answers: where the chat stands (`src/lib/telegram.ts`) and its subscriptions. */
interface TelegramState {
  state: TelegramStatus;
  subscriptions: TelegramSub[];
}

/** The reader's Telegram link: loading, failed to load, or loaded. */
type Telegram =
  | { status: 'loading' }
  | { status: 'failed' }
  | ({ status: 'ready' } & TelegramState);

/** A change to the Telegram link in flight, so its button cannot send it twice: one subscription's removal, or the disconnect. */
type TelegramBusy =
  | { kind: 'idle' }
  | { kind: 'unsubscribing'; id: string }
  | { kind: 'disconnecting' };

/** A connect link: none asked for, being made, waiting for Start in Telegram (polled until then), or refused. */
type ConnectLink =
  | { status: 'none' }
  | { status: 'requesting' }
  | { status: 'pending'; deepLink: string }
  | { status: 'failed'; error: string };

const EVENT_OPTIONS: { value: WebhookEvent; label: string }[] = [
  { value: 'page.created', label: 'Page created' },
  { value: 'page.updated', label: 'Page updated' },
  { value: 'page.deleted', label: 'Page deleted' },
];

/** The page or category `/settings?watch=` names, as a subscription target; null where there is none. */
function parseWatchTarget(path = ''): { tagPath: string; slug: string | null; label: string } | null {
  const { tagPath, slug } = parsePath(path.split('/').filter(Boolean));
  if (!tagPath) return null;
  return slug
    ? { tagPath, slug, label: slug.replace(/-/g, ' ') }
    : { tagPath, slug: null, label: tagLabel(tagPath.split('/')) };
}

// ===== Telegram =====

const postTelegram = (body: object) => sendJson('/api/telegram', 'POST', body);

/** A connect link's token lives this long (`/api/telegram`), so polling for it stops then. */
const LINK_TTL = 10 * 60 * 1000;

/**
 * The `/api/telegram` client, shared by /settings and the page-tools watch toggle.
 *
 * `enabled` is false where there is nothing to ask about — the page-tools menu
 * opens for anonymous readers and off-page routes too.
 */
export function useTelegram(enabled = true) {
  const [telegram, setTelegram] = useState<Telegram>({ status: 'loading' });
  const [link, setLink] = useState<ConnectLink>({ status: 'none' });
  // Numbers each connect: a request or poll answers only while its attempt is the newest.
  const attemptRef = useRef(0);
  // Numbers each read; one lands only if no newer read has, and none lands once `enabled` changes.
  const readRef = useRef(0);
  const landedRef = useRef(0);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPoll = () => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = null;
  };

  /** Null where the route did not answer; a refresh after the first load keeps what is on screen. */
  const refresh = useCallback(async (): Promise<TelegramState | null> => {
    const read = ++readRef.current;
    const res = await fetch('/api/telegram');
    if (!res.ok) return null;
    const data: TelegramState = await res.json();
    if (read > landedRef.current) {
      landedRef.current = read;
      setTelegram({ status: 'ready', ...data });
    }
    return data;
  }, []);

  // A change of `enabled` (a sign-out, another account) starts from nothing, so
  // the last account's chat is never shown as this one's.
  useEffect(() => {
    landedRef.current = readRef.current;
    setTelegram({ status: 'loading' });
    if (!enabled) return;
    let cancelled = false;
    refresh().catch(() => null).then(data => { if (!cancelled && !data) setTelegram({ status: 'failed' }); });
    return () => { cancelled = true; landedRef.current = Infinity; attemptRef.current++; stopPoll(); };
  }, [enabled, refresh]);

  // One attempt at a time: the button is disabled while a link is being made,
  // and a later press retires the earlier link and its poll.
  const connect = async () => {
    if (link.status === 'requesting') return;
    const attempt = ++attemptRef.current;
    stopPoll();
    setLink({ status: 'requesting' });
    try {
      const res = await postTelegram({});
      const data = await res.json().catch(() => ({}));
      if (attempt !== attemptRef.current) return;
      if (!res.ok || !data.deepLink) { setLink({ status: 'failed', error: data.error || 'A Telegram link could not be made. Try again.' }); return; }
      setLink({ status: 'pending', deepLink: data.deepLink });
      const started = Date.now();
      pollRef.current = setInterval(async () => {
        const state = (await refresh().catch(() => null))?.state;
        const connected = !!state && state !== 'not-connected';
        if (attempt !== attemptRef.current) return;
        const expired = Date.now() - started > LINK_TTL;
        if (!connected && !expired) return;
        attemptRef.current++;
        stopPoll();
        setLink({ status: 'none' });
        if (connected) toast.success('Telegram connected!');
        else toast.error('The Telegram link expired. Press Connect Telegram for a new one.');
      }, 3000);
    } catch {
      if (attempt === attemptRef.current) setLink({ status: 'failed', error: 'The request did not reach the wiki. Try again.' });
    }
  };

  /**
   * Each answers whether the change was made; a dropped request is a no. Either
   * way the state is read again: a refusal can mean the chat was disconnected
   * elsewhere, and Watch then offers to connect.
   */
  // No events: the API gives a page or a section its own (`subscriptionEvents`).
  const subscribe = async (tagPath: string, pageSlug: string | null) => {
    const ok = await postTelegram({ tagPath, ...(pageSlug && { pageSlug }) }).then(r => r.ok, () => false);
    await refresh().catch(() => null);
    return ok;
  };

  const unsubscribe = async (id: string) => {
    const ok = await fetch(`/api/telegram?id=${id}`, { method: 'DELETE' }).then(r => r.ok, () => false);
    if (ok) await refresh().catch(() => null);
    return ok;
  };

  const disconnect = async () => {
    const ok = await fetch('/api/telegram', { method: 'DELETE' }).then(r => r.ok, () => false);
    if (ok) {
      // A read that set out before the disconnect cannot land after it.
      landedRef.current = readRef.current;
      setTelegram({ status: 'ready', state: 'not-connected', subscriptions: [] });
    }
    return ok;
  };

  // The bot's /stop pauses the chat, and a subscribe resumes it.
  const paused = telegram.status === 'ready' && telegram.state === 'paused';

  return { telegram, paused, link, connect, subscribe, unsubscribe, disconnect };
}

function TelegramSection({ watch }: { watch?: string }) {
  const { telegram: state, paused, link, connect, subscribe, unsubscribe, disconnect } = useTelegram();
  const [subscribing, setSubscribing] = useState(false);
  const [busy, setBusy] = useState<TelegramBusy>({ kind: 'idle' });

  const context = parseWatchTarget(watch);

  const handleSubscribe = async () => {
    if (!context) return;
    setSubscribing(true);
    try {
      if (await subscribe(context.tagPath, context.slug)) toast.success(paused ? `Subscribed to ${context.label}; notifications resumed` : `Subscribed to ${context.label}`);
      else toast.error(`Could not subscribe to ${context.label}. Try again.`);
    } finally { setSubscribing(false); }
  };

  const handleUnsubscribe = async (id: string) => {
    if (busy.kind !== 'idle') return;
    setBusy({ kind: 'unsubscribing', id });
    try {
      if (await unsubscribe(id)) toast.success('Unsubscribed');
      else toast.error('Could not unsubscribe. Try again.');
    } finally { setBusy({ kind: 'idle' }); }
  };

  const handleDisconnect = async () => {
    if (busy.kind !== 'idle') return;
    setBusy({ kind: 'disconnecting' });
    try {
      if (await disconnect()) toast.success('Telegram disconnected');
      else toast.error('Telegram could not be disconnected. Try again.');
    } finally { setBusy({ kind: 'idle' }); }
  };

  if (state.status === 'loading') return null;
  if (state.status === 'failed') return <p className="subtext px-3 py-2">Telegram settings could not be loaded. Reload to try again.</p>;

  const subs = state.subscriptions;
  const connected = state.state !== 'not-connected';

  // Check if current context is already subscribed
  const isCurrentSubscribed = context && subs.some(s =>
    s.tagPath === context.tagPath && s.pageSlug === (context.slug ?? ''),
  );

  return (
    <div className="telegram-section">
      <div className="spread px-3 py-2">
        <span className="text-small font-medium">Telegram</span>
        {connected && (
          <button onClick={handleDisconnect} disabled={busy.kind !== 'idle'} className="caption hover:text-error cursor-pointer">
            {busy.kind === 'disconnecting' ? 'Disconnecting...' : 'Disconnect'}
          </button>
        )}
      </div>

      {link.status === 'pending' ? (
        <div className="telegram-pending">
          <p className="text-small text-text-muted">Click the link below, then press Start in Telegram:</p>
          <a href={link.deepLink} target="_blank" rel="noopener noreferrer" className="telegram-deep-link">
            <ExternalLink size={14} />Open in Telegram
          </a>
          <div className="row-xs justify-center caption">
            <Loader2 size={12} className="animate-spin" />Waiting for connection...
          </div>
        </div>
      ) : connected ? (
        <div className="telegram-subs">
          {/* Subscribe to current context */}
          {paused && (
            <p className="text-xs text-text-muted">Paused from Telegram with /stop. Subscribing to any page or section resumes them all.</p>
          )}
          {context && (!isCurrentSubscribed || paused) && (
            <button onClick={handleSubscribe} disabled={subscribing} className="telegram-subscribe-btn">
              <Bell size={14} />
              <span>{isCurrentSubscribed ? 'Resume notifications' : context.slug ? `Subscribe to "${context.label}"` : `Subscribe to ${context.label}`}</span>
              {subscribing && <Loader2 size={12} className="animate-spin" />}
            </button>
          )}
          {context && isCurrentSubscribed && !paused && (
            <div className="telegram-subscribed">
              <BellOff size={14} />
              <span className="text-small text-text-muted">Subscribed to this {context.slug ? 'page' : 'section'}</span>
            </div>
          )}

          {/* Existing subscriptions */}
          {subs.length > 0 && (
            <div className="telegram-sub-list">
              {subs.map(sub => (
                <div key={sub.id} className="telegram-sub-item">
                  <div className="min-w-0 flex-1">
                    <div className="text-small truncate">
                      {sub.pageSlug
                        ? `/${sub.tagPath}/${sub.pageSlug}`
                        : `/${sub.tagPath}/*`}
                    </div>
                    <div className="row-xs flex-wrap mt-0.5">
                      {sub.events.map(e => <span key={e} className="badge">{e.replace('.', ' ')}</span>)}
                    </div>
                  </div>
                  <button onClick={() => handleUnsubscribe(sub.id)} disabled={busy.kind !== 'idle'} className="icon-btn icon-btn-remove" title="Unsubscribe" aria-label="Unsubscribe">
                    {busy.kind === 'unsubscribing' && busy.id === sub.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  </button>
                </div>
              ))}
            </div>
          )}

          {subs.length === 0 && !context && (
            <EmptyState title="No subscriptions yet." description="Use Watch this page in a page's Tools menu to get its edits in Telegram." />
          )}
        </div>
      ) : (
        <div className="telegram-connect">
          <Button variant="ghost" size="sm" onClick={connect} isLoading={link.status === 'requesting'}>Connect Telegram</Button>
          {link.status === 'failed' && <p className="text-error text-small">{link.error}</p>}
        </div>
      )}
    </div>
  );
}

// ===== Webhooks Section =====

/** The reader's webhooks: loading, failed to load, or the list. */
type WebhookList =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'loaded'; items: Webhook[] };

/** The create form: shut, open (with the last refusal, if any), or its request in flight. */
type Form =
  | { kind: 'closed' }
  | { kind: 'open'; error: string | null }
  | { kind: 'submitting' };

const DEFAULT_EVENTS: WebhookEvent[] = ['page.created', 'page.updated'];

/**
 * Where a hook's deliveries stand (`webhookHealth`). A failing hook says why and
 * since when, and its way out: fix the endpoint, which the next matching change
 * retries, or delete it. Nothing disables it.
 */
function DeliveryHealth({ health }: { health: WebhookHealth<string> }) {
  const now = useNow();
  switch (health.status) {
    case 'never-delivered':
      return <div className="text-xs text-text-muted">No deliveries yet</div>;
    case 'healthy':
      return <div className="text-xs text-text-muted">Delivered {relativeTime(health.deliveredAt, now, AGO)}</div>;
    case 'failing':
      return (
        <div className="text-xs text-error">
          Failing since {relativeTime(health.since, now, AGO)}: {health.error}.{' '}
          {health.lastDeliveredAt ? `Last delivered ${relativeTime(health.lastDeliveredAt, now, AGO)}.` : 'Never delivered.'}{' '}
          <span className="text-text-muted">Fix the endpoint and the next page change retries it, or delete it.</span>
        </div>
      );
  }
}

/** The listing shows a secret's tail only; the full one is shown once, on creation. */
const maskSecret = (w: Webhook): Webhook => ({ ...w, secret: `...${w.secret.slice(-8)}` });

/** `watch` is a page or section path to offer a Telegram subscription for. */
export function WebhookSettings({ watch }: { watch?: string }) {
  const [list, setList] = useState<WebhookList>({ status: 'loading' });
  const [form, setForm] = useState<Form>({ kind: 'closed' });
  const [newSecret, setNewSecret] = useState<string | null>(null);
  // `useCopy` from `wiki-formant/react`. The version here did not await the
  // write and showed "Copied" whether or not it succeeded — for a webhook secret
  // shown once, that is the reader pasting nothing and having no way to tell.
  const { copied, copy } = useCopy();
  const [url, setUrl] = useState('https://');
  const [events, setEvents] = useState<WebhookEvent[]>(DEFAULT_EVENTS);
  const [tagFilter, setTagFilter] = useState('');
  // The webhook whose delete is in flight, so a second press cannot send it again.
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/webhooks')
      .then(res => (res.ok ? res.json() : Promise.reject()))
      .then((items: Webhook[]) => { if (!cancelled) setList({ status: 'loaded', items }); })
      .catch(() => { if (!cancelled) setList({ status: 'failed' }); });
    return () => { cancelled = true; };
  }, []);

  const toggleEvent = (event: WebhookEvent) => {
    setEvents(prev => prev.includes(event) ? prev.filter(e => e !== event) : [...prev, event]);
  };

  const handleCreate = async () => {
    const refuse = (error: string) => setForm({ kind: 'open', error });
    if (!url || url === 'https://') return refuse('URL is required');
    if (!url.startsWith('https://')) return refuse('Must be an HTTPS URL');
    if (events.length === 0) return refuse('Select at least one event');
    setForm({ kind: 'submitting' });
    try {
      const res = await sendJson('/api/webhooks', 'POST', { url, events, tagPathFilter: tagFilter || undefined });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        return refuse(data.error || 'Failed to create');
      }
      // The route answers with the row it wrote, so the list takes it without a refetch.
      const webhook: Webhook = await res.json();
      setNewSecret(webhook.secret);
      setList(l => (l.status === 'loaded' ? { status: 'loaded', items: [maskSecret(webhook), ...l.items] } : l));
      setForm({ kind: 'closed' });
      setUrl('https://');
      setEvents(DEFAULT_EVENTS);
      setTagFilter('');
    } catch { refuse('Failed to create: the request did not reach the wiki.'); }
  };

  const handleDelete = async (id: string) => {
    if (deleting) return;
    setDeleting(id);
    try {
      const ok = await fetch(`/api/webhooks/${id}`, { method: 'DELETE' }).then(r => r.ok, () => false);
      if (!ok) { toast.error('The webhook could not be deleted. Try again.'); return; }
      setList(l => (l.status === 'loaded' ? { status: 'loaded', items: l.items.filter(w => w.id !== id) } : l));
      toast.success('Webhook deleted');
    } finally { setDeleting(null); }
  };

  const copySecret = () => {
    if (newSecret) void copy(newSecret);
  };

  const webhooks = list.status === 'loaded' ? list.items : [];
  const showForm = form.kind !== 'closed';
  const openForm = () => setForm({ kind: 'open', error: null });

  return (
    <div className="webhook-content">
      {/* Telegram section */}
      <TelegramSection watch={watch} />

      <div className="webhook-divider" />

      {/* Webhooks section */}
      <div className="spread px-3 py-2">
        <span className="text-small font-medium">Custom Webhooks</span>
      </div>

      {list.status === 'loading' ? (
        <div className="webhook-empty"><Loader2 size={16} className="animate-spin" /></div>
      ) : list.status === 'failed' ? (
        <p className="subtext px-3 py-2">Your webhooks could not be loaded. Reload to try again.</p>
      ) : (
        <>
          {/* Secret reveal banner */}
          {newSecret && (
            <div className="webhook-secret">
              <div className="text-small font-medium">Signing secret (shown once):</div>
              <div className="row">
                <code className="webhook-secret-value">{newSecret}</code>
                <button onClick={copySecret} className="icon-btn" title="Copy secret" aria-label="Copy secret">
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
              <button onClick={() => setNewSecret(null)} className="caption hover:text-text cursor-pointer">Dismiss</button>
            </div>
          )}

          {/* Webhook list */}
          {webhooks.length === 0 && !showForm ? (
            <EmptyState title="No custom webhooks." action={<Button variant="ghost" size="sm" onClick={openForm}><Plus size={14} />Add webhook</Button>} />
          ) : (
            <div className="webhook-list">
              {webhooks.map(w => (
                <div key={w.id} className="webhook-row">
                  <div className="min-w-0 flex-1 stack-xs">
                    <div className="item-title">{w.url}</div>
                    <div className="row flex-wrap">
                      {w.events.map(e => <span key={e} className="badge">{e.replace('.', ' ')}</span>)}
                    </div>
                    {w.tagPathFilter && <div className="text-xs text-text-muted">Filter: {w.tagPathFilter}</div>}
                    <DeliveryHealth health={w.health} />
                  </div>
                  <button onClick={() => handleDelete(w.id)} disabled={!!deleting} className="icon-btn icon-btn-remove" title="Delete webhook" aria-label="Delete webhook">
                    {deleting === w.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Add button */}
          {webhooks.length > 0 && !showForm && (
            <div className="webhook-actions">
              <Button variant="ghost" size="sm" onClick={openForm}><Plus size={14} />Add webhook</Button>
            </div>
          )}

          {/* Create form */}
          {showForm && (
            <div className="webhook-form">
              <div className="stack-xs">
                <label className="text-small font-medium">Webhook URL</label>
                <input value={url} onChange={e => setUrl(e.target.value)} className="input text-small" placeholder="https://your-bot.example.com/webhook" />
              </div>
              <div className="stack-xs">
                <label className="text-small font-medium">Events</label>
                <div className="webhook-event-grid">
                  {EVENT_OPTIONS.map(opt => (
                    <label key={opt.value} className={cn('webhook-event-option', events.includes(opt.value) && 'webhook-event-active')}>
                      <input type="checkbox" checked={events.includes(opt.value)} onChange={() => toggleEvent(opt.value)} className="sr-only" />
                      <span className="text-small">{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="stack-xs">
                <label className="text-small font-medium">Tag path filter <span className="text-text-muted font-normal">(optional)</span></label>
                <input value={tagFilter} onChange={e => setTagFilter(e.target.value)} className="input text-small" placeholder="e.g. contents/tech" />
              </div>
              {form.kind === 'open' && form.error && <p className="text-error text-small">{form.error}</p>}
              <div className="row justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setForm({ kind: 'closed' })} disabled={form.kind === 'submitting'}>Cancel</Button>
                <Button size="sm" onClick={handleCreate} isLoading={form.kind === 'submitting'}>Create</Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
