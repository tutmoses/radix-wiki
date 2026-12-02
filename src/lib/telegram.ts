// src/lib/telegram.ts – where a user's Telegram chat stands, and the one rule that moves it.
//
// Settings and the Watch toggle (through /api/telegram), the bot's /start and
// /stop, and the GET answer all read `TelegramState` and move it with `nextTelegram`.

import { prisma } from '@/lib/prisma/client';

/** No chat, a chat notifications are delivered to, or one paused from Telegram with /stop. */
export type TelegramStatus = 'not-connected' | 'connected' | 'paused';

export type TelegramState =
  | { status: 'not-connected' }
  | { status: 'connected' | 'paused'; chatId: string };

/** What moves a chat: Start on a live connect link, /stop, a subscription from settings or Watch, a disconnect. */
export type TelegramMove =
  | { move: 'start'; chatId: string }
  | { move: 'stop' }
  | { move: 'subscribe' }
  | { move: 'disconnect' };

/**
 * Where a move takes a chat, or null where it needs a chat that is not
 * connected (/stop, a subscription). Start connects whatever stood before, the
 * chat it names replacing any other; a subscription resumes a paused chat,
 * since /stop promises that subscribing from any page resumes them all.
 */
function nextTelegram(state: TelegramState, move: TelegramMove): TelegramState | null {
  switch (move.move) {
    case 'start': return { status: 'connected', chatId: move.chatId };
    case 'disconnect': return { status: 'not-connected' };
    case 'stop':
    case 'subscribe':
      if (state.status === 'not-connected') return null;
      return { status: move.move === 'stop' ? 'paused' : 'connected', chatId: state.chatId };
  }
}

export async function readTelegram(userId: string): Promise<TelegramState> {
  const chat = await prisma.telegramChat.findUnique({ where: { userId }, select: { chatId: true, state: true } });
  return chat ? { status: chat.state, chatId: chat.chatId } : { status: 'not-connected' };
}

/** Moves a user's chat from the state read, and answers where it went: null where `nextTelegram` refused. */
export async function moveTelegram(userId: string, from: TelegramState, move: TelegramMove): Promise<TelegramState | null> {
  const to = nextTelegram(from, move);
  if (!to) return null;
  if (to.status === 'not-connected') {
    await prisma.$transaction([
      prisma.telegramChat.deleteMany({ where: { userId } }),
      prisma.telegramLink.deleteMany({ where: { userId } }),
    ]);
    return to;
  }
  const { chatId, status: state } = to;
  await prisma.$transaction([
    prisma.telegramChat.upsert({ where: { userId }, create: { userId, chatId, state }, update: { chatId, state } }),
    // Until the contract (`prisma/pending/`): the deployment before this one reads a
    // connection from any row, a pause from any inactive one, and each row's chat.
    prisma.telegramLink.updateMany({ where: { userId }, data: { chatId, active: state === 'connected' } }),
    prisma.telegramLink.upsert({
      where: { userId_tagPath_pageSlug: { userId, tagPath: '', pageSlug: '' } },
      create: { userId, chatId, events: [], tagPath: '', pageSlug: '', active: state === 'connected' },
      update: {},
    }),
  ]);
  return to;
}
