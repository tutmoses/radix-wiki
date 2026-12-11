// src/lib/auth.ts — sign-in and the session it opens.
//
// The challenge, the wallet's proof of it and the HS256 token are
// `wiki-formant/rola`, shared with caper. What is this wiki's own is the
// session: a `Session` row behind a seven-day cookie, kept as the token's
// SHA-256 so a copy of the table opens no session, and signing out revokes
// the token (signing out everywhere, every token the user holds), and the same
// token taken as a Bearer header by agents. A passkey (`@/lib/passkey`) opens
// the same session, with no address in it until its user connects a wallet.

import { createHash } from 'node:crypto';
import { cookies } from 'next/headers';
import { bearerToken, createRola, sessionSecret, signSession, verifySession } from 'wiki-formant/rola';
import { prisma } from '@/lib/prisma/client';
import { RADIX_CONFIG } from '@/lib/radix/config';

export type { SignedChallenge } from 'wiki-formant/rola';

export interface AuthSession {
  userId: string;
  /** Null for an account that signs in with a passkey and has connected no wallet. */
  radixAddress: string | null;
  personaAddress: string | null;
  displayName: string | null;
  expiresAt: Date;
}

type SessionClaims = Omit<AuthSession, 'expiresAt'>;

const COOKIE = 'radix_wiki_session';
export const SESSION_SEC = 7 * 24 * 60 * 60;
export const CHALLENGE_TTL_SEC = parseInt(process.env.CHALLENGE_EXPIRATION || '300', 10);
const secret = sessionSecret(process.env.JWT_SECRET);
const hash = (token: string) => createHash('sha256').update(token).digest('base64url');

export const { generateChallenge, verifySignedChallenge } = createRola({
  expectedOrigin: RADIX_CONFIG.applicationUrl,
  dAppDefinitionAddress: RADIX_CONFIG.dAppDefinitionAddress,
  networkId: RADIX_CONFIG.networkId,
  applicationName: RADIX_CONFIG.applicationName,
  challenges: prisma.challenge,
  challengeTtlSec: CHALLENGE_TTL_SEC,
});

async function verifyToken(token: string): Promise<AuthSession | null> {
  const claims = await verifySession<SessionClaims>(token, secret);
  if (!claims) return null;
  const session = await prisma.session.findUnique({ where: { tokenHash: hash(token) } });
  if (!session || session.expiresAt < new Date()) {
    if (session) await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  // A claim the token was signed without reads as null, as its column does.
  return {
    userId: claims.userId,
    radixAddress: claims.radixAddress ?? null,
    personaAddress: claims.personaAddress ?? null,
    displayName: claims.displayName ?? null,
    expiresAt: new Date(claims.exp! * 1000),
  };
}

/** The user a session is opened for: a `User` row, as far as the token carries it. */
type SessionUser = { id: string; radixAddress: string | null; personaAddress: string | null; displayName: string | null };

export async function createSession(user: SessionUser): Promise<{ token: string; expiresAt: Date }> {
  const claims: SessionClaims = {
    userId: user.id,
    radixAddress: user.radixAddress,
    personaAddress: user.personaAddress,
    displayName: user.displayName,
  };
  const token = await signSession(claims, secret, SESSION_SEC);
  const expiresAt = new Date(Date.now() + SESSION_SEC * 1000);
  await prisma.session.create({ data: { userId: user.id, tokenHash: hash(token), expiresAt } });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    expires: expiresAt,
    path: '/',
  });
  return { token, expiresAt };
}

/** A session as the session check and every sign-in answer it. */
export const sessionJson = ({ id, radixAddress, personaAddress, displayName }: SessionUser, expiresAt: Date) => ({
  userId: id, radixAddress, personaAddress, displayName, expiresAt: expiresAt.toISOString(),
});

/** The cookie's session, else the request's Bearer token: agents send the same token as a header. */
export async function getSession(request?: { headers: { get(name: string): string | null } }): Promise<AuthSession | null> {
  const cookieToken = (await cookies()).get(COOKIE)?.value;
  const session = cookieToken ? await verifyToken(cookieToken) : null;
  if (session) return session;
  const bearer = request && bearerToken(request.headers);
  return bearer ? verifyToken(bearer) : null;
}

/** Signs this browser out; `everywhere` ends every session its user holds, agents' Bearer tokens included. */
export async function destroySession(everywhere = false): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    const session = everywhere ? await verifyToken(token) : null;
    await prisma.session.deleteMany({ where: session ? { userId: session.userId } : { tokenHash: hash(token) } });
  }
  jar.delete(COOKIE);
}
