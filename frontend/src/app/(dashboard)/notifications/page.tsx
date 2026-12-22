'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck } from 'lucide-react';
import { toast } from 'sonner';
import { notifApi, localizeError} from '@/lib/api';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useT } from '@/i18n';
import { keyActivate } from '@/lib/a11y';

const TYPE_ICONS: Record<string, string> = {
  REQUEST_SUBMITTED: '📋', REQUEST_APPROVED: '✅', REQUEST_REJECTED: '❌',
  PICKING_TASK: '📦', READY_FOR_PICKUP: '🚚', USAGE_REQUIRED: '🔔',
  DOA_DECLARED: '⚠️', RTV_OVERDUE: '⏱', UNUSED_RETURN: '🔁',
  LOW_STOCK: '↓', SLA_OVERDUE: '⏰', GENERAL: '💬',
};

// Notification types that have an obvious "go here to act on it" destination.
const TYPE_ROUTES: Record<string, string> = {
  PICKING_TASK: '/outbound/fulfillment',
};

export default function NotificationsPage() {
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const { m, t, fmt } = useT();
  const N = m.inbox.notifications;

  const load = useCallback(async () => {
    setLoading(true);
    try { setData(await notifApi.list(page, 20)); } finally { setLoading(false); }
  }, [page]);
  useEffect(() => { load(); }, [load]);

  async function readAll() { try { await notifApi.markAllRead(); toast.success(N.allMarked); load(); } catch (e: any) { toast.error(localizeError(e)); } }
  async function read(n: any) {
    await notifApi.markRead(n.id).catch(() => {}); load();
    const dest = TYPE_ROUTES[n.type];
    if (dest) router.push(dest);
  }

  return (
    <div className="p-6 space-y-5 max-w-3xl mx-auto">
      <PageHeader title={N.title} subtitle={N.subtitle} icon={Bell}
        action={data?.unread > 0 ? <Button variant="outline" onClick={readAll}><CheckCheck className="h-4 w-4 mr-2" />{N.markAll}</Button> : undefined}
      />

      <div className="bg-card rounded-xl border border-border shadow-sm divide-y divide-border">
        {loading ? [...Array(6)].map((_, i) => <div key={i} className="p-4"><Skeleton className="h-12" /></div>)
          : !data?.data?.length ? <div className="p-12 text-center text-muted-foreground"><Bell className="h-10 w-10 mx-auto mb-3 opacity-20" /><p>{N.empty}</p></div>
          : data.data.map((n: any) => (
            <div key={n.id} onClick={() => read(n)}
              className={cn('flex gap-4 p-4 hover:bg-muted cursor-pointer transition-colors', !n.isRead && 'bg-accent/30 border-l-4 border-primary')} role="button" tabIndex={0} onKeyDown={keyActivate}>
              <span className="text-xl flex-shrink-0 mt-0.5">{TYPE_ICONS[n.type] ?? '💬'}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <p className={cn('text-sm', !n.isRead ? 'font-semibold text-foreground' : 'text-foreground-secondary')}>{n.title}</p>
                  <p className="text-xs text-muted-foreground whitespace-nowrap flex-shrink-0">{fmt.dateTime(n.createdAt)}</p>
                </div>
                <p className="text-sm text-muted-foreground mt-0.5">{n.message}</p>
                <div className="flex items-center gap-2 mt-1">
                  {n.entityType && <Badge variant="outline" className="text-[10px]">{n.entityType}</Badge>}
                  {TYPE_ROUTES[n.type] && <span className="text-[11px] text-primary font-medium">{N.clickToOpen}</span>}
                </div>
              </div>
              {!n.isRead && <div className="h-2.5 w-2.5 rounded-full bg-primary flex-shrink-0 mt-1.5" />}
            </div>
          ))}
      </div>

      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">{t(m.common.pagination.pageOf, { page: data.page, pages: data.totalPages })}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>{m.common.actions.previous}</Button>
            <Button variant="outline" size="sm" disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)}>{m.common.actions.next}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
