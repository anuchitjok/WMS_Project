# WMS UI/UX Transformation — Implementation Log

Running log of the autonomous P0–P6 execution authorised on 22 December 2026.
Branch: `claude/wms-uiux-audit-c94e39`.

---

## 0. Environment & baseline

| Check | Result |
|---|---|
| `npm install` | 467 packages, clean |
| `npx tsc --noEmit` (baseline) | **exit 0** — clean before any change |
| Baseline commit | `45739db` |

---

## 0.1 Architecture decision — frontend migration scope

**Question:** does the Next.js frontend survive the migration to C# 14 / .NET 10 / MSSQL?

**Investigation performed:**

| Source checked | Result |
|---|---|
| `docs/migration/` on this branch | absent |
| `docs/migration/` on `origin/master` | absent |
| `docs/` on `claude/wms-microsoft-migration-175c7b` | present, but contains **no** migration documents |
| All 40+ local and remote branches, searched for `docs/migration` | **no branch contains it** |

The Phase 1 migration assessment referenced in project history was never committed to any
branch. **The decision is therefore unresolved in the repository and cannot be read from code.**

**Decision taken — safest reversible approach** (per the authorisation's instruction not to
guess, and to prefer reversibility):

1. **Improve the existing Next.js frontend.** It is the only frontend that exists, it is the one
   in production, and the stated migration target — "C# 14 / .NET 10 / MSSQL / REST+JSON API" —
   names a *backend* stack only. A REST/JSON API implies a client that consumes it. No frontend
   framework is named anywhere in the request or the repository.
2. **Encode every design decision in a framework-agnostic layer.** All colour, type, spacing,
   radius, elevation, density and motion decisions live as CSS custom properties in
   `frontend/src/app/globals.css` and are specified in `WMS-DESIGN-SYSTEM.md`. If the frontend
   is later rebuilt in Blazor, Razor or another React stack, the token block is copied verbatim
   and the component specifications are re-implemented — none of the *decisions* are lost.
3. **Zero coupling to the backend.** No API contract, DTO, endpoint, query parameter or database
   object is touched. Presentation logic that depends on business values (status → colour) lives
   in `frontend/src/lib/status.ts`, in the client, so a backend swap cannot break it.

**Risk if the assumption is wrong:** if the frontend is also replaced, the ~60 component files
changed here are discarded, but `globals.css`, `lib/status.ts` and the design-system document
remain directly reusable. That is the smallest irrecoverable loss available.

**Logged as an open item for the final report.**

---

## 0.2 Deviation from the published design system — token vocabulary

`WMS-DESIGN-SYSTEM.md` §2 originally proposed new token names (`--canvas`, `--surface`, `--fg`,
`--fg-muted`). On implementation this was changed.

**What was built instead:** the existing shadcn semantic names (`background`, `foreground`,
`card`, `muted`, `muted-foreground`, `border`, `input`, `ring`, `primary`, `accent`,
`destructive`, `popover`, `sidebar`) are kept as the canonical vocabulary, and only genuinely
missing tokens are added (`foreground-secondary`, the four status tones, chart hues, density,
elevation, motion).

**Why:** the audit's finding was never that the token *names* were wrong — it was that nobody
used them (F-01, a 25:1 bypass ratio). The existing names are already semantic. Introducing a
second vocabulary would have created exactly the "two ways to do one thing" the design system
forbids (principle 3), forced a rewrite of all 21 working UI primitives, and added risk for no
accessibility or consistency gain.

`WMS-DESIGN-SYSTEM.md` §2 has been updated to document what was actually built.

---
## P0 — Design-system foundation ✅

### What changed

| Item | Detail |
|---|---|
| Token sheet rewritten | `frontend/src/app/globals.css` — neutrals, brand, 4 status tones, 6 chart hues, 4 radii, 3 elevations, motion, density |
| **WCAG fix 1** | `--primary` green-600 `#16a34a` → green-700 `#15803d`. White on it: **3.30:1 → 5.02:1** (AA pass) |
| **WCAG fix 2** | `--muted-foreground` → slate-500. The 554 `text-slate-400` content uses (2.56:1) now resolve to 4.76:1 |
| Palette codemod | **5,991 replacements across 150 files.** Raw palette classes: **5,991 → 0** |
| White surfaces | 374 `bg-white` → `bg-card` (same `#ffffff`, now themeable) |
| Scrims | `bg-black/N` → `bg-foreground/N` |
| Status single source | new `frontend/src/lib/status.ts` — one `value → tone` map covering 130 status values, replacing the scattered maps |
| `StatTile` rebuilt | white surface + tone rail + toned value, replacing six tinted backgrounds. Legacy tone names kept as aliases so call sites still compile |
| `table.tsx` | hard-coded `bg-green-50` row states → `bg-accent` / `bg-muted` |
| `button.tsx` | `hover:bg-red-700` → `hover:bg-destructive/90` |
| Dark mode | `.dark` block removed — unreachable (no `ThemeProvider`), and stock shadcn grey that would have shipped unbranded |
| Reduced motion | `prefers-reduced-motion` now honoured globally |
| Guard added | `frontend/scripts/check-design-system.mjs` + `npm run check:design` / `check:all` |

