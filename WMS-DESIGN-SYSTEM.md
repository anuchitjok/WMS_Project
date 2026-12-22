# HSNT WMS — Design System

**Version:** 1.0 (proposal — not yet implemented)
**Date:** 22 December 2026
**Status:** awaiting approval. No application code has been changed.
**Companion documents:** [`WMS-UIUX-AUDIT.md`](WMS-UIUX-AUDIT.md) · [`WMS-UIUX-IMPROVEMENT-ROADMAP.md`](WMS-UIUX-IMPROVEMENT-ROADMAP.md)

---

## 1. Design principles

These eight principles resolve every disagreement in this document. When two rules conflict,
the earlier principle wins.

1. **The data is the interface.** Chrome, tint, shadow and decoration exist only to separate
   data from other data. If removing an element does not make the data harder to read, remove it.
2. **Hierarchy comes from size, weight and space — colour is the last resort.** A row of
   identically-weighted tinted tiles has no hierarchy. Colour carries *meaning* (status), never
   *importance*.
3. **One way to do each thing.** One table, one button, one status badge, one page header, one
   empty state. A second way to do something is a defect, not a feature.
4. **Light, neutral, calm.** White surfaces on a near-white canvas, hairline borders, a single
   green accent. The interface should be unremarkable after the first hour.
5. **Readable by a 50-year-old on a warehouse tablet.** Minimum 14px for content, minimum 44px
   targets on coarse pointers, AA contrast without exception.
6. **Fast paths for repeat work.** Operators run the same five tasks a hundred times a day.
   Keyboard, scanner input, saved filters and sensible defaults beat prettier screens.
7. **Say what happened, next to where it happened.** Feedback appears at the control that
   caused it and persists until the user has dealt with it.
8. **Presentation only.** Nothing in this system may change an API contract, a DTO, a database
   schema, or a business rule. See §12.

---

## 2. Design tokens

All tokens live in `frontend/src/app/globals.css`. **Application code must never use a raw
Tailwind palette class** (`bg-slate-50`, `text-green-700`, …). It uses the semantic class that
maps to a token (`bg-canvas`, `text-fg-muted`, …).

### 2.1 Colour — neutrals

| Token | Value | Tailwind source | Use | Contrast on `--card` |
|---|---|---|---|---|
| `--background` | `#f8fafc` | slate-50 | App background behind cards | — |
| `--card` | `#ffffff` | white | Cards, tables, dialogs, sidebar | — |
| `--muted` | `#f1f5f9` | slate-100 | Table headers, footers, inert zones | — |
| `--border` | `#e2e8f0` | slate-200 | All hairline borders and dividers | — |
| `--border-strong` | `#cbd5e1` | slate-300 | Input borders, focused separation | — |
| `--foreground` | `#0f172a` | slate-900 | Primary text, data values | **17.9 : 1** ✓ |
| `--foreground-secondary` | `#475569` | slate-600 | Table headers, secondary values | **7.58 : 1** ✓ |
| `--muted-foreground` | `#64748b` | slate-500 | Labels, metadata, hints, placeholders | **4.76 : 1** ✓ |
| `--foreground-disabled` | `#94a3b8` | slate-400 | **Disabled controls only — never content** | 2.56 : 1 ✗ |

> **Rule.** `#94a3b8` (slate-400) fails AA at 2.56:1. It is permitted *only* on disabled
> controls, where WCAG 1.4.3 does not apply. All 554 current content uses move to `--muted-foreground`.
> `slate-300` is removed from the text palette entirely.

> **Implementation note (reconciled after P0–P6).** The names above are the
> ones in the code. An earlier draft of this document proposed a fresh
> vocabulary — `--canvas`, `--surface`, `--fg` — and the implementation did
> not adopt it. The audit's finding was that the tokens already defined in
> `globals.css` were **not used**, not that they were badly named: 5,898 raw
> palette classes sat next to 239 token uses. Renaming the tokens as well
> would have turned a mechanical find-and-replace into a rename of every
> token's call site for no gain, and would have left this project's CSS
> disagreeing with every shadcn component the team may add later. So the
> existing shadcn semantic names were kept and only the genuinely missing
> tokens were added: `--foreground-secondary`, `--border-strong`,
> `--destructive-foreground`, `--chart-6`, the four status tones with their
> `-foreground` / `-subtle` / `-border` variants, the density measurements and
> the motion durations. `--foreground-disabled` is the one name above that is
> **not** in `globals.css`: disabled text uses `--muted-foreground` at reduced
> opacity through the component variants, so no separate token was needed.

### 2.2 Colour — brand and action

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--primary` | `#15803d` (green-700) | Primary button fill, active nav, links, focus ring | white on it = **5.02 : 1** ✓ |
| `--primary-hover` | `#166534` (green-800) | Primary hover / pressed | — |
| `--primary-fg` | `#ffffff` | Text on `--primary` | 5.02 : 1 ✓ |
| `--primary-subtle` | `#f0fdf4` (green-50) | Active nav background, selected row | — |
| `--primary-subtle-fg` | `#15803d` | Text on `--primary-subtle` | **4.79 : 1** ✓ |
| `--primary-border` | `#bbf7d0` (green-200) | Border of subtle surfaces | — |
| `--ring` | `#15803d` | Focus ring | 5.02 : 1 ✓ |

