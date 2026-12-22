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

---
## P3 — Forms and feedback ✅

### What changed

| Item | Detail |
|---|---|
| `components/ui/confirm-dialog.tsx` (new) | `ConfirmDialog` + `useConfirm`. Replaces **all 5** native dialogs: `window.confirm` in company-profile, cycle-count, notification-templates and settings, and the `window.prompt` in roles (which the audit's own grep had missed — the guard found it). A native dialog cannot be translated, is painted by the browser, and can only state one line; each of these now says what the action does and whether it can be undone, and the confirm button names the action rather than saying OK |
| `components/ui/banner.tsx` (new) | Persistent in-page feedback. `danger` / `warning` announce themselves (`role="alert"`); quieter tones are polite so an informational banner on mount does not interrupt a screen reader |
| `components/ui/empty-state.tsx` (new) | One empty / no-result placeholder with an icon, a title, a line of guidance and an action slot |
| `FieldErrorSummary` wired | The validation contract from the design system, demonstrated on the DOA declare form: submit is **never disabled**, problems are listed on submit, the summary takes focus and each entry jumps to its field |
| **163 error toasts fixed** | `lib/api.ts` already exported `localizeError()` "for toasts" — and 143 call sites bypassed it, printing the raw thrown message ("Failed to fetch", a Nest stack message). Every `toast.error(e.message)` now goes through it. Raw-message toasts: **143 → 0** |
| Error boundary | `(dashboard)/error.tsx` rendered `error.message` as the body. It now shows a sentence the user can act on, with the raw message and digest behind a "Technical details" disclosure for a support screenshot |
| `(dashboard)/loading.tsx` (new) | The audit found **no** `loading.tsx`: navigation left the old screen in place with no sign of progress. This is a page-shaped skeleton (header, toolbar, table), so the layout does not jump when content arrives |
| `app/not-found.tsx` (new) | A 404 inside the app instead of the browser's. Confirmed against `node_modules/next/dist/docs` that neither file is on the static-export unsupported list; `/_not-found` is in the build output |
| DOA load failure | A failed load used to toast and vanish, leaving an empty table that read as "no DOA items". It now keeps the reason on screen with Retry, via `DataTable`'s `error` / `onRetry` |
| Icon buttons | 5 `<button title="…">` with no accessible name now carry `aria-label` |
| Empty rows | 41 empty-table rows had four different vertical paddings (`py-6` / `py-8` / `py-10` / `py-12`); all now use one measure |
| data-io bulk result | The import result panel and the "already imported" warning now use `Banner` + `StatusBadge` instead of four hand-written badge styles |
| i18n | `common.confirm` (5 dialogs), `common.validation`, `common.table`, `common.pagination` additions and `nav.errorBoundary` additions — **en / th / zh-CN**, 3,844 keys each |

### Verification

| Check | Result |
|---|---|
| `npx tsc --noEmit` | **pass** |
| `npm run build` | **pass** — 11.8s, `/_not-found` emitted |
| `npm run check:i18n` | **pass** — 3,844 strings, th 100%, zh-CN 100% |
| `check:design` → `native-confirm` | **pass** (was 5) |
| `check:design` → `hardcoded-dialog-copy` | **pass** (was 4) |
| `toast.error(e.message)` occurrences | **0** (was 143) |
| `window.confirm` / `prompt` / `alert` in app code | **0** (was 5) |

### Honest limitation

**63 of 64 forms still disable their submit button until the required fields
are filled.** The contract is implemented and demonstrated, but applying it is
per-form work: each needs its own list of problems and its own messages, and a
codemod that guessed at them would produce wrong validation text. DOA is the
reference; the remaining forms are named in the roadmap. I did not weaken the
pattern to make the number look better.

---
## P4 — Navigation and information architecture ✅

### What changed

| Item | Detail |
|---|---|
| **The header search box did nothing** | It was an `<input type="search">` with no `onChange`, no handler and no results — an affordance that promised search and silently did nothing (audit F-04). It is now the trigger for the command palette, which is what it looked like it was |
| `components/layout/command-palette.tsx` (new) | **Ctrl / Cmd + K** opens a palette over any page: type a page name in any of the three languages and press Enter. Full keyboard model — `combobox` + `listbox`, `aria-activedescendant`, Up/Down/Home/End, `aria-selected`. Ranked label-prefix → label → group → path, so "rec" finds Goods Receiving before anything merely filed under Warehouse. It respects the same role and module visibility rules as the sidebar. **It navigates only** — searching records would need a search endpoint, and the brief forbids API changes |
| Active state fixed | `pathname === item.href` meant that on `/planning/project`, `/planning/templates`, `/planning/summary`, `/warehouse-layout/smart-3d` and any fulfilment detail route, **nothing in a 40-item sidebar was highlighted**. Now `pathname === href \|\| pathname.startsWith(href + '/')`, with the trailing slash so `/returns` cannot light up for `/warehouse/returns`. Also adds `aria-current="page"` |
| Breadcrumbs | `PageHeader` derives a trail from the route and the nav model, so **no page had to pass anything** — all 54 inherit it. Rendered as `<nav aria-label>` + `<ol>` with `aria-current="page"` on the leaf, and suppressed when the trail would only repeat the title. Anchoring verified against every nested route |
| `lib/nav.ts` (new) | The nav model moved out of the sidebar component so the sidebar, the palette and the breadcrumbs cannot disagree about what exists, who may see it or what it is called |
| Collapsible rail | The sidebar was a fixed `w-64`. It now collapses to a 64px icon rail (labels move to `sr-only` + `title`, group headings become dividers), the choice is kept in `localStorage`, and the control is desktop-only |
| i18n | `nav.commandTitle/Placeholder/Hint/Empty/Open`, `nav.breadcrumb`, `nav.collapseSidebar/expandSidebar` and a `nav.segments` map for breadcrumb leaves — en / th / zh-CN, 3,859 keys each |

### Two roadmap items closed by reading the code rather than changing it

- **The "five unreachable routes" are not a problem.** `/approval`, `/fulfillment`,
  `/fulfillment-v2`, `/rma-usage` and `/unused` are each a documented
  backward-compatibility stub that `router.replace`s to the live page and shows
  a "redirecting" state while it does. They keep old bookmarks working. The
  audit was wrong to raise them as an open question; **`WMS-UIUX-AUDIT.md` and
  `WMS-UIUX-IMPROVEMENT-ROADMAP.md` have been corrected** rather than left to
  stand.
- **The 7 → 5 group merge was deliberately not done.** The groups mirror the
  warehouse's own process steps (Overview, Master Data, Warehouse, Planning,
  Requester, Use & Return, Admin), and the roadmap itself filed the merge as an
  open decision for the product owner. Collapsing them is a change to how staff
  are taught the system, not a styling fix, and the command palette removes the
  pressure that made it look urgent. Left as an open decision, unchanged.

