'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useT } from '@/i18n';
import { breadcrumbTrail } from '@/lib/nav';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
  /** Set false on a top-level page where the trail would only repeat the title. */
  breadcrumbs?: boolean;
}

export function PageHeader({ title, subtitle, icon: Icon, action, breadcrumbs = true }: PageHeaderProps) {
  const pathname = usePathname();
  const { m } = useT();
  // A sub-route such as /planning/project gave no way back up; the trail is
  // derived from the nav model so no page has to pass it.
  const trail = breadcrumbs ? breadcrumbTrail(pathname, m) : [];

  return (
    <div className="mb-5">
      {trail.length > 1 ? (
        <nav aria-label={m.nav.breadcrumb} className="mb-1.5">
          <ol className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
            {trail.map((c, i) => (
              <li key={c.href} className="flex items-center gap-1">
                {i > 0 ? <ChevronRight className="size-3 shrink-0" aria-hidden /> : null}
                {i === trail.length - 1 ? (
                  <span aria-current="page" className="text-foreground-secondary">{c.label}</span>
                ) : (
                  <Link href={c.href} className="-my-1 inline-flex min-h-6 items-center rounded px-1 -mx-1 hover:text-foreground-secondary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    {c.label}
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
    <div className="flex items-start justify-between gap-4">
      <div className="flex items-center gap-3">
        {Icon && (
          <div className="rounded-xl bg-accent p-2.5 ring-1 ring-ring">
            <Icon className="h-5 w-5 text-primary" />
          </div>
        )}
        <div>
          <h1 className="text-2xl font-bold text-foreground">{title}</h1>
          {subtitle && <p className="text-muted-foreground text-sm mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
    </div>
  );
}