> **The single most important change in this document.** The current `--primary: #16a34a`
> (green-600) gives white text **3.30 : 1** and fails WCAG AA on every primary button in the
> application. Green-700 at **5.02 : 1** passes, is already in the file as `--primary-hover`,
> and is visually the same brand. See audit F-02.

### 2.3 Colour — status

One ramp per meaning. **These are the only status colours in the system.** Purple, violet,
indigo, teal, cyan, sky, rose, orange, yellow and emerald are removed from application code.

| Meaning | Solid | On-solid | Subtle bg | Subtle fg | Border | Subtle contrast |
|---|---|---|---|---|---|---|
| **Success / available / approved** | `#15803d` green-700 | `#fff` | `#f0fdf4` | `#15803d` | `#bbf7d0` | **4.79 : 1** ✓ |
| **Warning / pending / low stock** | `#b45309` amber-700 | `#fff` | `#fffbeb` | `#92400e` amber-800 | `#fde68a` | **6.84 : 1** ✓ |
| **Danger / blocked / DOA / scrap** | `#dc2626` red-600 | `#fff` | `#fef2f2` | `#b91c1c` red-700 | `#fecaca` | **5.91 : 1** ✓ |
| **Info / in progress / reserved** | `#1d4ed8` blue-700 | `#fff` | `#eff6ff` | `#1d4ed8` | `#bfdbfe` | **6.16 : 1** ✓ |
| **Neutral / inactive / draft** | `#475569` slate-600 | `#fff` | `#f1f5f9` | `#334155` slate-700 | `#e2e8f0` | 9.45 : 1 ✓ |

White on `--danger` `#dc2626` = **4.83 : 1** ✓ (the current destructive token already passes
and is kept).

### 2.4 Status → colour mapping (single source of truth)

This table replaces the 26 local colour maps found in the audit (F-13). It lives in **one**
module, `lib/status.ts`, and is the only place a business status is translated to a visual.

| Domain | Status | Tone |
|---|---|---|
| **Stock** | `AVAILABLE` | success |
| | `RESERVED`, `PICKING` | info |
| | `QUARANTINE`, `RTV_PENDING` | warning |
| | `DAMAGED`, `DOA` | danger |
| | `SHIPPED` | neutral |
| **Product** | `ACTIVE` | success |
| | `INACTIVE` | neutral |
| | `DISCONTINUED` | danger |
| **Request** | `DRAFT` | neutral |
| | `PENDING_APPROVAL`, `PARTIALLY_FULFILLED` | warning |
| | `APPROVED`, `ALLOCATED`, `IN_PROGRESS` | info |
| | `COMPLETED`, `HANDED_OVER` | success |
| | `REJECTED`, `CANCELLED` | danger |
| **Receiving** | `PENDING`, `AWAITING_INSPECTION` | warning |
| | `INSPECTING`, `PARTIAL` | info |
| | `ACCEPTED`, `PUT_AWAY` | success |
| | `REJECTED`, `REVERSED` | danger |
| **Location** | `AVAILABLE` / empty | success |
| | `OCCUPIED` | info |
| | `BLOCKED`, `MAINTENANCE` | danger |
| | `QUARANTINE` | warning |

> **The status strings are the ones the API already returns.** This table maps existing values
> to colours; it does not rename, add or remove any status. No API or schema impact.

### 2.5 Colour — charts

Categorical series must differ in **hue**, not lightness. The current ramp (five tints of one
green) is a sequential scale misused as a categorical one (audit F-21).

| Token | Value | Hue |
|---|---|---|
| `--chart-1` | `#15803d` | green |
| `--chart-2` | `#1d4ed8` | blue |
| `--chart-3` | `#b45309` | amber |
| `--chart-4` | `#7e22ce` | purple |
| `--chart-5` | `#0e7490` | teal |
| `--chart-6` | `#be123c` | rose |

Rules:
- Every series mark carries a **direct label or a legend swatch of the same shape as the mark**.
- Never encode a value by colour alone — pair with a label, a pattern or an ordered position
  (WCAG 1.4.1).
- Sequential data (occupancy %, age buckets) uses a single-hue ramp from `--primary-subtle` to
  `--primary`.
- Diverging data (variance ±) uses danger → neutral → success.
- All numeric axis labels and data labels use `tabular-nums`.

### 2.6 Spacing

A 4px base with a **restricted** scale. Seven steps. Nothing else is permitted.

