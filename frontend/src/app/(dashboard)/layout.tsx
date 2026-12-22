'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { Menu, X, Warehouse } from 'lucide-react';
import { NotificationBell } from '@/components/layout/notification-bell';
import { useAuthStore } from '@/store/auth.store';
import { Sidebar } from '@/components/layout/sidebar';
import { AppHeader } from '@/components/layout/app-header';
import { CommandPalette } from '@/components/layout/command-palette';
import { DensityControl } from '@/components/layout/density-control';
import { useApplyStoredDensity } from '@/lib/density';
import { cn } from '@/lib/utils';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { useT } from '@/i18n';
import { keyActivate } from '@/lib/a11y';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { m } = useT();
  useApplyStoredDensity();

  // Wait for React's hydration before enforcing the auth guard.
  //
  // The pages are prerendered (output: "export"), so during the hydration render
  // useSyncExternalStore returns the SERVER snapshot to stay consistent with the
  // prerendered HTML — `isAuthenticated` reads false on the first pass even
  // though the store was already rehydrated from localStorage. Redirecting on
  // that stale value is what used to bounce a signed-in user to /login on every
  // refresh and every deep link.
  //
  // Note this is React's hydration, not the store's: zustand's
  // persist.hasHydrated() already returns true on that first render, so gating
  // on it looks correct and does not work. One commit is what we actually need.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => { setHydrated(true); }, []);

  useEffect(() => {
    if (hydrated && !isAuthenticated) {
      try { sessionStorage.setItem('wms_return_to', window.location.pathname + window.location.search); } catch { /* storage blocked */ }
      router.replace('/login');
    }
  }, [hydrated, isAuthenticated, router]);

  // Close the mobile drawer whenever the route changes
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  if (!hydrated) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-green-600" />
        <span className="sr-only">{m.nav.loading}</span>
      </div>
    );
  }
  if (!isAuthenticated) return null;

  return (
    <div className="flex h-screen overflow-hidden bg-background print:block print:h-auto print:overflow-visible print:bg-card">
      {/* WCAG 2.4.1 Bypass Blocks — first focusable element on the page, so a
          keyboard user does not tab through 40 navigation links to reach content. */}
      <a href="#main-content" className="skip-link rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground shadow-sm">
        {m.nav.skipToContent}
      </a>

      {/* Desktop sidebar */}
      <div className="hidden lg:block flex-shrink-0 print:hidden">
        <Sidebar />
      </div>

      {/* Mobile drawer */}
      <div className={cn('fixed inset-0 z-50 lg:hidden print:hidden', mobileOpen ? '' : 'pointer-events-none')}>
        <div
          className={cn('absolute inset-0 bg-foreground/50 transition-opacity', mobileOpen ? 'opacity-100' : 'opacity-0')}
          onClick={() => setMobileOpen(false)}
         role="button" tabIndex={0} onKeyDown={keyActivate}/>
        <div className={cn('absolute left-0 top-0 h-full transition-transform duration-200', mobileOpen ? 'translate-x-0' : '-translate-x-full')}>
          <Sidebar />
        </div>
      </div>

      <div className="flex-1 flex flex-col overflow-hidden print:block print:overflow-visible">
        {/* Mobile top bar */}
        <header className="lg:hidden print:hidden flex items-center gap-3 px-4 h-14 bg-card text-foreground border-b border-border flex-shrink-0">
          <button onClick={() => setMobileOpen((v) => !v)} aria-label={m.nav.toggleMenu} className="p-1 text-foreground-secondary">
            {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
          <div className="grid h-7 w-7 place-items-center rounded-lg bg-primary">
            <Warehouse className="h-4 w-4 text-white" />
          </div>
          <span className="flex-1 font-bold">{m.common.appName}</span>
          <DensityControl compact />
          <LanguageSwitcher compact />
          <NotificationBell />
        </header>

        {/* Desktop sticky header */}
        <div className="print:hidden"><AppHeader /></div>

        <main id="main-content" tabIndex={-1} className="flex-1 overflow-y-auto outline-none print:overflow-visible">{children}</main>

        {/* Ctrl/Cmd + K from anywhere in the shell. */}
        <CommandPalette />

        {/* WCAG 4.1.3 Status Messages — async outcomes are announced here. */}
        <div id="wms-live-region" role="status" aria-live="polite" aria-atomic="true" className="sr-only" />
      </div>
    </div>
  );
}
