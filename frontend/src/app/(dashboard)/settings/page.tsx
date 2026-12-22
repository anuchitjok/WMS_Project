'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { Settings as SettingsIcon, Archive, Info } from 'lucide-react';
import { toast } from 'sonner';
import { settingsApi, localizeError} from '@/lib/api';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/lib/utils';
import { ModuleSettingsCard, HIDDEN_MODULES_KEY } from '@/components/layout/module-settings-card';
import { ConfirmDialog, useConfirm } from '@/components/ui/confirm-dialog';
import { useT } from '@/i18n';

// What is actually in force, so nobody mistakes a stored value for an active rule.
const STATE_LABEL: Record<string, { text: string; cls: string }> = {
  configured: { text: 'In force', cls: 'bg-accent text-primary border-success-border' },
  disabled: { text: 'Off', cls: 'bg-muted text-foreground-secondary border-border' },
  missing: { text: 'Not set — built-in behaviour', cls: 'bg-background text-muted-foreground border-border' },
  invalid: { text: 'Invalid — ignored', cls: 'bg-danger-subtle text-danger-foreground border-danger-border' },
};

const LINKS: Record<string, { href: string; label: string }> = {
  'approval.workflow': { href: '/approval-rules', label: 'Approval Rules' },
  'notification.template': { href: '/notification-templates', label: 'Notification Templates' },
};

