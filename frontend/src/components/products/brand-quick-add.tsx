'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { warehouseApi, localizeError} from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getT, useT } from '@/i18n';
import { Field } from '@/components/ui/field';

/**
 * Plan 2.3: create a Brand without leaving the product form. Uses the existing
 * Brand API (POST /warehouse/brands, same roles as Business Partners); a blank
 * code is generated server-side (BR-####).
 */
export function BrandQuickAdd({ onCreated }: { onCreated: (brand: { id: string; code: string; name: string }) => void }) {
  const { m } = useT();
  const F = m.products.form;
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  async function add() {
    setBusy(true);
    try {
      const b = await warehouseApi.createBrand({ code: code.trim() || undefined, name: name.trim() });
      const { m: mm, t } = getT();
      toast.success(t(mm.products.toast.brandCreated, { name: b.name }));
      onCreated(b);
      setOpen(false); setCode(''); setName('');
    } catch (e: any) { toast.error(localizeError(e)); } finally { setBusy(false); }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary">
        <Plus className="w-3.5 h-3.5" /> {F.newBrand}
      </button>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-background p-3 space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-foreground-secondary">{F.newBrand}</p>
        <button type="button" onClick={() => setOpen(false)} className="text-muted-foreground hover:text-foreground-secondary" aria-label={m.common.actions.close}><X className="w-4 h-4" /></button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Field className="space-y-1">
          <Label className="text-xs">{F.brandCode}</Label>
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="BR-####" className="h-8 text-sm" />
          <p className="text-[11px] text-muted-foreground">{F.brandCodeHint}</p>
        </Field>
        <Field className="space-y-1">
          <Label className="text-xs">{F.brandName} *</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} className="h-8 text-sm" />
        </Field>
      </div>
      <div className="flex justify-end">
        <Button type="button" size="sm" className="h-8 bg-primary hover:bg-primary-hover text-white" disabled={busy || !name.trim()} onClick={add}>
          {busy ? m.common.actions.saving : F.addBrand}
        </Button>
      </div>
    </div>
  );
}
