// src/components/Header.tsx

'use client';

import { Loader2, LogOut, KeyRound, Wallet } from 'lucide-react';
import { AccountSlot, Menu, toast } from 'wiki-formant/react';
import { SESSION_UNREADABLE, useStore, useAuth } from '@/hooks';
import { shortenAddress } from '@/lib/utils';
import { HeaderSearch } from '@/components/HeaderSearch';
import { SignInOptions } from '@/components/SignIn';
import { UserAvatar } from '@/components/UserAvatar';

// What is the whole site's after the shell's rail toggle and logo: search and
// the account. What belongs to the page being read is the view's.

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
  const { status: authStatus, user, walletData } = useAuth();

  const displayName = user?.displayName || walletData?.persona?.label
    || shortenAddress(walletData?.accounts[0]?.address) || shortenAddress(user?.radixAddress) || 'Connected';

  return (
    <>
      <HeaderSearch />

      {/* Each menu is wiki-formant's `Menu`, a native popover: a click outside, Escape, or opening another shuts it. */}
      <div className="header-actions">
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