### Why a guard script instead of ESLint

The frontend had **no ESLint setup at all**. Adding one (eslint + typescript-eslint +
eslint-plugin-jsx-a11y + eslint-config-next) would have pulled in ~100 packages against the
"avoid unnecessary dependencies" constraint. The project already hand-rolls `check-i18n.mjs`,
so the guard follows that existing convention: **zero dependencies**, same invocation shape,
CI-able. It enforces the palette ban, the white-surface ban, the type scale, and the native-dialog
ban. Rules owned by later phases are tagged in the source.

### Codemod safety

Neutral mappings were chosen to be **colour-exact** (`slate-50` ≡ `--background`,
`white` ≡ `--card`, `slate-100` ≡ `--muted`, `slate-200` ≡ `--border`,
`slate-500` ≡ `--muted-foreground`, `slate-600` ≡ `--foreground-secondary`), so they produce
**no visual change**. The only deliberate colour movements are the two contrast fixes above.

### Verification

| Check | Result |
|---|---|
| `npx tsc --noEmit` | **pass** |
| `npm run build` | **pass** — compiled in 13.8s, 54 routes prerendered |
| `npm run check:i18n` | **pass** — 31 modules, 3,774 strings, th 100%, zh-CN 100% |
| `npm run check:design` — palette rules | **pass** (0 raw palette classes, 0 `bg-white`) |
| `npm run check:design` — type scale / native dialogs | 264 known issues, owned by P5 and P3 |

---
## P1 — Accessibility baseline ✅

### What changed

| Item | Detail |
|---|---|
| `components/ui/field.tsx` (new) | `Field` publishes one `useId()` on context; `Label`, `Input`, `Textarea` and `SelectTrigger` adopt `htmlFor` / `id` / `aria-describedby` / `aria-invalid` / `aria-required` when the prop is not given. An explicit prop always wins, so forms that were already wired correctly are untouched. Also ships `FieldErrorSummary` for P3. |
| Label association | **120 field blocks** wrapped across 16 files by a conservative codemod (only wrappers holding exactly one `Label` **and** exactly one control, so a generated id can never be applied twice) |
| Skip link | `Skip to content` is now the first focusable element; `<main id="main-content" tabIndex={-1}>` is the target (WCAG 2.4.1) |
| Live region | `<div role="status" aria-live="polite">` in the dashboard shell (WCAG 4.1.3) |
| Keyboard operability | **35 clickable `div` / `tr` / `span` / `li`** given `tabIndex` + `onKeyDown` via the new `lib/a11y.ts` `keyActivate` helper, which re-dispatches the element's own click so existing handlers run unchanged, and ignores keys aimed at controls nested inside. Verified: **0 remaining non-operable click targets** |
| ARIA tab contract | The dashboard tablist announced `role="tab"` without key handling. Now has Left/Right/Up/Down/Home/End, roving `tabIndex`, and a focusable tabpanel (WCAG 4.1.2) |
| Focus visibility | `focus:ring-ring focus:outline-none` rendered **no visible ring** (colour without width) and suppressed the outline for keyboard users. All 20 files normalised to `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`. Menu/select primitives keep `:focus` — base-ui uses it for item highlight |
| Heading order | `/r` had two `<h1>`; the second is now `<h2>` |
| **Touch targets** | Control heights are now density tokens: `h-control` (36px), `h-control-sm` (32px), `h-control-lg` (44px). `@media (pointer: coarse)` raises them to 44/40/48px, so a tablet gets WCAG 2.5.5 targets automatically. The former 24px `xs` and `icon-xs` sizes now resolve to the 32px step — **no call site had to change** |
| i18n | `nav.skipToContent` + a `common.a11y` namespace of **30 accessible names**, in en/th/zh-CN. Hardcoded English `aria-label`s: **30 → 0**. The dialog close button's `"Close"` is translated |

### Verification

| Check | Result |
|---|---|
| `npx tsc --noEmit` | **pass** |
| `npm run build` | **pass** — 15.9s |
| `npm run check:i18n` | **pass** — 3,805 strings, th 100%, zh-CN 100% |
| Clickable elements without keyboard access | **0** (was 21) |
| Untranslated `aria-label` | **0** (was 30) |
| `aria-live` regions | 2 (was 1) |

