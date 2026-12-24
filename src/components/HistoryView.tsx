// src/components/HistoryView.tsx — a page's versions, each restorable by whoever is signed in.

'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { useAuth } from '@/hooks';
import { UserAvatar } from '@/components/UserAvatar';
import { RevisionHistory } from 'wiki-formant/react-server';
import { restoreViaPost, useRevisionRestore } from 'wiki-formant/react';
import { pageBase } from '@/lib/utils';
import { formatDay } from 'wiki-formant/freshness';
import { BLOCK_META } from '@/lib/block-utils';
import type { BlockType } from '@/types/blocks';
import type { loadPageHistory } from '@/lib/wiki';

/** A deleted page's carries `deleted`: none of its revisions is current, so any of them brings it back. */
type HistoryData = NonNullable<Awaited<ReturnType<typeof loadPageHistory>>>;

// Editor labels, except that a content block is 'Text' where it is being read
// rather than inserted. An unknown type is a block this build no longer has.
const blockLabel = (type: string) => (type === 'content' ? 'Text' : BLOCK_META[type as BlockType]?.label ?? type);

export default function HistoryView({ data: { deleted, revisions }, tagPath, slug }: { data: HistoryData; tagPath: string; slug: string }) {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const base = pageBase(tagPath, slug);
  const viewPath = base || '/';
  const restore = useRevisionRestore<string>(restoreViaPost(`/api/wiki${base}/history`), {
    onRestored: () => router.push(viewPath),
  });

  return (
    <div className="stack">
      {base && <Breadcrumbs path={[...tagPath.split('/'), slug].filter(Boolean)} suffix="History" />}
      <div className="spread">
        <h1 className="m-0!">{base ? 'Page' : 'Homepage'} History</h1>
        {/* A deleted page's own address is gone, so Back goes to its category. */}
        <Link href={deleted ? `/${tagPath}` : viewPath}><Button variant="secondary" size="sm"><ArrowLeft size={16} />Back</Button></Link>
      </div>
      {deleted && (
        <p className="text-small" role="status">
          Deleted {formatDay(deleted.at)}
          {deleted.by && <> by {deleted.by.displayName || deleted.by.shortAddress}</>}.
          {isAuthenticated ? ' Restore any revision to bring the page back.' : ' Sign in to restore it.'}
        </p>
      )}
      <RevisionHistory
        revisions={revisions} label={blockLabel} deleted={!!deleted} restore={isAuthenticated ? restore : undefined}
        author={({ author }) => author && (
          <span className="row">
            <UserAvatar seed={author.id} avatarUrl={author.avatarUrl} size="sm" />
            {author.displayName || author.shortAddress}
          </span>
        )}
      />
    </div>
  );
}
