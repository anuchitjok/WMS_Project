'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Search, CornerDownLeft } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { NAV_GROUPS, type NavItem } from '@/lib/nav';
import { useAuthStore } from '@/store/auth.store';
import { useModuleVisible, type ModuleKey } from '@/lib/feature-flags';
import type { UserRole } from '@/types';

/**
 * Command palette — Ctrl/Cmd + K.
 *
 * The audit found 54 routes and no search of any kind: the only way to reach a
 * page was to scroll a 40-item sidebar and recognise its label. This gives a
 * keyboard route to any page the user may see, by name, in their own language.
 *
 * It navigates only. It deliberately does not search records — that would need
 * a search endpoint, and the brief forbids changing the API.
 */
export function CommandPalette() {
  const router = useRouter();
  const { m } = useT();
  const { user } = useAuthStore();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [index, setIndex] = React.useState(0);
  const listRef = React.useRef<HTMLUListElement>(null);

  const moduleOn: Record<ModuleKey, boolean> = {
    warranty: useModuleVisible('warranty'),
    mrp: useModuleVisible('mrp'),
    floorPlan2d: useModuleVisible('floorPlan2d'),
  };

  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  React.useEffect(() => {
    if (open) { setQuery(''); setIndex(0); }
  }, [open]);

  // Same visibility rules as the sidebar: role, then module switch.
  const canSee = React.useCallback(
    (item: NavItem) => {
      if (item.module && !moduleOn[item.module]) return false;
      if (!item.roles) return true;
      return !!user && item.roles.includes(user.role as UserRole);
    },
    [user, moduleOn.warranty, moduleOn.mrp, moduleOn.floorPlan2d],
  );

  const entries = React.useMemo(() => {
    const out: { href: string; label: string; group: string; icon: NavItem['icon'] }[] = [];
    for (const g of NAV_GROUPS) {
      for (const item of g.items) {
        if (!canSee(item)) continue;
        out.push({
          href: item.href,
          label: m.nav.items[item.label],
          group: m.nav.groups[g.group],
          icon: item.icon,
        });
      }
    }
    return out;
  }, [canSee, m]);

  const results = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    // Label first, then group, then the path — so typing "rec" finds Goods
    // Receiving before it finds anything merely filed under Warehouse.
    const scored = entries
      .map((e) => {
        const label = e.label.toLowerCase();
        const score = label.startsWith(q) ? 0 : label.includes(q) ? 1 : e.group.toLowerCase().includes(q) ? 2 : e.href.includes(q) ? 3 : -1;
        return { e, score };
      })
      .filter((x) => x.score >= 0)
      .sort((a, b) => a.score - b.score);
    return scored.map((x) => x.e);
  }, [entries, query]);

  React.useEffect(() => { setIndex(0); }, [query]);

  function go(href: string) {
    setOpen(false);
    router.push(href);
  }

  function onInputKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIndex((i) => Math.min(i + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Home') { e.preventDefault(); setIndex(0); }
    else if (e.key === 'End') { e.preventDefault(); setIndex(results.length - 1); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const hit = results[index];
      if (hit) go(hit.href);
    }
  }

  React.useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent showCloseButton={false} className="overflow-hidden p-0 sm:max-w-lg">
        <DialogTitle className="sr-only">{m.nav.commandTitle}</DialogTitle>
        <DialogDescription className="sr-only">{m.nav.commandPlaceholder}</DialogDescription>

        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          {/* eslint-disable-next-line jsx-a11y/no-autofocus -- the palette exists to be typed into */}
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKey}
            placeholder={m.nav.commandPlaceholder}
            aria-label={m.nav.commandPlaceholder}
            aria-controls="command-results"
            aria-activedescendant={results[index] ? `command-opt-${index}` : undefined}
            role="combobox"
            aria-expanded
            className="h-11 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
        </div>

        <ul id="command-results" ref={listRef} role="listbox" aria-label={m.nav.commandTitle} className="max-h-80 overflow-y-auto p-1.5">
          {results.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-muted-foreground">{m.nav.commandEmpty}</li>
          ) : (
            results.map((r, i) => (
              <li key={r.href} id={`command-opt-${i}`} role="option" aria-selected={i === index} data-active={i === index}>
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseEnter={() => setIndex(i)}
                  onClick={() => go(r.href)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm',
                    i === index ? 'bg-accent text-primary' : 'text-foreground-secondary',
                  )}
                >
                  <r.icon className="size-4 shrink-0" />
                  <span className="flex-1 truncate">{r.label}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{r.group}</span>
                  {i === index ? <CornerDownLeft className="size-3.5 shrink-0 text-primary" aria-hidden /> : null}
                </button>
              </li>
            ))
          )}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

/** The affordance that tells people the palette exists. */
export function CommandPaletteTrigger({ className }: { className?: string }) {
  const { m } = useT();
  const [isMac, setIsMac] = React.useState(false);
  React.useEffect(() => { setIsMac(/Mac|iPhone|iPad/.test(navigator.platform)); }, []);
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))}
      aria-label={m.nav.commandOpen}
      className={cn(
        'flex h-control items-center gap-2 rounded-lg border border-border bg-card px-2.5 text-sm text-muted-foreground hover:border-border-strong hover:text-foreground-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      <Search className="size-4 shrink-0" aria-hidden />
      <span className="hidden sm:inline">{m.nav.commandPlaceholder}</span>
      <kbd className="ml-2 hidden rounded border border-border bg-muted px-1.5 py-0.5 font-sans text-xs sm:inline">
        {isMac ? '⌘K' : 'Ctrl K'}
      </kbd>
    </button>
  );
}