export default function SettingsPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<any>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [archiving, setArchiving] = useState(false);

  const loadPreview = useCallback(async () => {
    try { setPreview(await settingsApi.retentionPreview()); setPreviewError(null); }
    catch (e: any) { setPreview(null); setPreviewError(e.message); }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try { setRows(await settingsApi.list()); setEdits({}); } finally { setLoading(false); }
    loadPreview();
  }, [loadPreview]);
  useEffect(() => { load(); }, [load]);

  async function save(key: string, value: string) {
    try { await settingsApi.update(key, value); toast.success('Setting updated'); load(); }
    catch (e: any) { toast.error(localizeError(e)); }
  }

  const { m, t } = useT();
  const confirmArchive = useConfirm();
  async function archive() {
    if (!preview?.eligible) return;
    setArchiving(true);
    try {
      const r = await settingsApi.retentionArchive();
      toast.success(`${r.moved} entries archived${r.moreRemaining ? ' — more remain, run again' : ''}`);
      loadPreview();
    } catch (e: any) { toast.error(localizeError(e)); throw e; }
    finally { setArchiving(false); }
  }

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <PageHeader title="System Settings" subtitle="Rules the system applies — each card shows whether it is in force" icon={SettingsIcon} />
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-40 rounded-xl" />)}</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {rows.filter((s) => s.key !== HIDDEN_MODULES_KEY).map((s) => {
            const st = STATE_LABEL[s.state] ?? STATE_LABEL.missing;
            const draft = edits[s.key];
            const current = s.state === 'disabled' ? 'disabled' : s.value;
            return (
              <div key={s.key} className="bg-card rounded-xl border border-border shadow-sm p-4 flex flex-col">
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <h3 className="text-sm font-semibold text-foreground">{s.label}</h3>
                  {s.effect === 'enforced'
                    ? <Badge variant="outline" className={`text-xs rounded-full ${st.cls}`}>{st.text}</Badge>
                    : <Badge variant="outline" className="text-xs rounded-full bg-background text-muted-foreground">Info only</Badge>}
                </div>
                {s.description && <p className="text-xs text-muted-foreground mb-2 leading-relaxed">{s.description}</p>}
                {s.problem && <p className="text-xs text-danger-foreground mb-2">Stored value “{s.value}”: {s.problem}</p>}
                <div className="mt-auto">
                  {s.editable ? (
                    <>
                      <div className="flex gap-2">
                        {s.options ? (
                          <select
                            className="h-8 flex-1 rounded-md border border-border bg-card px-2 text-sm"
                            value={draft ?? current ?? ''}
                            onChange={(e) => setEdits((p) => ({ ...p, [s.key]: e.target.value }))}
                          >
                            {!current && <option value="">Choose…</option>}
                            {s.options.map((o: string) => <option key={o} value={o}>{o}</option>)}
                            {s.canDisable && <option value="disabled">disabled</option>}
                          </select>
                        ) : (
                          <Input
                            className="h-8 text-sm"
                            inputMode="numeric"
                            value={draft ?? (s.state === 'disabled' ? '' : s.value ?? '')}
                            placeholder={s.state === 'disabled' ? 'Off' : `${s.min ?? ''}–${s.max ?? ''}`}
                            onChange={(e) => setEdits((p) => ({ ...p, [s.key]: e.target.value }))}
                          />
                        )}
                        <Button size="sm" className="h-8 bg-primary hover:bg-primary-hover text-white" disabled={draft === undefined || draft === current} onClick={() => save(s.key, draft!)}>Save</Button>
                      </div>
                      <div className="flex items-center justify-between mt-1.5">
                        <p className="text-xs text-muted-foreground">{s.accepts}</p>
                        {s.canDisable && !s.options && s.state !== 'disabled' && (
                          <button className="-my-1 inline-flex min-h-6 items-center rounded px-1 -mx-1 text-xs text-muted-foreground hover:text-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => save(s.key, 'disabled')}>Turn off</button>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="flex items-start gap-1.5 text-xs text-muted-foreground bg-background rounded-md px-2.5 py-2">
                      <Info className="h-3.5 w-3.5 mt-px shrink-0" />
                      <span>
                        {s.value && <b className="text-foreground-secondary">{s.value}</b>}{s.value ? ' · ' : ''}{s.accepts}
                        {LINKS[s.key] && <> · <Link className="-my-1 inline-flex min-h-6 items-center rounded px-1 -mx-1 text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={LINKS[s.key].href}>{LINKS[s.key].label}</Link></>}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && <ModuleSettingsCard row={rows.find((s) => s.key === HIDDEN_MODULES_KEY)} onSaved={load} />}

      <div className="bg-card rounded-xl border border-border shadow-sm p-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-start gap-3">
            <Archive className="h-5 w-5 text-muted-foreground mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-foreground">Audit log retention</h3>
              <p className="text-xs text-muted-foreground mt-0.5 max-w-2xl">
                Moves old operational entries to the audit archive. Nothing runs automatically, nothing is deleted, and security entries (logins, users, roles, settings, approvals) always stay in the live log.
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" disabled={!preview?.eligible || archiving} onClick={() => confirmArchive.ask(archive)}>
            {archiving ? 'Archiving…' : 'Archive eligible entries'}
          </Button>
        </div>
        <div className="mt-3 text-sm">
          {previewError ? (
            <p className="text-xs text-muted-foreground">{previewError}</p>
          ) : preview ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div><p className="text-xs uppercase text-muted-foreground">Keep</p><p className="font-medium text-foreground">{preview.retentionDays} days</p></div>
              <div><p className="text-xs uppercase text-muted-foreground">Eligible now</p><p className="font-medium text-foreground">{preview.eligible.toLocaleString()}{preview.oldestEligible ? <span className="text-xs text-muted-foreground"> since {formatDate(preview.oldestEligible)}</span> : null}</p></div>
              <div><p className="text-xs uppercase text-muted-foreground">Protected (kept)</p><p className="font-medium text-foreground">{preview.protectedOlderThanCutoff.toLocaleString()}</p></div>
              <div><p className="text-xs uppercase text-muted-foreground">In archive</p><p className="font-medium text-foreground">{preview.alreadyArchived.toLocaleString()}</p></div>
            </div>
          ) : <Skeleton className="h-10" />}
        </div>
      </div>
      <ConfirmDialog
        open={confirmArchive.open}
        busy={confirmArchive.busy || archiving}
        onCancel={confirmArchive.cancel}
        onConfirm={confirmArchive.confirm}
        tone="warning"
        title={m.common.confirm.archiveAudit.title}
        description={t(m.common.confirm.archiveAudit.body, {
          count: String(preview?.eligible ?? 0),
          days: String(preview?.retentionDays ?? 0),
        })}
        confirmLabel={m.common.confirm.archiveAudit.action}
      />
    </div>
  );
}
