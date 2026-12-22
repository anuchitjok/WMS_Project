'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, Warehouse, ChevronRight, PanelLeftClose } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/auth.store';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import type { UserRole } from '@/types';
import { labelOf, useT, type Messages } from '@/i18n';
import { useModuleVisible, type ModuleKey } from '@/lib/feature-flags';
import { NAV_GROUPS, isActive, type NavItem } from '@/lib/nav';

const COLLAPSE_KEY = 'wms.sidebar.collapsed';

export function Sidebar({ collapsible = true }: { collapsible?: boolean } = {}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, clearAuth } = useAuthStore();
  const { m } = useT();
  // Defaults (hidden) apply until the setting is read, so hidden items never flash in.
  const moduleOn: Record<ModuleKey, boolean> = {
    warranty: useModuleVisible('warranty'),
    mrp: useModuleVisible('mrp'),
    floorPlan2d: useModuleVisible('floorPlan2d'),
  };

  // 40 nav items on a 256px rail is a lot of a 1366px laptop screen. The rail
  // collapses to icons; the choice is remembered.
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    if (typeof window !== 'undefined') setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === '1');
  }, []);
  function toggleCollapsed() {
    setCollapsed((v) => {
      const next = !v;
      try { window.localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0'); } catch { /* private mode */ }
      return next;
    });
  }
  const mini = collapsible && collapsed;

  function handleLogout() {
    clearAuth();
    router.push('/login');
  }

  function canSee(item: NavItem) {
    if (item.module && !moduleOn[item.module]) return false;
    return !item.roles || (user && item.roles.includes(user.role));
  }

  return (
    <aside
      data-collapsed={mini || undefined}
      className={cn(
        'flex h-full flex-col border-r border-border bg-card text-foreground-secondary transition-[width] duration-200',
        mini ? 'w-16' : 'w-64',
      )}
    >
      {/* Logo */}
      <div className={cn('flex items-center gap-3 border-b border-border py-5', mini ? 'justify-center px-2' : 'px-5')}>
        <div className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-xl bg-primary shadow-sm">
          <Warehouse className="h-5 w-5 text-white" />
        </div>
        {mini ? null : (
          <div>
            <p className="text-base font-bold tracking-tight leading-tight text-foreground">HSNT WMS</p>
            <p className="text-xs text-muted-foreground">{m.common.appTagline}</p>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className={cn('flex-1 overflow-y-auto py-4 space-y-5', mini ? 'px-2' : 'px-3')}>
        {NAV_GROUPS.map((g) => {
          const items = g.items.filter(canSee);
          if (items.length === 0) return null;
          return (
            <div key={g.group}>
              {mini ? (
                <div className="mx-2 mb-1.5 border-t border-border" role="presentation" />
              ) : (
                <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{m.nav.groups[g.group]}</p>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  // A child route must keep its parent highlighted: /planning/project
                  // and /outbound/fulfillment/<id> left the sidebar with nothing
                  // marked, so the user lost their place in a 40-item menu.
                  const active = isActive(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      title={mini ? m.nav.items[item.label] : undefined}
                      className={cn(
                        'group relative flex items-center gap-3 rounded-lg py-2 text-sm font-medium transition-colors',
                        mini ? 'justify-center px-2' : 'px-3',
                        active
                          ? 'bg-accent font-semibold text-primary'
                          : 'text-foreground-secondary hover:bg-muted hover:text-foreground',
                      )}
                    >
                      {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-primary" />}
                      <item.icon className={cn('h-4 w-4 flex-shrink-0', active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground-secondary')} />
                      {mini ? (
                        <span className="sr-only">{m.nav.items[item.label]}</span>
                      ) : (
                        <>
                          <span className="min-w-0 flex-1 leading-snug">{m.nav.items[item.label]}</span>
                          {active && <ChevronRight className="h-3 w-3 text-primary" aria-hidden />}
                        </>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* User section */}
      <div className="border-t border-border p-4">
        <div className={cn('mb-3 flex items-center gap-3', mini && 'justify-center')}>
          <Avatar className="h-9 w-9">
            <AvatarFallback className="bg-primary text-white text-xs font-bold">
              {user?.fullName?.slice(0, 2).toUpperCase() ?? 'WM'}
            </AvatarFallback>
          </Avatar>
          {mini ? null : (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">{user?.fullName}</p>
              <p className="truncate text-xs text-muted-foreground">{labelOf(m.nav.roles, user?.role)}</p>
            </div>
          )}
        </div>
        <Button
          variant="ghost"
          size="sm"
          aria-label={mini ? m.nav.signOut : undefined}
          title={mini ? m.nav.signOut : undefined}
          className={cn('w-full text-muted-foreground hover:bg-danger-subtle hover:text-danger-foreground', mini ? 'justify-center px-0' : 'justify-start')}
          onClick={handleLogout}
        >
          <LogOut className={cn('h-4 w-4', !mini && 'mr-2')} />
          {mini ? null : m.nav.signOut}
        </Button>
        {collapsible ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleCollapsed}
            aria-label={mini ? m.nav.expandSidebar : m.nav.collapseSidebar}
            title={mini ? m.nav.expandSidebar : m.nav.collapseSidebar}
            className={cn('mt-1 hidden w-full text-muted-foreground hover:text-foreground lg:flex', mini ? 'justify-center px-0' : 'justify-start')}
          >
            <PanelLeftClose className={cn('h-4 w-4 transition-transform', mini && 'rotate-180', !mini && 'mr-2')} />
            {mini ? null : m.nav.collapseSidebar}
          </Button>
        ) : null}
      </div>
    </aside>
  );
}
