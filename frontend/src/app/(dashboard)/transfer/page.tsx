'use client';

import { useEffect, useState, useCallback } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { transferApi } from '@/lib/api';
import { PageHeader } from '@/components/layout/page-header';
import { RetiredNotice } from '@/components/layout/retired-notice';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/lib/utils';

// Phase 2: Stock Transfer is retired (the API answers 410 for new or completed
// transfers). Existing transfer records stay visible here as history.
export default function TransferPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try { setRows(await transferApi.list()); } catch { setRows([]); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="p-6 space-y-5">
      <PageHeader title="Stock Transfer (history)" subtitle="Past transfers between locations" icon={ArrowLeftRight} />
      <RetiredNotice feature="Stock Transfer" />
      <div className="bg-card rounded-xl border border-border shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-border bg-background">
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">Transfer No.</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">Item</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">From → To</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">Qty</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">Status</th>
            <th className="text-left px-4 py-3 font-medium text-foreground-secondary">Created</th>
          </tr></thead>
          <tbody className="divide-y divide-border">
            {loading ? [...Array(3)].map((_, i) => <tr key={i}>{[...Array(6)].map((_, j) => <td key={j} className="px-4 py-3"><Skeleton className="h-4" /></td>)}</tr>)
              : rows.length === 0 ? <tr><td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">No transfer history</td></tr>
              : rows.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">{t.refNumber}</td>
                  <td className="px-4 py-3 text-foreground-secondary">{t.productLabel}</td>
                  <td className="px-4 py-3 text-xs text-foreground-secondary">{t.fromLocation} → {t.toLocation}</td>
                  <td className="px-4 py-3 font-medium">{t.quantity}</td>
                  <td className="px-4 py-3"><Badge variant="outline" className={t.status === 'COMPLETED' ? 'bg-accent text-primary' : 'bg-muted text-foreground-secondary'}>{t.status}</Badge></td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{t.createdAt ? formatDate(t.createdAt) : '—'}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
