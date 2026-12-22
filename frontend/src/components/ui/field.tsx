'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Field — the accessible wrapper every form control lives in.
 *
 * The audit found 150 of 173 inputs visually labelled but not programmatically
 * associated: screen readers announced "edit text, blank", clicking a label did
 * not focus its control, and voice control could not address it by name
 * (WCAG 1.3.1, 3.3.2, 4.1.2).
 *
 * Rather than hand-threading `id` / `htmlFor` / `aria-describedby` through ~40
 * form files, `Field` generates one id and publishes it on a context. `Label`,
 * `Input`, `Textarea` and `SelectTrigger` each pick up what they need when the
 * prop is not supplied explicitly, so an existing call site becomes accessible
 * by being wrapped — markup and styling are unchanged.
 *
 * An explicit prop always wins, so forms that already wired themselves up
 * correctly (e.g. ProductFormDialog) keep working untouched.
 */
export interface FieldContextValue {
  /** id of the control */
  id: string;
  /** id of the <label>, for aria-labelledby on composite widgets */
  labelId: string;
  /** value for aria-describedby, or undefined */
  describedBy?: string;
  invalid: boolean;
  required: boolean;
}

const FieldContext = React.createContext<FieldContextValue | null>(null);

/** Read the surrounding Field, if any. */
export function useField(): FieldContextValue | null {
  return React.useContext(FieldContext);
}

/**
 * Props a control should spread when it is inside a Field and the caller did
 * not supply its own. Returns `{}` outside a Field.
 */
export function useFieldControl(explicit: {
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: React.AriaAttributes['aria-invalid'];
  'aria-required'?: React.AriaAttributes['aria-required'];
}): Record<string, unknown> {
  const f = useField();
  if (!f) return {};
  const out: Record<string, unknown> = {};
  if (explicit.id === undefined) out.id = f.id;
  if (explicit['aria-describedby'] === undefined && f.describedBy) out['aria-describedby'] = f.describedBy;
  if (explicit['aria-invalid'] === undefined && f.invalid) out['aria-invalid'] = true;
  if (explicit['aria-required'] === undefined && f.required) out['aria-required'] = true;
  return out;
}

export interface FieldProps extends Omit<React.ComponentProps<'div'>, 'children'> {
  /** Help text under the control. Bound to the control via aria-describedby. */
  hint?: React.ReactNode;
  /** Validation message. Replaces the hint, marks the control invalid, announced. */
  error?: React.ReactNode;
  /** Marks the control aria-required. The visible asterisk stays the caller's job. */
  required?: boolean;
  children?: React.ReactNode;
}

/**
 * Wraps a label + control (+ optional hint / error). Renders a plain div, so it
 * is a drop-in replacement for the layout wrapper already in the markup.
 */
export function Field({ hint, error, required = false, className, children, ...rest }: FieldProps) {
  const uid = React.useId();
  const id = `${uid}-control`;
  const labelId = `${uid}-label`;
  const hintId = hint ? `${uid}-hint` : undefined;
  const errorId = error ? `${uid}-error` : undefined;

  const ctx = React.useMemo<FieldContextValue>(
    () => ({
      id,
      labelId,
      // the error, when present, is what the user needs read out
      describedBy: errorId ?? hintId,
      invalid: !!error,
      required,
    }),
    [id, labelId, errorId, hintId, error, required],
  );

  return (
    <FieldContext.Provider value={ctx}>
      <div className={className} {...rest}>
        {children}
        {error ? (
          <p id={errorId} role="alert" className="text-xs leading-snug text-danger-foreground">
            {error}
          </p>
        ) : hint ? (
          <p id={hintId} className="text-xs leading-snug text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
    </FieldContext.Provider>
  );
}

/**
 * Error summary for a form. Design system §3.3: on submit, list every problem
 * and let the user jump to it, rather than disabling the submit button.
 */
export function FieldErrorSummary({
  title,
  errors,
  className,
}: {
  title: string;
  /** field label -> message, in form order */
  errors: { id?: string; label: string; message?: string }[];
  className?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (errors.length) ref.current?.focus();
  }, [errors.length]);

  if (!errors.length) return null;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      className={cn(
        'rounded-lg border border-danger-border bg-danger-subtle px-3 py-2.5 text-sm text-danger-foreground outline-none',
        className,
      )}
    >
      <p className="font-semibold">{title}</p>
      <ul className="mt-1 list-inside list-disc space-y-0.5 text-xs">
        {errors.map((e, i) => (
          <li key={i}>
            {e.id ? (
              <a
                href={`#${e.id}`}
                className="underline underline-offset-2"
                onClick={(ev) => {
                  ev.preventDefault();
                  document.getElementById(e.id!)?.focus();
                }}
              >
                {e.label}
              </a>
            ) : (
              e.label
            )}
            {e.message ? ` — ${e.message}` : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