| Token | px | Tailwind | Use |
|---|---|---|---|
| `space-1` | 4 | `gap-1`, `p-1` | Icon-to-label, badge internals |
| `space-2` | 8 | `gap-2`, `p-2` | Dense table cell padding, button internals |
| `space-3` | 12 | `gap-3`, `p-3` | Default table cell padding, form field gap |
| `space-4` | 16 | `gap-4`, `p-4` | Card padding, section gap |
| `space-6` | 24 | `gap-6`, `p-6` | Page gutter (desktop), card-to-card |
| `space-8` | 32 | `gap-8`, `p-8` | Major section separation |
| `space-12` | 48 | `p-12` | Empty-state and error-page vertical padding |

**Removed:** `p-5`, `py-2.5`, `py-1.5`, `px-5`, `gap-0.5`, `space-y-0.5` and all other
half-steps found in the audit.

**Page gutter is one rule, everywhere:**

```tsx
<div className="p-4 sm:p-6">   {/* 16px on mobile, 24px from 640px up */}
```

This replaces the seven different gutters found across 54 pages (audit F-15).

### 2.7 Typography

System font stack only — no web fonts, no downloads. The existing Thai/Chinese stacks in
`globals.css:57-59` and `:149-161` are **kept exactly as they are**; they are the best part of
the current implementation.

| Role | Size | Weight | Line height | Tailwind | Use |
|---|---|---|---|---|---|
| **Page title** | 24px | 600 | 1.25 | `text-2xl font-semibold` | One `<h1>` per page |
| **Section title** | 18px | 600 | 1.33 | `text-lg font-semibold` | Card and panel headings |
| **Subsection** | 16px | 600 | 1.4 | `text-base font-semibold` | Dialog titles, form groups |
| **Body / data** | 14px | 400 | 1.5 | `text-sm` | **Default for all content, including table cells** |
| **Body strong** | 14px | 600 | 1.5 | `text-sm font-semibold` | Emphasised value in a cell |
| **Label** | 13px | 500 | 1.4 | `text-[13px] font-medium` | Form labels |
| **Caption / meta** | 12px | 400 | 1.4 | `text-xs` | Timestamps, hints, badge text, units |
| **Table header** | 12px | 600 | 1.4, `tracking-wide`, uppercase | `text-xs font-semibold uppercase` | `<th>` only |
| **Numeric** | inherits | — | — | add `tabular-nums` | **Every number in a table or KPI** |

**Banned outright:** `text-[9px]`, `text-[10px]`, `text-[11px]`, `text-[15px]`, and every other
arbitrary size. The audit found 252 uses of 9–11px text; all move up to 12px or 14px.

> **An honest note on the 16px rule.** The `web-typography` rubric requires 16px body text for a
> full pass. A 14px body is a deliberate exception for this product: a WMS table shows 12–18
> columns of operational data, and 16px cells would force horizontal scrolling on the 1366px
> laptops in use. The answer is §2.9: a **density setting** whose *Comfortable* mode raises body
> text to 16px and row height to 48px, so operators who need it get it. The default is 14px —
> which is still a two-step improvement on today's dominant 12px.

### 2.8 Radius, border, elevation

| Token | Value | Use |
|---|---|---|
| `--radius-sm` | 6px | Badges, chips, small inputs |
| `--radius` | 8px | Buttons, inputs, selects — **default** |
| `--radius-lg` | 12px | Cards, panels, dialogs |
| `--radius-full` | 9999px | Status pills, avatars |

Current `--radius: 0.75rem` (12px) with six multiplied derivatives is reduced to four fixed
values. 12px on an 8px-tall chip looks soft and unprofessional; 8px is the enterprise default.

**Elevation — three levels only:**

| Level | Shadow | Use |
|---|---|---|
| 0 | none, `border` only | Tables, inline panels, list rows — **the default** |
| 1 | `0 1px 2px 0 rgb(15 23 42 / 0.06)` | Cards, sticky headers |
| 2 | `0 8px 24px -4px rgb(15 23 42 / 0.12)` | Dialogs, dropdowns, popovers |

A border and a background change carry structure. Shadow is reserved for things that genuinely
float above the page.

### 2.9 Density

A user-level setting stored with the existing UI preferences, applied as a `data-density`
attribute on `<html>`. This is how both audiences are served without two codebases.

| Mode | Table row | Control height | Body text | Audience |
|---|---|---|---|---|
| **Compact** | 32px | 32px | 13px | Desk users on large monitors scanning long lists |
| **Default** | 40px | 36px | 14px | Everyone, initially |
| **Comfortable** | 48px | 44px | 16px | Tablet and floor use, gloves, accessibility |

On a coarse pointer, Comfortable is the automatic default:

```css
@media (pointer: coarse) { :root { --control-h: 44px; --row-h: 48px; } }
```

### 2.10 Motion

| Token | Value | Use |
|---|---|---|
| `--motion-fast` | 120ms `ease-out` | Hover, focus, colour change |
| `--motion` | 200ms `ease-out` | Dialogs, drawers, expand/collapse |
| `--motion-slow` | 320ms `ease-out` | Page-level transitions |