### Verification

| Check | Result |
|---|---|
| `npx tsc --noEmit` | **pass** |
| `npm run build` | **pass** — 12.4s |
| `npm run check:i18n` | **pass** — 3,859 strings, th 100%, zh-CN 100% |
| Breadcrumb anchoring over every nested route | correct — `/returns` does not capture `/warehouse/returns` |
| Routes with no sidebar highlight | **0** (was 5) |

---
## P5 — Density and responsive ✅

### What changed

| Item | Detail |
|---|---|
| **The type scale is now closed** | 244 arbitrary sizes — `text-[9px]`, `text-[10px]`, `text-[11px]`, `text-[13px]`, `text-[15px]`, `text-[1.75rem]`, `text-[2rem]` — were mapped onto the scale across 71 files. 9, 10 and 11px all became 12px: that is the smallest size an operator can read on a warehouse floor, and density is the right lever for fitting more on screen, not shrinking the type below legibility. **Measured in the browser: the smallest rendered text on a page is now 12px.** The `arbitrary-font-size` guard rule, which had 242 errors, **passes** |
| `lib/density.ts` + `components/layout/density-control.tsx` (new) | Four settings — Automatic, Compact, Standard, Roomy — written to `data-density` on `<html>` and kept in `localStorage`. **Automatic deliberately writes no attribute**, which lets the existing `@media (pointer: coarse)` rule choose the roomy set on a tablet and the standard set on a desktop. The control sits in the header **beside the language switcher, not in System Settings**: density is a personal display preference, and System Settings is admin-only — the operators who most need the roomy setting could never have opened it |
| **Density now moves rows, not just controls** | The row tokens existed from P0 but no table read them: switching density moved the buttons and left every row at its hardcoded height. 699 table cells across 54 files, plus the shared `TableCell` and `TableHead`, now take their vertical padding from `--cell-py`. Verified in the browser: 4px compact / 8px standard / 12px roomy, while the empty-state cell keeps its own generous padding |
| One page gutter | Seven different fixed gutters (`p-3` … `p-8`) meant the content started in a different place on almost every page, and a fixed `p-6` spent 48px of a 375px screen on margins. **43 pages are now `p-4 sm:p-6`**; the two full-height board pages already used the matching `px-4 sm:px-6` on their own shell |
| **Tables clipped on narrow screens; now they scroll** | The common pattern was a card with `overflow-hidden` wrapped around a wide table — on a phone the columns that did not fit were not merely cut off, they were **unreachable**. 11 cards were changed from clipping to scrolling and 2 more given a scroll container; the `Section` wrappers that hold the MRP and Planning tables scroll their children, covering 20 more; and the Audit, Shipment detail and four Warranty dialog tables were wrapped individually |

