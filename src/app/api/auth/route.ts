// src/app/api/auth/route.ts

import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma/client';
import { getSession, createSession, destroySession, sessionJson, verifySignedChallenge } from '@/lib/auth';
import { json, errors, handleRoute } from 'wiki-formant/http';
import type { SignedChallenge, RadixAccount, RadixPersona } from '@/types';

export async function GET() {
  return handleRoute(async () => {
    const session = await getSession();
    return json(session && {
      userId: session.userId,
      radixAddress: session.radixAddress ?? null,
      personaAddress: session.personaAddress ?? null,
      displayName: session.displayName ?? null,
      expiresAt: session.expiresAt.toISOString(),
    });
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

    const verification = await verifySignedChallenge(signedChallenge);
    if (!verification.isValid) {
      return json({ error: verification.error || 'Verification failed' }, { status: 401 });
    }

    // The session belongs to the address the proof verified, never to one the
    // body merely names. `accounts` is unsigned: keying the user on accounts[0]
    // would let anyone sign a challenge with their own key and log in as any address
    // on the ledger. A persona proof names no account, so verification refuses it.
    const address = signedChallenge.address;
    const account = accounts.find(a => a.address === address);

    let user = await prisma.user.findUnique({ where: { radixAddress: address } });
    let isNewUser = false;

    if (!user) {
      // A passkey account connecting its first wallet keeps its account and gains
      // the address. The update is conditional, so two proofs racing for one
      // account cannot both attach.
      const current = await getSession();
      const attached = current && !current.radixAddress
        ? await prisma.user.updateMany({
          where: { id: current.userId, radixAddress: null },
          data: { radixAddress: address, personaAddress: persona?.identityAddress },
        })
        : null;
      if (current && attached?.count === 1) {
        await destroySession();
        user = await prisma.user.findUniqueOrThrow({ where: { id: current.userId } });
      } else {
        isNewUser = true;
        user = await prisma.user.create({
          data: {
            radixAddress: address,
            personaAddress: persona?.identityAddress,
            displayName: persona?.label || account?.label,
          },
        });
      }
    } else if (persona?.identityAddress || persona?.label) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          personaAddress: persona?.identityAddress || user.personaAddress,
          displayName: persona?.label || user.displayName,
        },
      });
    }

    const { token, expiresAt } = await createSession(user);

    // A browser is authenticated by the httpOnly cookie `createSession` just set, so
    // the token stays out of reach of page scripts. Every browser sends
    // `Sec-Fetch-Site` and no script can remove it; an agent (curl, the MCP `login`
    // tool) sends none and takes the token back to use as its Bearer header.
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