Every animation must be wrapped:

```css
@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
```

No animation above 320ms. No decorative motion. Motion exists to explain where something came
from.

---

## 3. Component specifications

### 3.1 Button

| Variant | Fill | Text | Border | Use |
|---|---|---|---|---|
| `primary` | `--primary` | `--primary-fg` | none | **One per view.** The main action. |
| `secondary` | `--card` | `--foreground` | `--border-strong` | Supporting actions |
| `ghost` | transparent | `--foreground-secondary` | none | Toolbar and row actions |
| `danger` | `--danger` | white | none | Destructive, confirmed |
| `danger-ghost` | transparent | `--danger-fg` | none | Destructive in a row, before confirmation |
| `link` | — | `--primary` | — | Inline navigation |

**Sizes** — three, not eight:

| Size | Height | Padding | Text | Use |
|---|---|---|---|---|
| `sm` | 32px | 12px | 13px | Table row actions, toolbars |
| `md` | 36px | 16px | 14px | **Default** |
| `lg` | 44px | 20px | 16px | Primary action in a dialog footer; **all floor-operation pages** |

`xs` (24px) and `icon-xs` are **removed**. Icon-only buttons are 36×36 minimum, 44×44 on coarse
pointers, and always carry an `aria-label`.

**Rules**
- A `<Button>` is never given a `className` containing a colour. The 148 instances found in the
  audit are defects.
- Every button that triggers an async action has a busy state: spinner replaces the leading
  icon, label changes to the present participle ("Saving…"), button stays the same width.
- Destructive actions use `danger-ghost` in a row and `danger` only after an explicit confirm
  step. `refactoring-ui`: a muted secondary beats screaming red for routine destructive actions.

### 3.2 Input, Select, Textarea

```
Label (13px / 500 / --foreground)            ← always <Label htmlFor>
┌──────────────────────────────┐
│ Value (14px / --foreground)          │     ← height per density; border --border-strong
└──────────────────────────────┘
Hint (12px / --muted-foreground)             ← bound via aria-describedby
Error (12px / --danger-fg) ⚠         ← replaces hint; aria-invalid="true"
```

**Mandatory for every field, without exception:**

```tsx
<Label htmlFor="gr-po">{F.poNumber}</Label>
<Input
  id="gr-po"
  aria-describedby={error ? "gr-po-err" : "gr-po-hint"}
  aria-invalid={!!error || undefined}
/>
<p id="gr-po-hint" className="text-xs text-fg-muted">{F.poHint}</p>
{error && <p id="gr-po-err" role="alert" className="text-xs text-danger-fg">{error}</p>}
```

This closes audit F-05 (150 unlabelled inputs) and F-09/F-10 (errors not attached to fields).

- Required fields are marked with a visible `*` **and** `aria-required="true"`.
- `font-size` on mobile stays ≥16px to prevent iOS zoom (the current `text-base md:text-sm`
  pattern is correct and is kept).
- Scanner-fed inputs get `inputMode`, `autoComplete="off"`, `autoCapitalize="off"` and submit on
  Enter.

### 3.3 Form validation

Replaces the disabled-submit pattern (audit F-10).

| Stage | Behaviour |
|---|---|
| While typing | **No validation.** Never show an error for a field the user has not finished. |
| On blur | Validate that field only. Show inline error if invalid. |
| On submit | Submit is **always enabled**. Validate all; mark every invalid field; render a summary at the top of the form listing each error as a link to its field; move focus to the first invalid field. |
| Server rejection | Map the API error to the field where possible and show it inline; otherwise show it in the form-level summary. **Never only a toast.** |
| Success | Close the dialog or navigate; confirm with a toast. |

### 3.4 Data table

**One component.** `components/ui/data-table.tsx`, built on `@tanstack/react-table` — already a
dependency, currently imported by zero files (audit F-06).

```
┌─ Toolbar ────────────────────────────────────────────────────┐
│ [search]  [filter ▾] [filter ▾]   N results   [⚙ cols] [↓]  │
├─ Header (sticky, --muted, 12px/600/uppercase) ──────┤
│ □ │ CODE ⇅ │ DESCRIPTION ⇅ │ QTY ⇅ │ STATUS │       │
├──────────────────────────────────────────────────────────────┤
│ □ │ rows: 40px, hover --background, selected --primary-subtle    │
├─ Footer ─────────────────────────────────────────────────────┤
│ 1–50 of 1,284          [‹] 1 2 3 … 26 [›]    50 per page ▾  │
└──────────────────────────────────────────────────────────────┘
```

