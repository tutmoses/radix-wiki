// src/components/Header.tsx

'use client';

import { useRouter } from 'next/navigation';
import { Loader2, LogOut, Bell, KeyRound, Wallet } from 'lucide-react';
import { AccountSlot, Menu, toast } from 'wiki-formant/react';
import { useEffect } from 'react';
import { SESSION_UNREADABLE, useStore, useAuth } from '@/hooks';
import { cn, shortenAddress, pagePath } from '@/lib/utils';
import { AGO } from '@/lib/now';
import { relativeTime } from 'wiki-formant/freshness';
import { EmptyState } from 'wiki-formant/react-server';
import { Button } from '@/components/ui';
import { HeaderSearch } from '@/components/HeaderSearch';
import { SignInOptions } from '@/components/SignIn';
import { UserAvatar } from '@/components/UserAvatar';
import type { WikiNotification } from '@/types';

// What is the whole site's after the shell's rail toggle and logo: search, the
// bell and the account. What belongs to the page being read, Edit, History and the
// page tools, is the view's `PageActions`.

function notificationText(n: WikiNotification): string {
  const actor = n.actor.displayName || 'Someone';
  const title = n.page?.title ?? '';
  switch (n.type) {
    case 'page_edited': return `${actor} edited "${title}"`;
    case 'comment_on_page': return `${actor} commented on "${title}"`;
    case 'comment_reply': return `${actor} replied to you on "${title}"`;
    // A row written by another deploy can carry a type this one does not know.
    default: return `New activity from ${actor} on "${title}"`;
  }
}

// The bell carries notifications and nothing else.
// The menu stays mounted while shut, so "3h ago" reads the clock at each render
// (the minute's poll re-renders it), not at mount; it renders only once a
// session is read, after hydration, so the browser's clock is safe (`useNow`).
function Notifications() {
  const router = useRouter();
  const notifications = useStore(s => s.notifications);
  const fetchNotifications = useStore(s => s.fetchNotifications);
  const markNotificationsRead = useStore(s => s.markNotificationsRead);

  if (notifications.status !== 'loaded') {
    return notifications.status === 'loading'
      ? <div className="center p-4"><Loader2 size={16} className="animate-spin text-text-muted" /></div>
      : <EmptyState title="Your notifications could not be loaded." action={<Button variant="ghost" size="sm" data-keep-open onClick={() => fetchNotifications()}>Try again</Button>} />;
  }

  const now = Date.now();
  return (
    <>
      {notifications.unread > 0 && (
        <div className="notification-header">
          <button data-keep-open onClick={() => markNotificationsRead()} className="notification-mark-read">Mark all read</button>
        </div>
      )}
      {notifications.items.length === 0 ? (
        <EmptyState title="No notifications yet." />
      ) : notifications.items.map(n => (
        <button key={n.id} className={cn('menu__item notification-item', !n.read && 'notification-unread')}
          onClick={() => {
            markNotificationsRead([n.id]);
            if (n.page) router.push(pagePath(n.page.tagPath, n.page.slug));
          }}>
          <UserAvatar seed={n.actor.id} avatarUrl={n.actor.avatarUrl} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="text-small truncate">{notificationText(n)}</div>
            <div className="text-xs text-text-muted">{relativeTime(n.createdAt, now, AGO)}</div>
          </div>
          {!n.read && <span className="notification-dot" />}
        </button>
      ))}
    </>
  );
}

/** One menu for the account: who is signed in, their ways in, the ways out. */
function AccountItems({ name, hasWallet }: { name: string; hasWallet: boolean }) {
  const connect = useStore(s => s.connect);
  const passkey = useStore(s => s.passkey);
  const logout = useStore(s => s.logout);
  return (
    <>
      <div className="menu__label">{name}</div>
      <hr className="menu__rule" />
      {!hasWallet && <button className="menu__item" onClick={() => connect()}><Wallet size={16} />Connect a wallet</button>}
      <button className="menu__item" onClick={async () => { if (await passkey('register')) toast.success('Passkey saved. It signs this account in on this device.'); }}>
        <KeyRound size={16} />Save a passkey
      </button>
      <button onClick={() => logout()} className="menu__item menu__item--danger">
        <LogOut size={16} />{hasWallet ? 'Disconnect' : 'Sign out'}
      </button>
      <button
        onClick={() => { if (confirm('Sign out every browser and agent signed in with this account?')) logout(true); }}
        className="menu__item menu__item--danger"
      >
        <LogOut size={16} />Sign out everywhere
      </button>
    </>
  );
}

export function Header() {
  const { status: authStatus, isAuthenticated, user, walletData } = useAuth();
  const fetchNotifications = useStore(s => s.fetchNotifications);
  // A count, or the read in flight or failed: a failed read is never shown as nothing unread.
  const bell = useStore(s => (s.notifications.status === 'loaded' ? s.notifications.unread : s.notifications.status));

  const displayName = user?.displayName || walletData?.persona?.label
    || shortenAddress(walletData?.accounts[0]?.address) || shortenAddress(user?.radixAddress) || 'Connected';

  useEffect(() => {
    if (!isAuthenticated) return;
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 60_000);
    const onFocus = () => fetchNotifications();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(interval); window.removeEventListener('focus', onFocus); };
  }, [isAuthenticated, fetchNotifications]);

  return (
    <>
      <HeaderSearch />

      {/* Each menu is wiki-formant's `Menu`, a native popover: a click outside, Escape, or opening another shuts it. */}
      <div className="header-actions">
        {isAuthenticated && (
          <Menu label="Notifications" className="notification-menu" triggerClassName="header-btn relative" trigger={<>
            <Bell size={20} />
            {bell === 'failed'
              ? <span className="notification-badge notification-badge-failed" title="Your notifications could not be loaded">!</span>
              : typeof bell === 'number' && bell > 0 && <span className="notification-badge">{bell > 9 ? '9+' : bell}</span>}
          </>}>
            <Notifications />
          </Menu>
        )}

        <AccountSlot
          status={authStatus === 'checking' || authStatus === 'connecting' ? 'unknown' : authStatus === 'signed-in' ? 'signedIn' : 'signedOut'}
          pending={<div className="user-pill"><Loader2 size={14} className="animate-spin" /><span className="hidden sm:inline">Connecting...</span></div>}
          avatar={<UserAvatar seed={user?.id || walletData?.accounts[0]?.address || ''} size="md" />}
          signIn={
            // Keyed, so signing in unmounts this menu, which shuts it: unkeyed, React keeps its open popover for the account's.
            <Menu key="sign-in" label="Sign in" className="signin-menu" triggerClassName="btn btn-primary px-3 py-1.5" trigger="Sign in">
              {authStatus === 'unreadable' && <div className="menu__label">{SESSION_UNREADABLE}</div>}
              <SignInOptions />
            </Menu>
          }
        >
          <AccountItems name={displayName} hasWallet={!!user?.radixAddress} />
        </AccountSlot>
      </div>
    </>
  );
}
