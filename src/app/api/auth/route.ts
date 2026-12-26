// src/app/api/auth/route.ts

import { NextRequest } from 'next/server';
import { getSession, createSession, destroySession, sessionJson, walletUser } from '@/lib/auth';
import { json, errors, handleRoute } from 'wiki-formant/http';
import type { SignedChallenge, RadixAccount, RadixPersona } from '@/types';

export async function GET() {
  return handleRoute(async () => {
    const session = await getSession();
    return json(session && sessionJson({ id: session.userId, ...session }, session.expiresAt));
  }, 'Session check error');
}

export async function POST(request: NextRequest) {
  return handleRoute(async () => {
    const body = await request.json();
    const { accounts, persona, signedChallenge } = body as {
      accounts?: RadixAccount[];
      persona?: RadixPersona;
      signedChallenge?: SignedChallenge;
    };

    if (!accounts || accounts.length === 0) {
      return errors.badRequest('No accounts provided');
    }

    if (!signedChallenge) {
      return errors.badRequest('Signed challenge is required');
    }

    const proven = await walletUser(signedChallenge, { accounts, persona }, await getSession());
    if ('refused' in proven) return json({ error: proven.refused }, { status: 401 });
    const { user, isNewUser } = proven;

    const { token, expiresAt } = await createSession(user);

    // A browser is authenticated by the httpOnly cookie `createSession` just set, so
    // the token stays out of reach of page scripts. Every browser sends
    // `Sec-Fetch-Site` and no script can remove it; an agent calling this route
    // sends none and takes the token back to use as its Bearer header.
    const fromBrowser = request.headers.has('sec-fetch-site');

    return json({
      ...sessionJson(user, expiresAt),
      ...(fromBrowser ? {} : { token }),
      isNewUser,
    });
  }, 'Auth error');
}

/** `?everywhere` signs out every browser and agent the user is signed in on. */
export async function DELETE(request: NextRequest) {
  return handleRoute(async () => {
    await destroySession(request.nextUrl.searchParams.has('everywhere'));
    return json({ success: true });
  }, 'Logout error');
}