| Property | Specification |
|---|---|
| Header | `sticky top-0 z-10`, `--muted`, 12px/600/uppercase/`tracking-wide`, `--foreground-secondary` — **always sticky, on every table** |
| Row height | per density (32 / 40 / 48px) |
| Cell padding | `px-3 py-2` at Default density; one rule, not twenty |
| Row hover | `--background`; selected row `--primary-subtle` |
| Numeric columns | right-aligned, `tabular-nums` |
| Sort | every sortable column header is a `<button>` with an `aria-sort` attribute and a visible chevron |
| Selection | a single checkbox model with a header "select all on page" |
| Pagination | **mandatory above 50 rows**; server-side where the API supports `skip`/`take` |
| Empty | the shared `EmptyState`, spanning all columns |
| Loading | 5 skeleton rows of the correct column widths — never a centred spinner |
| Error | an inline row with the message and a Retry button |
| Mobile | below `md`, the table becomes a stacked card list showing the 3–4 primary columns; horizontal scroll is the fallback, not the strategy |
| Density | reads the global density setting |

**Column priority** — every column declares one, and narrow viewports drop from the bottom:

| Priority | Meaning | Example |
|---|---|---|
| 1 | Identity — never hidden | SKU, Request No., Location |
| 2 | The decision value | Qty, Status, Due date |
| 3 | Context | Warehouse, Brand, Requester |
| 4 | Detail — hidden by default, available in the column menu | Created at, Updated by, Vendor part no. |

### 3.5 Status badge

One component, `<StatusBadge domain="stock" value={row.status} />`, reading §2.4.

| Property | Specification |
|---|---|
| Shape | pill, `--radius-full`, 22px tall, `px-2` |
| Text | 12px / 600 |
| Colour | subtle background + subtle foreground from the tone (never solid, never a tint of the row) |
| Dot | a 6px solid dot in the tone's solid colour, left of the label — carries the meaning when colour alone cannot (WCAG 1.4.1) |
| Label | always from the i18n catalogue — never a raw enum value |

### 3.6 KPI tile

Replaces `StatTile` and the twelve-tile row (audit F-20).

| Property | Specification |
|---|---|
| Surface | `--card`, `--border`, elevation 1. **No tinted background, ever.** |
| Label | 12px / 500 / `--muted-foreground`, above the value |
| Value | 24px / 600 / `--foreground`, `tabular-nums` |
| Delta | 12px, success or danger foreground, with an arrow glyph |
| Icon | 16px, `--muted-foreground`; decorative, `aria-hidden` |
| Alert state | when a value needs attention, the **value** turns `--danger-fg` or `--warning-fg` and a 3px left border in that tone appears. The surface stays white. |
| Interaction | the whole tile is a link to the filtered list that explains the number |

**Maximum six tiles per row group.** Where more metrics exist, the top 4–6 become tiles and the
rest move into a "Details" disclosure or the page's own filters. The products page's twelve
tiles become: Total SKU · Active · Low stock · On hold · DOA · RTV pending — the rest become
filter chips on the table, where they are more useful anyway.

### 3.7 Page header

One component for all 54 pages. Extends the existing `PageHeader`.

```
Warehouse  ›  Goods Receiving                      ← breadcrumb, 12px, --muted-foreground
Goods Receiving                        [⟳] [+ New Receipt]
Record inbound stock and run inspection            ← 14px, --muted-foreground
────────────────────────────────────────────────────────────
```

| Element | Specification |
|---|---|
| Breadcrumb | required on every page below the top level; last item is plain text, not a link |
| Title | the page's single `<h1>`, 24px/600 |
| Subtitle | 14px `--muted-foreground`, one line, optional |
| Actions | at most **one** `primary` button; everything else `secondary` or in an overflow menu |
| Icon | **removed.** The tinted green icon chip adds no information and competes with the title. |

### 3.8 Dialog

| Property | Specification |
|---|---|
| Scrim | `rgb(15 23 42 / 0.4)` — the current `bg-black/10` is too faint to separate the modal |
| Surface | `--card`, `--radius-lg`, elevation 2 |
| Width | `sm` 420px · `md` 640px · `lg` 880px · `full` for workspace dialogs. One of four. |
| Header | title (16px/600), optional description bound via `aria-describedby`, close button 36×36 with a **translated** label |
| Footer | `--muted`, actions right-aligned, primary last; stacks full-width below `sm` |
| Focus | trapped; returns to the trigger on close |
| Escape | closes, through the discard guard when the form is dirty |
| Scroll | body scrolls, header and footer stay fixed |

**Confirmation dialogs** replace all four `window.confirm()` calls (audit F-11):

```tsx
<ConfirmDialog
  tone="danger"
  title={m.x.confirmTitle}
  body={m.x.confirmBody}        // what will happen, and whether it can be undone
  confirmLabel={m.x.confirmCta} // a verb: "Remove logo", not "OK"
  onConfirm={…}
/>
```

For irreversible bulk operations (scrap, audit archive, reverse receipt), the confirm button
stays disabled until the user types the record's code — the only acceptable use of a disabled
button in this system.

### 3.9 Feedback — the four channels

Replaces the single 408-toast channel (audit F-09).

