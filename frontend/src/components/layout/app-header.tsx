'use client';

// Shared sticky top navigation for the dashboard shell.
// White enterprise bar: search field, notification bell, user profile.
// Presentational only — introduces no new workflow, route, or API call.

import { NotificationBell } from './notification-bell';
import { CommandPaletteTrigger } from './command-palette';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useAuthStore } from '@/store/auth.store';
import { LanguageSwitcher } from './language-switcher';
import { DensityControl } from './density-control';
import { labelOf, useT } from '@/i18n';

export function AppHeader() {
  const user = useAuthStore((s) => s.user);
  const { m } = useT();

  return (
    <header className="sticky top-0 z-30 hidden lg:flex h-16 flex-shrink-0 items-center gap-4 border-b border-border bg-card/95 px-6 backdrop-blur supports-[backdrop-filter]:bg-card/80">
      {/* Opens the command palette (Ctrl/Cmd + K). The box that used to sit
          here was an input with no handler and no results — an affordance that
          promised search and did nothing. */}
      <CommandPaletteTrigger className="w-full max-w-md" />

      <div className="ml-auto flex items-center gap-2">
        <DensityControl />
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
