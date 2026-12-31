// src/types/index.ts

import type { User, WikiPage as WikiPageRow } from '@prisma/client';
import type { Block } from '@/types/blocks';

// Auth types. The session and the wallet proof are shaped by the stack that
// produces them, @/lib/auth; re-exported here so the rest of the app keeps
// importing its types from one place.
export type { AuthSession, SignedChallenge } from '@/lib/auth';

export interface RadixPersona {
  identityAddress: string;
  label?: string;
}

export interface RadixAccount {
  address: string;
  label?: string;
  appearanceId?: number;
}

export interface RadixWalletData {
  persona?: RadixPersona;
  accounts: RadixAccount[];
}

// Wiki types - derive from Prisma. `shortAddress` is the computed display-safe
// truncation from the Prisma client extension; full addresses never reach clients.
export type WikiAuthor = Pick<User, 'id' | 'displayName' | 'avatarUrl'> & { shortAddress: string };

export type PageMetadata = Record<string, string>;

/** A stored page as the views read it: the banner and co-editors are metadata keys, lifted out. */
export type WikiPage = Omit<WikiPageRow, 'content' | 'metadata' | 'siteId'> & {
  /** Null on list rows, where `snippet` stands in for it. */
  content: Block[] | null;
  metadata: PageMetadata;
  bannerImage: string | null;
  editorIds: string[];
  author?: WikiAuthor;
  revisionCount?: number;
  snippet?: string | null;
};

/** What a page's card shows, and what its category's facets count. */
export type CardPage = Pick<WikiPage, 'id' | 'title' | 'slug' | 'tagPath' | 'bannerImage' | 'updatedAt' | 'metadata' | 'snippet'> & Partial<Pick<WikiPage, 'content'>>;

export type WikiPageInput = {
  slug?: string;
  title: string;
  content: Block[];
  bannerImage?: string;
  tagPath: string;
  metadata?: PageMetadata;
};

import type { Progress } from '@/lib/checklist';

export type IdeasPage = WikiPage & {
  /** The card's tick-box items, counted; null for a card with none. */
  progress: Progress | null;
  /** Comments under the card. */
  replyCount: number;
};

/** A comment as `/api/comments` answers it: its HTML, who wrote it, and who liked it. */
export type WikiComment = {
  id: string;
  pageId: string;
  /** The comment it answers; null for one that answers the card, or whose parent was deleted. */
  parentId: string | null;
  content: string;
  author: WikiAuthor;
  /** The ids of the accounts that liked it. */
  likes: string[];
  createdAt: string;
  updatedAt: string;
};