| Channel | Use | Persistence | Accessibility |
|---|---|---|---|
| **Inline field error** | A field is invalid | Until fixed | `aria-invalid` + `aria-describedby` + `role="alert"` |
| **Inline banner** | The page or a section failed; a partial result; a warning about the data on screen | Until dismissed or resolved | `role="status"` (info) / `role="alert"` (error) |
| **Toast** | A completed action with no further consequence — "Saved", "Copied" | 4s, auto-dismiss | polite live region |
| **Result panel** | A bulk operation finished — import, export, batch putaway | Until the user leaves | focus moved to it |

**Rule: an error the user must act on never uses a toast alone.** Import results, save failures
and reversal failures get a banner or a result panel.

### 3.10 Empty, loading and error states

Each has one component, used everywhere.

| State | Specification |
|---|---|
| **Empty — no data yet** | Icon 32px `--muted-foreground`, title 14px/600 `--foreground`, one explanatory line 13px `--muted-foreground`, and **a primary action** ("Create the first product"). |
| **Empty — no results for a filter** | Different copy, and the action is "Clear filters", not "Create". These are not the same state and must not share wording. |
| **Loading** | Shaped skeletons matching the real layout. Never a centred spinner for initial load. A spinner is only for an in-place refresh of something already on screen. |
| **Error** | Icon, a human sentence, a Retry button, and a secondary escape route. **Never render the raw exception message** — the current `(dashboard)/error.tsx:24` does, which can leak internal API phrasing. Log the detail; show the user a mapped message. |
| **Partial failure** | The dashboard's existing pattern (data shown + an amber banner naming what failed + Retry) is correct and is generalised to every page that loads more than one resource. |

Route-level `loading.tsx` is added to the `(dashboard)` group so navigation never shows a blank
frame, and a `not-found.tsx` keeps unknown URLs inside the app shell.

---

## 4. Navigation & information architecture

### 4.1 Structure

The seven current groups are reorganised into five, ordered by how often an operator touches
them. **No route is removed, renamed or re-pathed** — this is grouping and labelling only.

| Group | Contains | Rationale |
|---|---|---|
| **Overview** | Dashboard · Work Queue · Reports | Where a shift starts |
| **Operations** | Receiving · Putaway · Containers · Inventory · Relocation · Approvals · Fulfilment · Handover · Returns · Warehouse Layout | The physical flow, in order |
| **Requests** | My Requests · Issued Items · Pending Returns · DOA · RTV · Scrap | Everything a requester or RMA officer does |
| **Planning** | Project Planning · Material Planning · Warranty | Forward-looking modules |
| **Administration** | Master data (Products, Partners, Warehouses, Users, Roles) · Configuration (Settings, Company, Lists & Codes, Approval Rules, Notification Templates, Postal Codes) · Tools (Import/Export, Audit Trail, Notifications) | Two sub-sections: daily master data vs. set-once configuration |

### 4.2 Sidebar behaviour

| Requirement | Specification |
|---|---|
| **Active state** | `pathname === href \|\| pathname.startsWith(href + '/')`. This one-line change fixes the four pages that currently leave the sidebar unanchored (audit F-12). |
| **Sub-navigation** | A group with children expands in place; the parent stays highlighted. `/planning/project`, `/planning/summary`, `/planning/templates` and `/warehouse-layout/smart-3d` become reachable from the sidebar. |
| **Collapse** | Collapsible to a 64px icon rail with tooltips, state persisted. Recovers 192px on a 1366px laptop. |
| **Search** | A filter above the list for installations with 40 items. |
| **Width** | 256px expanded, 64px collapsed. |

### 4.3 Breadcrumbs

Every page below the top level renders `Group › Page`, or `Group › Parent › Page` for nested
routes, derived from the same navigation definition that builds the sidebar — so they cannot
drift apart.

### 4.4 Global search

The header search box currently does nothing (audit F-04). It must either work or go.
Specification if kept:

| Property | Specification |
|---|---|
| Trigger | click, `/`, or `Ctrl/Cmd+K` |
| Scope | SKU / part number · serial · request number · GR number · location code · RMA number |
| Behaviour | a command palette: typed text matches across entity types, results grouped by type, Enter navigates to the record |
| Backend | uses existing endpoints only; if no cross-entity search endpoint exists, the palette starts as a **navigation** palette (jump to any page by name) — which is useful, honest, and needs no API change |
| Empty state | names what is searchable, so the user learns the scope |

---

## 5. Layout

### 5.1 Shell

```
┌─ Sidebar 256px ─┬─ Header 56px ──────────────────────────────┐
│ (collapsible    │ [search]            [lang] [bell] [user]   │
│  to 64px)       ├────────────────────────────────────────────┤
│                 │ <main> — scrolls independently             │
│                 │   breadcrumb · h1 · actions                │
│                 │   p-4 sm:p-6                               │
└─────────────────┴────────────────────────────────────────────┘
```

A **skip link** (`Skip to content`) is the first focusable element on the page, visually hidden
until focused (WCAG 2.4.1 — currently absent).

### 5.2 Breakpoints

