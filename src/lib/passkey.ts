// src/lib/passkey.ts – passkey sign-in for accounts, beside the wallet's.
//
// A passkey opens the same session a wallet proof does (`createSession`). A
// visitor with no wallet saves one and gets an account with no address, which
// can work on the Ideas board, whose bar is no $XRD, and nothing else: every
// other write reads a wallet's $XRD. A wallet
// account can save one too, and then signs in on a phone without the wallet
// round trip. The ceremony is `wiki-formant/passkey`'s; its admin door to
// /stats, in the same module, is a different thing: it knows keys, not users.

import { createPasskeys, tableChallenges, type AuthenticationResponseJSON, type RegistrationResponseJSON, type RelyingParty } from 'wiki-formant/passkey';
import { CHALLENGE_TTL_SEC, type AuthSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma/client';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import { shortenAddress } from '@/lib/utils';

const passkeys = createPasskeys({ rpName: SITE_NAME, challenges: tableChallenges(prisma.challenge, CHALLENGE_TTL_SEC) });

/** The longest name a passkey account can take. */
export const NAME_MAX = 24;

/** A display name as typed, tidied: one space between words, none at the ends. Null when it is too short or too long. */
export function cleanName(name: unknown): string | null {
  if (typeof name !== 'string') return null;
  const clean = name.normalize('NFKC').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim();
  return clean.length >= 2 && clean.length <= NAME_MAX ? clean : null;
}

// A passkey belongs to one domain. Production's is the canonical origin's; the
// dev server's is localhost, on whatever port it took.
function relyingParty(request: Request): RelyingParty {
  const url = new URL(request.url);
  if (process.env.NODE_ENV !== 'production' && url.hostname === 'localhost') return { rpID: 'localhost', origin: url.origin };
  const site = new URL(SITE_URL);
  return { rpID: site.hostname, origin: site.origin };
}

/** What the browser needs to make a passkey: for the signed-in account, or for a new one called `name`. */
export async function registrationOptions(request: Request, session: AuthSession | null, name: string | null) {
  const label = session ? session.displayName || shortenAddress(session.radixAddress) || SITE_NAME : name!;
  const held = session ? await prisma.userPasskey.findMany({ where: { userId: session.userId }, select: { id: true, transports: true } }) : [];
  return passkeys.registrationOptions(relyingParty(request), label, held);
}

/**
 * Saves the passkey the browser made, on the signed-in account or on a new one
 * called `name`, and answers the account. Null when the response does not verify;
 * a challenge store that does not answer is a 503.
 */
export async function register(request: Request, session: AuthSession | null, name: string | null, response: RegistrationResponseJSON) {
  const passkey = await passkeys.register(relyingParty(request), response);
  if (!passkey) return null;
  if (session) {
    await prisma.userPasskey.create({ data: { ...passkey, userId: session.userId } });
    return prisma.user.findUnique({ where: { id: session.userId } });
  }
  return prisma.user.create({ data: { displayName: name, passkeys: { create: passkey } } });
}

export const loginOptions = (request: Request) => passkeys.authenticationOptions(relyingParty(request));

/** The account whose passkey answered, or null when it is not one the wiki holds or does not verify; a store that does not answer is a 503. */
export async function login(request: Request, response: AuthenticationResponseJSON) {
  const passkey = typeof response?.id === 'string' ? await prisma.userPasskey.findUnique({ where: { id: response.id }, include: { user: true } }) : null;
  if (!passkey) return null;
  const counter = await passkeys.authenticate(relyingParty(request), response, passkey);
  if (counter === null) return null;
  await prisma.userPasskey.update({ where: { id: passkey.id }, data: { counter } });
  return passkey.user;
}
