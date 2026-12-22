'use client';

import Link from 'next/link';
import { FileQuestion } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n';

/** Shown for an unmatched route, in place of the browser's own 404 page. */
export default function NotFound() {
  const { m } = useT();
  const E = m.nav.errorBoundary;
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-center">
      <div className="rounded-full bg-muted p-4">
        <FileQuestion className="size-8 text-muted-foreground" aria-hidden />
      </div>
      <div>
        <h1 className="text-xl font-semibold text-foreground">{E.notFoundTitle}</h1>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">{E.notFoundBody}</p>
      </div>
      <Button render={<Link href="/dashboard" />}>{E.goDashboard}</Button>
    </main>
  );
}
