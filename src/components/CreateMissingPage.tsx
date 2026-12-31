// src/components/CreateMissingPage.tsx – the 404's way on for a signed-in reader

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui';
import { useAuth } from '@/hooks';
import { parsePath } from '@/lib/path';

/** Links a missing page's `/edit`, which creates it or, if it was deleted, points at the history that restores it. */
export function CreateMissingPage() {
  const { isAuthenticated } = useAuth();
  const pathname = usePathname();
  if (!isAuthenticated || parsePath(pathname.split('/').filter(Boolean)).type !== 'page') return null;
  return <div className="row justify-center"><Link href={`${pathname}/edit`} prefetch={false}><Button variant="secondary">Create or restore this page</Button></Link></div>;
}