### Honest limitation

Label association was applied by structural codemod to the 120 wrappers that
matched the safe pattern. Blocks holding one label and **several** controls
(e.g. the length/width/height triple) were deliberately skipped — a single
generated id cannot serve three inputs. Those are handled per-form in P3.

---
## P2 — Table system ✅

### What changed

| Item | Detail |
|---|---|
| One header treatment | `.table-head` in `globals.css` is now the single definition. The audit found **15 distinct `<thead>` class signatures**; a codemod pointed all 70 of them at it, and a second pass stripped the **300 per-cell overrides** (`bg-background`, `text-[11px]`, `font-semibold`, `text-muted-foreground`…) that were painting over the header style from inside. Distinct signatures: **15 → 1** (plus `sticky` and `border` modifiers) |
| `components/ui/data-table.tsx` (new) | `DataTable` on `@tanstack/react-table` — a dependency the audit found imported by zero files. Sortable headers with `aria-sort` and a real `<button>`, pagination, skeleton loading, separate "no rows" and "no matching rows" empty states, an error state with Retry, keyboard-activatable rows. Exports `TablePagination` separately so a table can adopt the pager before the whole component |
| `components/ui/sortable-th.tsx` (new) | `useTableSort` + `SortableTh` for the hand-rolled tables: same affordance, same `aria-sort`, no rewrite needed. Sorts a copy, never the caller's array; blank values always sort last in both directions |
| `components/ui/status-badge.tsx` (new) | `StatusBadge` / `StatusDot` reading the tone table. The label text is always rendered, so colour never carries the meaning alone (WCAG 1.4.1) |
| Status colour unified | `STOCK_STATUS_COLORS`, `REQUEST_STATUS_COLORS` and `REQUEST_STAGE_COLORS` in `lib/utils.ts` (40 entries, 14 importers) now read from `lib/status.ts`, as do the maps in cycle-count, relocation, scrap, products, the control tower activity table, warehouse-master slots, MRP pills and the product import dialog |
| Real inconsistencies fixed | Products was the only screen painting `RESERVED` amber and `PICKING` blue; cycle-count the only one painting `IN_PROGRESS` amber and `CANCELLED` red. All now match the rest of the system |
| Sorting added | **6 tables** gained interactive sorting: Users (5 columns), Business Partners / brands (5), Relocation (5), Scrap (7), plus DOA via DataTable. Before: 2 of 61 tables could be sorted, and neither showed which column was sorted |
| DOA migrated | `app/(dashboard)/doa/page.tsx` is the reference `DataTable` implementation — columns declared once, `StatusBadge` for status, sorting and empty state for free |
| Guard | Two new rules: `unstyled-table-header` (error) and `local-status-colour-map` (warn) |

### A tone decision that changed the design system

`lib/status.ts` as first written put every in-flight state (`RESERVED`, `PICKING`,
`PACKED`, `SHIPPED`, `SUBMITTED`, `IN_FULFILLMENT`…) on the `info` tone. Wiring
the shared maps to it revealed what that meant in practice: **seven blue chips
down one column**, which reads as seven kinds of alert and is the opposite of
the stated direction. The in-flight group is now `neutral`, and `info` is
reserved for domain tags that are not pipeline states at all.

After that correction the derived maps reproduce the previous, carefully chosen
colours **exactly** — verified key by key: **0 of 27 tone assignments differ**.
The table now covers 113 status values instead of 40, with no duplicate keys.

### Verification

| Check | Result |
|---|---|
| `npx tsc --noEmit` | **pass** |
| `npm run build` | **pass** — 14.6s, 54 routes |
| `npm run check:i18n` | **pass** — 3,821 strings, th 100%, zh-CN 100% |
| `npm run check:design` → `unstyled-table-header` | **pass** |
| Tone parity against the previous hand-written maps | **0 of 27 differ** |
| Distinct `<thead>` signatures | **1** canonical (was 15) |

### Honest limitations

- **Sorting is client-side, and that is a ceiling, not a choice.** `lib/api`
  exposes no sort parameter and the brief forbids changing API contracts, so
  Inventory, Products and Requests — which page on the server (`page` / `LIMIT`)
  — were deliberately **left unsorted**: sorting only the rows already fetched
  would quietly lie about where a record sits in the full list. Adding
  `sortBy`/`sortDir` to those list endpoints is the follow-up.
- **55 of 61 tables still own their markup.** They now share the header, the
  status colours and the row states, but not the component. Migrating the
  five 1,000-line pages (Requests, Receiving, Products, Inventory, Fulfilment)
  is a refactor of its own and was not attempted here.
- 42 `local-status-colour-map` warnings remain, most of them inside the 13
  components the audit verified as dead; those are deleted in P6.

