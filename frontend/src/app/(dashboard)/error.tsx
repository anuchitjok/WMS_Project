'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n';

/**
 * Route error boundary.
 *
 * It used to render `error.message` as the body text. A thrown message is
 * written for a developer — "Failed to fetch", "Cannot read properties of
 * undefined" — so the user was shown something they could neither understand
 * nor act on (design system §3.9, §8). The body is now a sentence that says
 * what to do; the raw message stays available behind a disclosure for a
 * screenshot to support.
 */
export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { m } = useT();
  const E = m.nav.errorBoundary;
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    // Surface to console for debugging; in prod this would go to an error tracker
    console.error('Dashboard error boundary:', error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="rounded-full bg-danger-subtle p-4">
        <AlertTriangle className="size-8 text-danger-foreground" aria-hidden />
      </div>
      <div>
        <h2 className="text-xl font-semibold text-foreground">{E.title}</h2>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">{E.fallback}</p>
      </div>
      <div className="flex gap-2">
        <Button onClick={reset}>{m.common.actions.retry}</Button>
        <Button variant="outline" onClick={() => (window.location.href = '/dashboard')}>{E.goDashboard}</Button>
      </div>

      {error.message || error.digest ? (
        <div className="mt-2 w-full max-w-md text-left">
          <button
            type="button"
            onClick={() => setShowDetails((v) => !v)}
            aria-expanded={showDetails}
            className="inline-flex items-center gap-1 rounded-md px-1 text-label text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronDown className={showDetails ? 'size-3.5 rotate-180' : 'size-3.5'} aria-hidden />
            {E.detailsToggle}
          </button>
          {showDetails ? (
            <pre className="mt-1.5 max-h-40 overflow-auto rounded-md border border-border bg-muted p-2 text-xs whitespace-pre-wrap text-foreground-secondary">
              {error.message}
              {error.digest ? `\n\ndigest: ${error.digest}` : ''}
            </pre>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