### Verification — measured in a browser against the real static build

The export was served on `localhost:4173` and driven at an emulated 320×760.
The API is not running locally, so pages show their error and empty states —
which is itself the P3 work on display.

| Check | Result |
|---|---|
| `npx tsc --noEmit` | **pass** |
| `npm run build` | **pass** — 13.4s, 54 routes |
| `npm run check:i18n` | **pass** — 3,869 strings, th 100%, zh-CN 100% |
| `npm run check:design` | **passes with 0 errors** (was 242) — 340 files, 42 warnings all in code P6 removes |
| Arbitrary font sizes left in the codebase | **0** (was 244) |
| `/login`, `/dashboard`, `/business-partners`, `/scrap`, `/audit` at **320px** | **no horizontal overflow on any of them** — `scrollWidth === innerWidth` |
| Same pages at **640px** (200% zoom on a 1280px desktop) | **no horizontal overflow** |
| Smallest rendered text | **12px** |
| Tables reachable by scrolling at 320px | **all of them** on every page measured |
| `--control-h` by density | 2rem / 2.25rem / 2.75rem — **tracks the setting** |
| `--cell-py` by density | 4px / 8px / 12px — **tracks the setting** |
| Console | only `ERR_CONNECTION_REFUSED` from the absent local API; **no JavaScript errors** |

### Honest limitation

The six floor-operation pages (Receiving, Putaway, Containers, Relocation,
Handover, Scanner) now reflow and their tables scroll, but they were **not
redesigned mobile-first** into a card-per-task layout. That is a workflow
redesign that needs an operator to try it on a real device in a real aisle,
not something to decide from a desktop. It stays on the roadmap. What is
delivered is that nothing is unreachable at 320px and the roomy density gives
44px targets on touch — automatically, with no setting to find.

---
## P6 — Dashboard, charts and cleanup ✅

### What changed

