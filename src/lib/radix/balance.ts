// src/lib/radix/balance.ts

import { XRD_ADDRESS } from './config';
import { paginatedGatewayFetch } from './gateway';
import { prisma } from '@/lib/prisma/client';
import { getXrdRequired, XRD_NOT_A_FEE } from '@/lib/tags';
import { errors, json } from 'wiki-formant/http';
import type { AuthSession } from '@/types';

export type BalanceAction = { type: 'create' | 'edit'; tagPath: string };

/** Total $XRD across every fungible vault an account holds. */
async function getXrdBalance(address: string): Promise<number> {
  const amounts = await paginatedGatewayFetch<number, { items?: { amount: string }[] }>(
    '/state/entity/page/fungible-vaults/',
    { address, resource_address: XRD_ADDRESS },
    (data) => data.items?.map(v => parseFloat(v.amount || '0')) ?? [],
    'balance',
  );
  return amounts.reduce((sum, n) => sum + n, 0);
}

/**
 * What a balance check found. An unread balance is its own outcome, never a
 * balance of zero, so a Gateway outage never tells a holder they hold none.
 */
export type BalanceCheck =
  | { status: 'allowed'; balance: number }
  | { status: 'short'; balance: number; required: number }
  | { status: 'unreadable' }
  | { status: 'no-wallet'; required: number }
  | { status: 'no-user' };

export async function checkBalance(session: AuthSession, action: BalanceAction): Promise<BalanceCheck> {
  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { radixAddress: true } });
  if (!user) return { status: 'no-user' };
  const required = getXrdRequired(action.type, action.tagPath);
  // A path with no bar, the Ideas board's, needs an account and nothing read.
  if (required <= 0) return { status: 'allowed', balance: 0 };
  // A passkey account that has connected no wallet: nothing to read, which is not a balance of zero.
  if (!user.radixAddress) return { status: 'no-wallet', required };
  let balance: number;
  try {
    balance = await getXrdBalance(user.radixAddress);
  } catch {
    return { status: 'unreadable' };
  }
  return balance >= required ? { status: 'allowed', balance } : { status: 'short', balance, required };
}

const ACTION_LABELS: Record<BalanceAction['type'], string> = { edit: 'edit pages', create: 'create pages' };

/**
 * The answer to a check that did not pass. A shortfall is the only 403, so a
 * caller can tell a refusal from a check that could not be made.
 */
export function balanceRefusal(check: Exclude<BalanceCheck, { status: 'allowed' }>, action: BalanceAction): Response {
  switch (check.status) {
    case 'no-user':
      return errors.notFound('User not found');
    case 'unreadable':
      return json({ error: 'Your $XRD balance cannot be read right now: the Radix Gateway is not answering. This is not a judgement about your wallet — try again shortly.' }, 503);
    case 'no-wallet':
      return errors.forbidden(
        `To ${ACTION_LABELS[action.type]}${action.tagPath ? ` in ${action.tagPath}` : ''} you need a Radix wallet holding at least ${check.required.toLocaleString()} $XRD. You are signed in with a passkey: connect a wallet from the account menu. ${XRD_NOT_A_FEE}`,
        { required: check.required },
      );
    case 'short': {
      const { balance, required } = check;
      const shortfall = required - Math.floor(balance);
      return errors.forbidden(
        `To ${ACTION_LABELS[action.type]}${action.tagPath ? ` in ${action.tagPath}` : ''} you must hold at least ${required.toLocaleString()} XRD in your connected wallet. You currently hold ${Math.floor(balance).toLocaleString()} XRD (${shortfall.toLocaleString()} short). ${XRD_NOT_A_FEE}`,
        { balance, required },
      );
    }
  }
}
