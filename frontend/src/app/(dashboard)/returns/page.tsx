'use client';

// Pending Returns — requester-facing read view.
// Shows the requester's items flagged for return that are awaiting warehouse
// inbound verification. Read-only: the warehouse performs verification on
// /warehouse/returns. This page gives requesters visibility into return status.

import { useEffect, useState, useCallback } from 'react';
import { Undo2 } from 'lucide-react';
import { unusedApi } from '@/lib/api';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useT } from '@/i18n';

export default function PendingReturnsPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { m } = useT();
  const RT = m.returns;

  const load = useCallback(async () => {
    setLoading(true);
    try { setRows(await unusedApi.pending()); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <PageHeader title={RT.pending.title} subtitle={RT.pending.subtitle} icon={Undo2} />
      <div className="bg-card rounded-xl border border-border shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="table-head"><tr className="border-b border-border">
            <th className="text-left px-4 py-cell">{RT.col.request}</th>
            <th className="text-left px-4 py-cell">{RT.col.rma}</th>
            <th className="text-left px-4 py-cell">{RT.col.items}</th>
            <th className="text-left px-4 py-cell">{RT.col.returnStatus}</th>
          </tr></thead>
          <tbody className="divide-y divide-border">
            {loading ? [...Array(3)].map((_, i) => <tr key={i}>{[...Array(4)].map((_, j) => <td key={j} className="px-4 py-cell"><Skeleton className="h-4" /></td>)}</tr>)
              : rows.length === 0 ? <tr><td colSpan={4} className="px-4 py-10 text-center text-muted-foreground">{RT.pending.empty}</td></tr>
              : rows.map((r) => (
                <tr key={r.id} className="hover:bg-muted">
                  <td className="px-4 py-cell font-mono text-xs font-semibold text-primary">{r.refNumber}</td>
                  <td className="px-4 py-cell text-foreground-secondary">{r.rmaCaseNumber ?? '—'}</td>
                  <td className="px-4 py-cell text-foreground-secondary">{r.items?.map((it: any) => it.product?.code).join(', ')}</td>
                  <td className="px-4 py-cell">
                    <Badge variant="outline" className="bg-warning-subtle text-warning-foreground border-warning-border">{RT.pending.awaiting}</Badge>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
