'use client';

import * as React from 'react';
import { AlertTriangle, Info, OctagonAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';

/**
 * ConfirmDialog — replaces `window.confirm` / `window.prompt`.
 *
 * A native dialog cannot be translated, ignores the design system, is styled by
 * the browser rather than the app, blocks the whole page, and cannot say what
 * the consequence of the action is beyond one line of plain text. The audit
 * found 5 of them, each with hardcoded English.
 *
 * `tone="danger"` is for an action that destroys or cannot be undone. The
 * dialog states the consequence; the confirm button names the action rather
 * than saying "OK", so the button alone is unambiguous (design system §8).
 */
export interface ConfirmDialogProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: (value?: string) => void | Promise<void>;
  title: React.ReactNode;
  /** What will happen, and whether it can be undone. */
  description?: React.ReactNode;
  /** Names the action, e.g. "Remove logo" — never "OK". */
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'info';
  busy?: boolean;
  /** Not ready to confirm yet (form incomplete, action refused); cancelling still works. */
  confirmDisabled?: boolean;
  /** Ask for one value, replacing `window.prompt`. */
  prompt?: { label: string; placeholder?: string; required?: boolean; defaultValue?: string };
  children?: React.ReactNode;
}

const ICON = { danger: OctagonAlert, warning: AlertTriangle, info: Info } as const;
const TITLE_CLS = {
  danger: 'text-danger-foreground',
  warning: 'text-warning-foreground',
  info: 'text-foreground',
} as const;

export function ConfirmDialog({
  open,
  onCancel,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = 'warning',
  busy = false,
  confirmDisabled = false,
  prompt,
  children,
}: ConfirmDialogProps) {
  const { m } = useT();
  const [value, setValue] = React.useState(prompt?.defaultValue ?? '');
  React.useEffect(() => {
    if (open) setValue(prompt?.defaultValue ?? '');
  }, [open, prompt?.defaultValue]);

  const Icon = ICON[tone];
  const blocked = busy || confirmDisabled || (prompt?.required && !value.trim());

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (blocked) return;
    void onConfirm(prompt ? value.trim() : undefined);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) onCancel(); }}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle className={cn('flex items-center gap-2', TITLE_CLS[tone])}>
              <Icon className="size-4 shrink-0" aria-hidden /> {title}
            </DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>

          {prompt ? (
            <Field className="mt-3 space-y-1" required={prompt.required}>
              <Label>{prompt.label}</Label>
              {/* eslint-disable-next-line jsx-a11y/no-autofocus -- the dialog's only input */}
              <Input autoFocus value={value} placeholder={prompt.placeholder} onChange={(e) => setValue(e.target.value)} />
            </Field>
          ) : null}
          {children}

          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
              {cancelLabel ?? m.common.actions.cancel}
            </Button>
            <Button
              type="submit"
              variant={tone === 'danger' ? 'destructive' : 'default'}
              disabled={blocked}
            >
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Drives a ConfirmDialog from an async action, so a page replaces
 * `if (!window.confirm(...)) return;` with one hook and one element.
 */
export function useConfirm() {
  const [state, setState] = React.useState<{ open: boolean; busy: boolean; run?: (v?: string) => Promise<void> }>({
    open: false,
    busy: false,
  });

  const ask = React.useCallback((run: (v?: string) => Promise<void> | void) => {
    setState({ open: true, busy: false, run: async (v) => { await run(v); } });
  }, []);

  const cancel = React.useCallback(() => setState({ open: false, busy: false }), []);

  const confirm = React.useCallback(
    async (v?: string) => {
      setState((s) => ({ ...s, busy: true }));
      try {
        await state.run?.(v);
        setState({ open: false, busy: false });
      } catch {
        // The action reports its own failure (toast / banner); keep the dialog
        // open so the user can retry or cancel.
        setState((s) => ({ ...s, busy: false }));
      }
    },
    [state],
  );

  return { open: state.open, busy: state.busy, ask, cancel, confirm };
}
