'use client';

// Shared sticky top navigation for the dashboard shell.
// White enterprise bar: search field, notification bell, user profile.
// Presentational only — introduces no new workflow, route, or API call.

import { Search } from 'lucide-react';
import { NotificationBell } from './notification-bell';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useAuthStore } from '@/store/auth.store';
import { LanguageSwitcher } from './language-switcher';
import { labelOf, useT } from '@/i18n';

export function AppHeader() {
  const user = useAuthStore((s) => s.user);
  const { m } = useT();

  return (
    <header className="sticky top-0 z-30 hidden lg:flex h-16 flex-shrink-0 items-center gap-4 border-b border-border bg-card/95 px-6 backdrop-blur supports-[backdrop-filter]:bg-card/80">
      {/* Search */}
      <div className="relative w-full max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          placeholder={m.common.search.placeholder}
          aria-label={m.common.actions.search}
          className="h-10 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-sm text-foreground-secondary placeholder:text-muted-foreground transition-colors outline-none focus-visible:ring-ring focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-ring/20"
        />
      </div>

      <div className="ml-auto flex items-center gap-2">
        <LanguageSwitcher />
        <NotificationBell />

        <div className="mx-1 h-8 w-px bg-border" aria-hidden="true" />

        {/* User profile */}
        <div className="flex items-center gap-3 rounded-xl px-2 py-1.5">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-semibold leading-tight text-foreground">{user?.fullName}</p>
            <p className="text-xs leading-tight text-muted-foreground">{labelOf(m.nav.roles, user?.role)}</p>
          </div>
          <Avatar className="h-9 w-9">
            <AvatarFallback className="bg-primary text-xs font-bold text-white">
              {user?.fullName?.slice(0, 2).toUpperCase() ?? 'WM'}
            </AvatarFallback>
          </Avatar>
        </div>
      </div>
    </header>
  );
}