| Name | Width | Layout |
|---|---|---|
| `base` | <640px | Single column; sidebar is a drawer; tables become card lists; gutter 16px |
| `sm` | ≥640px | Gutter 24px; two-column KPI grid |
| `md` | ≥768px | Tables render as tables (priority 1–2 columns) |
| `lg` | ≥1024px | Sidebar is permanent; priority 1–3 columns |
| `xl` | ≥1280px | 12-column content grid; all columns; side-by-side panels |

### 5.3 Content grid

12 columns, 24px gutter, above `xl`. Standard splits: 12 (full) · 8+4 (primary + context) ·
7+5 (chart + list) · 6+6 (comparison) · 3×4 (card grid).

### 5.4 Responsive rules

- **Every page declares its responsive behaviour.** The 23 pages with no breakpoint classes
  (audit F-15) are not "desktop-only" — they are unspecified.
- **Floor-operation pages — Receiving, Putaway, Containers, Relocation, Handover, Scanner —
  are designed mobile-first** and must be usable one-handed at 375px, in Comfortable density.
- Horizontal scroll is never the primary mobile strategy for a table (§3.4).
- The layout must survive 200% browser zoom without loss of content or function (WCAG 1.4.4):
  no fixed-height interactive controls, no `min-w-[…px]` on a container that holds text.

---

## 6. Accessibility requirements

**Target: WCAG 2.2 Level AA.** Every item below is currently failing or partially failing
(audit §6.6) and is a release gate, not an aspiration.

| # | Requirement | Criterion |
|---|---|---|
| A1 | All text meets 4.5:1; large text and UI boundaries meet 3:1 | 1.4.3, 1.4.11 |
| A2 | Every input has a programmatically associated label | 1.3.1, 3.3.2 |
| A3 | Errors are identified in text, at the field, and described | 3.3.1, 3.3.3 |
| A4 | Everything operable by mouse is operable by keyboard, in a logical order | 2.1.1, 2.4.3 |
| A5 | Focus is always visible, `focus-visible`, 2px ring at 3:1 | 2.4.7, 2.4.11 |
| A6 | A skip link bypasses the 40-item navigation | 2.4.1 |
| A7 | Interactive targets ≥24×24px, ≥44×44px on coarse pointers | 2.5.8 |
| A8 | Status changes announced via a live region | 4.1.3 |
| A9 | One `<h1>` per page, headings in order, no levels skipped | 1.3.1, 2.4.6 |
| A10 | Meaning never conveyed by colour alone — status badges carry a dot and a word | 1.4.1 |
| A11 | ARIA patterns are implemented completely or not used at all (if `role="tab"`, then arrow keys) | 4.1.2 |
| A12 | Content reflows at 320px and at 200% zoom without horizontal scrolling of the page | 1.4.4, 1.4.10 |
| A13 | `prefers-reduced-motion` honoured | 2.3.3 |

**Verification** is by `eslint-plugin-jsx-a11y` in CI (lint-only, no runtime dependency) plus a
manual keyboard-and-zoom pass per page in the per-phase acceptance checks.

---

## 7. Internationalisation rules

The existing i18n architecture is kept. Three rules are added, all of which the audit found
violated:

1. **No user-visible string is hardcoded.** This includes `placeholder`, `aria-label`, `title`,
   `window.confirm()` text, and the `"Close"` label in `dialog.tsx`. The audit found ~185.
   Format examples (`"PO-2026-001"`, `"A-01-01"`) are exempt and should be marked as such.
2. **Layouts absorb a 1.4× text expansion.** Thai and German-length strings must not clip
   buttons or table headers. No fixed-width labels; `truncate` only where a tooltip gives the
   full value.
3. **The script-aware font and leading rules in `globals.css` are untouchable.** Any new
   `tracking-*` or `leading-tight` class must be checked against the `html:lang(th)` overrides.

---

## 8. Content and labelling

From `ux-heuristics` (Krug) — clear beats clever:

| Rule | Bad | Good |
|---|---|---|
| Name the object, not the system | "Lists & Codes" | "Reference Lists" |
| Buttons are verbs with objects | "OK", "Submit" | "Create receipt", "Approve request" |
| Errors say what to do | "Validation failed" | "Quantity must be 1 or more" |
| Empty states say what happens next | "No data" | "No receipts yet. Create one to record inbound stock." |
| Units are always shown | `25` | `25 PCS` |
| Dates follow the user's locale | `31/12/2024` hardcoded | `fmt.date()` from the i18n layer |

---

## 9. Implementation conventions