| Item | Detail |
|---|---|
| **Three of six chart hues were invisible** | Measured against a white card: the fulfilment green was **2.82:1**, the shipment amber **2.17:1**, the picked pink **2.69:1**. WCAG 1.4.11 asks a graphical mark that carries meaning to reach **3:1**. They were hexes written into `charts.tsx`, outside the token system. The palette now reads `--chart-1…6`, which measure **5.02, 6.70, 5.02, 6.98, 5.36 and 6.29:1** — same hue families, so green is still green and the chart is legible. Grid lines and the hover band read `--border` / `--muted` instead of frozen greys |
| SVG paints moved to `style` | A `var()` is only valid in a CSS property, not in an SVG presentation attribute. Current Chrome happens to resolve both (verified), but the portable form is the one now in the file |
| **The Products KPI row was a wall of twelve** | Twelve tiles of equal weight means nothing stands out, so the eye reads all twelve to find the one that moved. **All twelve figures are kept**, in two groups: six tiles for what the catalogue *is* (SKUs, active, quantity, warehouses, serial, batch) and a compact strip for the six that want a decision (low stock, on hold, RTV pending, DOA, discontinued, inactive). The strip tones a figure **only when it is non-zero** — a row of zeroes in red teaches people to ignore red — and says so when nothing needs attention |
| **The login button failed contrast** | `login.module.css` pinned `--brand: #16a34a` (green-600), which gives white text **3.30:1** against the 4.5:1 AA needs, on three white-on-brand surfaces. It now reads `var(--primary)`. **Measured in the browser on the real build: the Sign In button is `rgb(21,128,61)` on white at 5.02:1, passing.** The rest of that 732-line sheet stays a CSS module on purpose — the sign-in page is a marketing surface, and folding its gradients into the shared layer would push a hundred one-off values into tokens every other page would inherit |
| Two stray `fetch()` calls | `containers` hand-rolled a label print and `products` a download: no 401 handling, raw network text on failure. Both now go through `lib/api` — `labelsApi.container()` (new) and `downloadFromUrl()` (new). **Stray `fetch()` in app code: 0** |
| ~~`shadcn` dependency removed~~ **REVERTED** | **This was wrong and it broke CI.** The check behind it scanned JS/TS `import` statements only. `shadcn` is not imported by any module, but `src/app/globals.css` line 3 does `@import "shadcn/tailwind.css"`, which supplies the `data-open`, `data-closed`, `data-active`, `data-disabled` and `data-horizontal` Tailwind variants — **51 uses across the codebase**. The local build kept working because `node_modules` still held the package; a fresh install, which is what CI does, failed with `CssSyntaxError: Can't resolve 'shadcn/tailwind.css'`. The dependency is restored and `package.json` dependencies are byte-identical to the baseline again. Lesson: a dead-dependency check must read CSS `@import` as well as JS `import` |
| 13 dead components deleted | ~1,100 lines no route rendered. Each was confirmed unreferenced immediately before deletion. They are one `git revert` away: `dashboard/{activity-feed, recent-transactions, inventory-health-chart, open-tasks-summary, alerts-panel, executive-card, kpi-grid, kpi-card, low-stock-table}`, `auth/warehouse-hero` (+ its module.css), `receiving/receiving-card`, `ui/separator`, `ui/scroll-area`. This also cleared 11 of the guard's status-map warnings |
| **`WMS-DESIGN-SYSTEM.md` §2 reconciled** | The published document proposed `--canvas` / `--surface` / `--fg`; the code kept shadcn's existing semantic names. §2 now carries the names actually in `globals.css`, with a note stating why: the audit's finding was that the tokens were **not used** (5,898 raw palette classes against 239 token uses), not that they were badly named, and renaming would have turned a mechanical replacement into a rename of every call site for no gain. §0.2 had claimed this was done; now it is |

### Verification

| Check | Result |
|---|---|
| `npx tsc --noEmit` | **pass** |
| `npm run build` | **pass** — 14.4s, 54 routes |
| `npm run check:i18n` | **pass** — 3,872 strings, th 100%, zh-CN 100% |
| `npm run check:design` | **pass** — 327 files, **0 errors**, 31 warnings |
| Chart tokens resolved in the browser | `#15803d #1d4ed8 #b45309 #7e22ce #0e7490 #be123c` — all ≥5:1 |
| Login Sign In button, measured on the real build | `rgb(21,128,61)` on white = **5.02:1, AA pass** (was 3.30:1) |
| Stray `fetch()` in `src/app` + `src/components` | **0** |

### Honest limitations

- **The 31 remaining guard warnings are deliberate.** They are local colour
  maps in the 3D warehouse view (`scene-geometry.ts`, `space-layers.tsx`,
  `occupancy.ts`) and a few KPI tone maps. The 3D ones are **material colours
  for a rendered scene**, not status chips — folding them into `lib/status.ts`
  would make a status vocabulary responsible for how a rack looks under a
  light. The rule stays a warning, not an error, for exactly this reason.
- **The charts could not be seen rendering.** The local API is not running, so
  the dashboard shows its error state. The palette change is verified by
  resolving each token in the live page and by the contrast arithmetic; the
  rendered chart itself is not screenshotted.
- **The login page still disables Sign In until both fields are filled**,
  which is the pattern P3 removed everywhere else. It is left alone: that page
  was designed and verified on production separately, its validation is
  "both fields required", and changing a working sign-in flow is not worth the
  risk inside a UI/UX pass. Recorded as a known item rather than silently
  changed.