```
frontend/src/
├─ app/globals.css              ← all tokens; the only place colours are defined
├─ lib/
│  ├─ status.ts                 ← NEW: the single status → tone map (§2.4)
│  └─ density.ts                ← NEW: density setting
└─ components/ui/
   ├─ button.tsx                ← 6 variants, 3 sizes
   ├─ input.tsx / select / textarea
   ├─ field.tsx                 ← NEW: Label + control + hint + error, wired for a11y
   ├─ data-table.tsx            ← NEW: the one table (§3.4)
   ├─ status-badge.tsx          ← NEW: replaces 26 local maps
   ├─ kpi-tile.tsx              ← replaces stat-tile
   ├─ page-header.tsx           ← + breadcrumbs
   ├─ confirm-dialog.tsx        ← NEW: replaces window.confirm
   ├─ banner.tsx                ← NEW: persistent inline feedback
   └─ states/{empty,loading,error}.tsx
```

**Enforcement.** Without a lint rule the codebase drifts back within a quarter. Add to
`eslint.config.mjs` (lint-time only — no new runtime dependency):

```js
// Ban raw palette classes in application code; components/ui/ is exempt.
'no-restricted-syntax': ['error', {
  selector: "Literal[value=/\\b(bg|text|border|ring|divide)-(slate|gray|green|emerald|" +
            "red|rose|amber|orange|yellow|blue|sky|indigo|violet|purple|teal|cyan)-[0-9]{2,3}\\b/]",
  message: 'Use a semantic token class. See WMS-DESIGN-SYSTEM.md §2.'
}]
```

Plus `eslint-plugin-jsx-a11y` with `label-has-associated-control`, `click-events-have-key-events`
and `no-noninteractive-element-interactions` set to error.

---

## 10. Do / Don't

| ✗ Don't | ✓ Do |
|---|---|
| `<Button className="bg-green-600 hover:bg-green-700">` | `<Button variant="primary">` |
| `text-slate-400` for content | `text-fg-muted` |
| A new `STATUS_COLOR` map in a page | `<StatusBadge domain="stock" value={s} />` |
| A hand-rolled `<table>` | `<DataTable columns={…} />` |
| Six tinted KPI tiles | White tiles; colour only on the value that needs attention |
| `window.confirm('…')` | `<ConfirmDialog>` with translated copy |
| `toast.error()` for a validation failure | An inline field error |
| Disabling submit until the form is valid | Enabled submit; validate and point at the problem |
| `text-[11px]` | `text-xs` |
| `title="…"` carrying real information | A visible hint, or a proper tooltip component |
| A fixed `p-6` page gutter | `p-4 sm:p-6` |
| Five tints of green for five chart series | Five different hues (§2.5) |
| Adding a library for a solved problem | `@tanstack/react-table` is already installed |

---

## 11. What this system deliberately does not do

- **It does not add dark mode.** Dark mode is currently dead code that would ship broken
  (audit F-14). Either remove it or schedule it as its own designed piece of work. Half-fixing
  it during a redesign is how it ships unbranded.
- **It does not introduce a component library, CSS-in-JS, a theming package, an icon set, an
  animation library or a form library.** Everything specified here is buildable with the
  dependencies already in `package.json` — and it adds none (an attempt to remove `shadcn` was reverted: see the implementation log; it supplies CSS variants via `@import`, not JS) (`shadcn` as
  a runtime import) while finally using another (`@tanstack/react-table`).
- **It does not chase visual distinction.** `top-design` was deliberately not used as a lens
  (audit §1.1). Operators do not want a memorable interface; they want an invisible one.
- **It does not restructure the application's routes, modules or workflows.** Grouping and
  labelling change; URLs, permissions and business flows do not.

---

## 12. Technical constraints and the .NET migration

The project is migrating to **C# 14 / .NET 10 / MSSQL / REST+JSON**. Everything in this document
is confined to the presentation layer, and the audit confirmed that boundary is already clean:
2,234 lines of typed API client in `lib/api*.ts`, with only **2** raw `fetch()` calls outside it.

| Constraint | How this system complies |
|---|---|
| **No database schema changes** | Nothing here reads or writes the database. The status map in §2.4 maps the enum values the API already returns. |
| **No API contract changes** | No new endpoint, field, parameter or response shape is required. Server-side pagination (§3.4) is used **only where `skip`/`take` already exist**; elsewhere pagination is client-side. |
| **No functionality removed** | Every route, action and permission is preserved. Five unreachable routes are flagged for a decision (audit §5.8); none is deleted by this document. |
| **No production data touched** | This is a design specification. |
| **No new dependencies** | §11. Two lint plugins are dev-only. |
| **No deployment** | Out of scope. |
| **.NET migration safety** | The density, status and token layers are pure CSS and TypeScript constants. The two stray `fetch()` calls (`containers/page.tsx:110`, `products/page.tsx:59`) should move into `lib/api` during this work — they are the only two places a backend swap would break a component directly. |

Where the UI currently *infers* presentation from a business value (e.g. mapping
`QUARANTINE` → amber), that inference stays in the frontend, in `lib/status.ts`. The API must
never be asked to return a colour, a label or a CSS class.

---

**Next document:** [`WMS-UIUX-IMPROVEMENT-ROADMAP.md`](WMS-UIUX-IMPROVEMENT-ROADMAP.md) sequences
this into deliverable phases with effort, risk and acceptance criteria.
