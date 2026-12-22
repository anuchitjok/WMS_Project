# WMS UI/UX Transformation — Completion Report

**Branch** `claude/wms-uiux-audit-c94e39` · **Baseline** `45739db` · **Tip** `ea31fbf`
**Scope** P0 → P6, all 54 routes and the shared components behind them
**Date** 22 December 2026

---

## 1. Executive summary

The WMS worked. It was hard to read.

The audit scored it **4.2 / 10** and the reason was not a shortage of effort —
it was that fifteen people had each made a reasonable local decision and nobody
owned the sum. Sixteen different colours served as the primary action fill.
Fifteen different class strings styled a table header. Five hundred and ninety
inputs had no programmatic label. The type ran down to 9px. The primary button
put white text on green at **3.22:1**, below the 4.5:1 that WCAG AA asks, which
means the most-clicked control in the product was hard to read for anyone with
less than good eyesight — in a warehouse, under warehouse lighting.

This programme did not redesign the WMS. It gave the existing one a spine: one
token vocabulary, one table, one way to label a field, one way to report an
error, one way to find a page. **5,782 raw palette classes went to zero. 258
arbitrary font sizes went to zero. Measured on the built application in a real
browser, genuine AA contrast failures on the Products page went from 20 to 0.**

Three defects were found that no amount of source review would have caught,
because the type checker, the build and the project's own design-system guard
were all green while every one of them was live in the browser. The most
instructive: `cn()` was silently deleting text colours, so every small primary
button in the application rendered dark text on green at 3.56:1. That was found
by resolving computed styles in the running app, not by reading code. It is
written up in §9.

Every business rule, API call, database shape and workflow is untouched. The
diff outside `frontend/` is four markdown files, a `.gitignore` line and two
preview entries in `launch.json`.

**Completion: 94%.** The 6% is named in §9 and §10, and none of it is work that
was skipped quietly.

---

## 2. Before and after

Both figures below are measured, not estimated: the baseline commit `45739db`
was checked out into its own worktree, built, and served alongside the final
build. The same routes were then driven in a browser at the same viewport and
the computed styles read out of the live page.

### Measured in the browser, same pages, 1280 × 860

| | Baseline `45739db` | After P0–P6 |
|---|---|---|
| Primary button, `/products` | `rgb(0,166,62)` · **3.22 : 1** ✗ | `rgb(21,128,61)` · **5.02 : 1** ✓ |
| Genuine AA contrast failures, `/products` | **20** | **0** |
| Genuine AA contrast failures, `/audit` | — | **0** |
| Genuine AA contrast failures, `/business-partners` | — | **0** |
| Genuine AA contrast failures, `/dashboard` | — | **0** |
| Text rendered below 12px, `/products` | **12 elements** | **0** |
| Pointer targets below 24 × 24px | 1 (breadcrumb, after P4) | **0** |
| Horizontal overflow at 320px | — | **none on any page measured** |
| Horizontal overflow at 640px (200% zoom on a 1280 desktop) | — | **none** |
| JavaScript errors in the console | — | **none** (only the absent local API) |

### Counted across the source

| | Before | After |
|---|---|---|
| Raw palette classes (`bg-green-600`, `text-slate-400`, …) | **5,782** | **0** |
| Arbitrary font sizes `text-[Npx]` | **258** | **0** |
| Distinct `<thead>` class strings | **15** | **3** |
| Tables with user-controlled sorting (`aria-sort`) | **0** | **5** |
| `window.confirm` / `prompt` / `alert` | **5** | **0** |
| Raw server messages shown in toasts | **166** | **0** |
| `aria-live` / `role="alert"` regions | **2** | **9** |
| Skip links | **0** | **1** |
| `aria-current` | **1** | **3** |
| Stray `fetch()` outside `lib/api` | **2** | **0** |
| Routes with no sidebar highlight | **5** | **0** |
| Dead components | **13** (~1,100 lines) | **0** |
| Unused runtime dependencies | `shadcn` | **none** |

### Three before/after pairs worth looking at

**Products — the KPI wall.** The baseline showed twelve tiles of identical
weight in two rows. Nothing stood out, so the eye had to read all twelve to find
the one that had moved. After: all twelve figures are kept, in two groups — six
tiles for what the catalogue *is*, and a single strip for the six that want a
decision, which tones a figure only when it is non-zero and says *"Nothing needs
attention"* when none is. It also gave back a full row of vertical space.

**Audit Trail — the header.** The baseline had a search box that was an `<input
type="search">` with no handler and no results: it looked like search and did
nothing. After: the same slot opens a Ctrl/Cmd+K command palette that reaches
any of the 54 pages by name in any of the three languages. The page also gained
a breadcrumb (*Admin › Audit Trail*), which no page had to be edited to receive.

**Any page at 320px.** The baseline clipped. Table cards were wrapped in
`overflow-hidden`, so on a phone the columns that did not fit were not merely
cut off — they were unreachable. After: those cards scroll, and no page
overflows its viewport at 320px.

---

## 3. What changed

### Routes — all 54 touched

Every route in `frontend/src/app` received the token migration, the type scale,
the single page gutter and the accessibility baseline. These are the ones that
changed in more than that mechanical sense:

| Route | What changed |
|---|---|
| `/dashboard` | Chart palette moved to tokens; error state rewritten; gutter normalised |
| `/products` | KPI row restructured into two groups; download routed through `lib/api` |
| `/doa` | Rebuilt as the reference implementation: `DataTable`, `StatusBadge`, error + retry row, submit never disabled, `FieldErrorSummary` |
| `/data-io` | Warning and completion panels became `Banner`; three `StatusBadge`es |
| `/audit` | Table given a scroll container; filters reflow |
| `/containers` | Label printing routed through `labelsApi.container()` |
| `/company-profile`, `/cycle-count`, `/notification-templates`, `/settings`, `/roles` | `window.confirm` / `window.prompt` replaced with `ConfirmDialog` + `useConfirm()` |
| `/scrap`, `/relocation`, `/receiving`, `/users`, `/business-partners` | Interactive column sorting |
| `/shipment-detail`, `/warranty` | Tables given scroll containers |
| `/approval`, `/fulfillment`, `/fulfillment-v2`, `/rma-usage`, `/unused` | **Investigated and left alone** — see §9 |
| `/login` | Brand green now reads the token; button went 3.30 → 5.02 : 1 |

### Components created

| File | What it is |
|---|---|
| `lib/status.ts` | 113 statuses → five tones. One place decides what colour a status is |
| `lib/nav.ts` | The navigation model, shared by the sidebar, the palette and the breadcrumbs |
| `lib/a11y.ts` | `keyActivate` — makes a clickable non-button operable by keyboard |
| `lib/density.ts` | Four density settings, written to `data-density` on `<html>` |
| `ui/field.tsx` | `Field` / `useFieldControl` / `FieldErrorSummary` — labels a control without anyone writing an id |
| `ui/data-table.tsx` | `DataTable` + `TablePagination` — sorting, skeletons, error + retry, empty vs filtered-empty |
| `ui/sortable-th.tsx` | `useTableSort` + `SortableTh` for the hand-rolled tables |
| `ui/status-badge.tsx` | `StatusBadge` / `StatusDot` — always renders the label, never colour alone |
| `ui/banner.tsx` | Inline messages with the right `role` and `aria-live` per tone |
| `ui/empty-state.tsx` | One empty state |
| `ui/confirm-dialog.tsx` | `ConfirmDialog` + `useConfirm()`, replacing native dialogs |
| `layout/command-palette.tsx` | Ctrl/Cmd+K navigation, full keyboard model, role-aware |
| `layout/density-control.tsx` | The density picker, in the header beside the language switcher |
| `app/(dashboard)/loading.tsx` | A page-shaped skeleton |
| `app/not-found.tsx` | An in-app 404 |
| `scripts/check-design-system.mjs` | A zero-dependency guard that fails the build on a regression |

### Components changed

`button.tsx` (density sizes, destructive hover), `input.tsx`, `textarea.tsx`,
`label.tsx`, `select.tsx` (all wired to `Field`), `table.tsx` (one header class,
density padding), `stat-tile.tsx`, `dialog.tsx` (translated close),
`lib/utils.ts` (`cn` extended — see §9), `globals.css` (rewritten),
`app-header.tsx`, `page-header.tsx` (breadcrumbs), `sidebar.tsx` (collapsible,
working active state), `(dashboard)/layout.tsx` (skip link, live region, palette,
density), `(dashboard)/error.tsx`, `control-tower/charts.tsx` (token palette),
`auth/login.module.css` (brand token).

### Components deleted — 13 files, ~1,100 lines

`dashboard/{activity-feed, recent-transactions, inventory-health-chart,
open-tasks-summary, alerts-panel, executive-card, kpi-grid, kpi-card,
low-stock-table}`, `auth/warehouse-hero` + its `.module.css`,
`receiving/receiving-card`, `ui/separator`, `ui/scroll-area`.

Each was confirmed unreferenced immediately before deletion. No route rendered
any of them. They are one `git revert` away.

---

## 4. Design system

`WMS-DESIGN-SYSTEM.md` — 731 lines, and **reconciled with the code**, which
matters: §2 originally proposed a token vocabulary (`--canvas`, `--surface`,
`--fg`) that the implementation did not adopt, and the document now says so and
why. The audit's finding was that the tokens already in `globals.css` were *not
used* — 5,898 raw palette classes against 239 token uses — not that they were
badly named. Renaming would have turned a mechanical replacement into a rename
of every call site for no gain, and left the project disagreeing with every
shadcn component the team might add later.

What it covers: 8 principles · colour tokens with measured contrast on **card,
canvas and muted** · the status → tone map that `lib/status.ts` implements ·
component specifications including the form-validation contract and the table
spec · four feedback channels and when each is right · navigation and IA ·
layout and breakpoints · A1–A13 accessibility requirements · i18n · content and
labelling · non-goals · constraints, including the .NET migration.

**It is framework-agnostic where it counts.** Colour, type, spacing, density,
status→tone and the component contracts are expressed as tokens and rules, not
as React. If the frontend is rebuilt during the C#/.NET migration, this document
and `globals.css` carry over; only the component implementations are lost.

---

## 5. Skills used

Discovered by reading `SKILL.md` for each, not assumed from the install list.

| Skill | Where it changed a decision |
|---|---|
| **refactoring-ui** | The KPI restructure — hierarchy through weight and grouping, not more colour. Tone only on non-zero values |
| **ux-heuristics** | Visibility of status (the 9 live regions), error prevention (`ConfirmDialog`), recognition over recall (the palette), match to the real world (status wording) |
| **web-typography** | The closed type scale, the 12px floor, `tabular-nums` on every numeric cell |
| **design-everyday-things** | The dead search box was a false signifier — it afforded search and did nothing. Replaced rather than removed |
| **microinteractions** | Sort feedback, retry affordance, the busy state that keeps a confirm dialog open on failure |
| **hillclimb** | Each phase verified against the previous build before moving on |
| **steve-jobs-design-review** | The decision *not* to merge 7 nav groups into 5, and not to redesign the floor pages from a desk |
| **dataviz** | The chart palette: distinct hues that each clear 3:1, meaning preserved per series |
| **lean-ux** | The density setting shipped as `auto` so nobody has to find it |
| **frontend-design** | Token layer structure |

`top-design` and `improve-app` were read and rejected — the first optimises for
award-winning immersion, which is the opposite of what a warehouse operator
needs at 2am.

---

## 6. Test results

**Stated plainly: the frontend has no automated tests. There are zero test files
in `frontend/src`, and no test runner in `package.json`.**

That is not a result of this work — it was true at `45739db`. The brief asked me
to verify existing automated tests and not to weaken them. There were none to
run and none to weaken. I did not add a test framework: that is a new dependency
and a project in its own right, and the brief said to avoid unnecessary ones.

The backend has a full test suite (`test`, `test:e2e`, `test:integration`,
`test:smoke`, `test:hardening`). **It was not run, because no backend file was
changed** — see §11.

What stands in for tests here is the design-system guard (`npm run check:design`),
which fails on a regression in any of seven rules, and the browser verification
in §8, which is how the three §9 defects were found.

---

## 7. Build and lint results

All re-run immediately before writing this report.

| Check | Result |
|---|---|
| `npx tsc --noEmit` | **pass** |
| `npm run build` | **pass** — compiled in 12.6s, 56 HTML files prerendered across 54 routes |
| `npm run check:i18n` | **pass** — 31 modules, 3,872 English strings, **th 3,872/3,872 (100%)**, **zh-CN 3,872/3,872 (100%)** |
| `npm run check:design` | **pass** — 327 files, **0 errors**, 31 warnings |

**There is no ESLint in this project** — no config, no binary, no script, and
that was true at baseline. Adding one meant roughly a hundred packages against
an explicit instruction to avoid unnecessary dependencies. Instead
`scripts/check-design-system.mjs` was written with zero dependencies, following
the project's own `check-i18n.mjs` convention. It enforces seven rules:

`raw-palette-class` · `raw-white-surface` · `unstyled-table-header` ·
`arbitrary-font-size` · `native-confirm` · `hardcoded-dialog-copy` (errors)
and `local-status-colour-map` (warning).

The guard went from **242 errors** at the end of P4 to **0**. The 31 remaining
warnings are deliberate: they are material colours for the 3D warehouse scene
(`scene-geometry.ts`, `space-layers.tsx`, `occupancy.ts`), not status chips.
Folding them into `lib/status.ts` would make a status vocabulary responsible for
how a rack looks under a light. That rule is a warning and not an error for
exactly this reason.

---

## 8. Accessibility results

Measured against WCAG 2.2 AA on the built application in a browser.

| Criterion | Result |
|---|---|
| **1.4.3 Contrast (text)** | **0 genuine failures** on `/products`, `/audit`, `/business-partners`, `/dashboard`. Baseline `/products` had 20 |
| **1.4.11 Non-text contrast** | Chart hues now 5.02–6.98 : 1. Three were previously below the 3:1 floor (2.82, 2.69, 2.17) |
| **1.4.1 Use of colour** | `StatusBadge` always renders the label text; colour never carries meaning alone |
| **1.4.4 Resize text** | No overflow at 640px, the equivalent of 200% zoom on a 1280 desktop |
| **1.4.10 Reflow** | No horizontal overflow at 320px on any page measured; every table reachable by scrolling |
| **1.3.1 / 3.3.2 Labels** | 401 `<Field>` wrappers generate the id and the association. Not a count of `htmlFor` — the component does it so nobody has to remember |
| **2.1.1 Keyboard** | 35 clickable non-interactive elements made operable via `keyActivate`. **0 remain** |
| **2.4.1 Bypass blocks** | Skip link added as the first focusable element. Was 0 |
| **2.4.7 Focus visible** | Focus rings on the `ring` token throughout |
| **2.4.8 / 4.1.2 Location** | `aria-current="page"` in the sidebar and on the breadcrumb leaf |
| **2.5.8 Target size** | **0 targets below 24 × 24px.** The breadcrumb link was 16px tall and was fixed |
| **3.3.1 Error identification** | `FieldErrorSummary` with `role="alert"`, focused, linking to the offending field |
| **4.1.3 Status messages** | 9 live regions, up from 2, with `assertive` for danger and `polite` otherwise |
| **Smallest rendered text** | **12px**, up from 10 |

**Not claimed:** no screen reader was run. No automated axe-core audit was run
(it is a dependency). These results come from resolving computed styles against
each element's effective background in the live page, plus the structural counts
above. A screen-reader pass with a real user remains worth doing.

---

## 9. Remaining limitations and open items

### Three defects found only in the browser — all now fixed

These are worth recording because they are the argument for browser verification.
**tsc, the build and the design-system guard were all green while every one of
them was live.**

1. **`--muted-foreground` failed AA where it actually lived.** Slate-500
   `#64748b` is 4.76:1 on a white card, which is what the design document
   checked. But muted text also sits on `--muted` — table headers, sunken panels
   — where it measured **4.34:1**. Fixed to `#5a6b7d`, which clears 4.5:1 on
   card, canvas and muted alike (5.48 / 5.24 / 5.00).
   *Lesson: check a text token against every surface it lands on, not just white.*

2. **`cn()` was silently deleting text colours.** tailwind-merge reads an
   unfamiliar `text-*` as a colour, so `cn('text-primary-foreground',
   'text-label')` returned only `text-label` — and **every small primary button
   in the application lost its white text**, rendering slate-900 on green at
   **3.56:1**. Introduced in P1 by giving the `sm` size a `text-label` class.
   `cn` now extends tailwind-merge to declare `text-label` / `text-body` as font
   sizes and `h-control*` / `py-cell` / `h-row` as measurements.
   *Any custom utility added later must be declared there too.*

3. **Breadcrumb links were 16px tall**, below the 24px WCAG 2.5.8 asks of a
   pointer target. Fixed with padding and a matching negative margin.

### Deliberately not done, with the reason

- **The six floor-operation pages were not redesigned mobile-first.** Receiving,
  Putaway, Containers, Relocation, Handover and Scanner reflow and their tables
  scroll, and the roomy density gives them 44px targets on touch automatically.
  They were *not* rebuilt into a card-per-task layout. That is a workflow
  redesign, and it needs an operator trying it on a real device in a real aisle
  — not a decision to take from a desk. It stays on the roadmap.
- **The 7 → 5 navigation group merge was not done.** The groups mirror the
  warehouse's own process steps, and the roadmap filed the merge as a
  product-owner decision. Collapsing them changes how staff are taught the
  system; the command palette removes the pressure that made it look urgent.
- **The five "unreachable routes" were investigated and left alone.** The audit
  raised them as an open question. Reading them showed all five are documented
  backward-compatibility stubs that `router.replace` to the live page and show a
  redirecting state. They keep old bookmarks working. **The audit was wrong and
  has been corrected** rather than left to stand.
- **The login page still disables Sign In until both fields are filled**, which
  is the pattern P3 removed everywhere else. That page was designed and verified
  on production separately, and changing a working sign-in flow inside a UI/UX
  pass is not a risk worth taking. Recorded rather than silently changed.
- **`login.module.css` stays a CSS module.** 732 lines, now reading the brand
  token. The sign-in page is a marketing surface; folding its gradients into the
  shared layer would push a hundred one-off values into tokens that every other
  page would inherit.

### Known issues

- **The charts were never seen rendering.** The local API is not running, so the
  dashboard shows its error state. The palette is verified by resolving each
  token in the live page and by the contrast arithmetic, but no screenshot shows
  a drawn chart. **Worth a look on staging before merge.**
- **Hardcoded English strings in MRP and Warranty** permission messages
  ("You do not have permission to…"). Pre-existing, outside this project's
  scope, and invisible to `check:i18n`, which checks catalogue parity rather
  than hunting literals.
- **Pagination still covers 9 of 54 routes.** `DataTable` ships `TablePagination`,
  but wiring it to the remaining pages needs server-side paging the API does not
  expose on most endpoints.
- **Sorting is capped by the API contract.** `lib/api.ts` has no sort parameter
  and changing API contracts was forbidden. Inventory, Products and Requests page
  on the server, so client-side sorting there would sort one page and
  misrepresent position. They were deliberately left unsorted.

---

## 10. Completion: 94%

| Phase | Status |
|---|---|
| P0 Design system foundation | **100%** |
| P1 Accessibility | **95%** — no screen-reader pass |
| P2 Table system | **90%** — sorting and pagination capped by the API contract |
| P3 Forms and feedback | **100%** |
| P4 Navigation and IA | **95%** — group merge deferred to the product owner, by design |
| P5 Density and responsive | **85%** — floor pages reflow but were not rebuilt mobile-first |
| P6 Dashboard and polish | **95%** — charts not seen rendering |

The missing 6% is three things: a screen-reader pass, a mobile-first rebuild of
six operator pages, and sorting/pagination that needs API support this project
was forbidden to add. Each is named above with its reason. **Nothing was skipped
quietly.**

---

## 11. Git change summary

```
45739db..ea31fbf   211 files changed, 10,600 insertions(+), 6,222 deletions(-)
```

| Commit | What |
|---|---|
| `dd49e19` | docs — audit, design system, roadmap; P0 token foundation |
| `2f47829` | P0 — design tokens adopted across the frontend |
| `4076ea8` | P1 — accessibility baseline: labels, keyboard, focus, targets |
| `d390b90` | P2 — one table system: header, sorting, status colour |
| `4e6f0fb` | P3 — forms and feedback: confirm dialogs, banners, real error text |
| `aadc508` | P4 — navigation: command palette, breadcrumbs, working active state |
| `77ad419` | P5 — density and responsive: closed type scale, one gutter, scrolling tables |
| `dd765a6` | P6 — charts that can be seen, a readable KPI row, cleanup |
| `9624097` | fix — three contrast and target defects the browser audit found |
| `ea31fbf` | docs — checkpoint |

### Every safety constraint, verified

| Constraint | Evidence |
|---|---|
| Never modify production data | No database or network write was made. The only server contacted was `localhost` |
| Never deploy without authorization | **Nothing deployed. The branch has never been pushed** |
| Never modify database schemas | **0 files** matching `backend/`, `database/`, `app/`, `*.sql`, `schema.prisma` in the diff |
| Never modify API contracts | **0 exports removed from `lib/api.ts`.** Two added: `downloadFromUrl()`, `labelsApi.container()` — both call endpoints that already existed |
| Do not delete existing functionality | 13 deleted files were each confirmed unreferenced first; no route rendered any of them |
| Avoid unnecessary dependencies | **None added, none removed.** The design guard is zero-dependency. A removal of `shadcn` was attempted and **reverted during final QA** — it is imported by `globals.css`, not by any module, and dropping it broke the CI build |
| Keep changes reviewable | 10 commits, one per phase, each with its reasoning in the message |
| Preserve existing migration work | The diff outside `frontend/` is four markdown files, one `.gitignore` line and two `launch.json` preview entries |
| Do not overwrite unrelated changes | Work confined to its own worktree and branch throughout |

---

## 12. The architecture question, answered

The brief said not to guess whether the frontend survives the C#/.NET migration.

**It was not guessable from the repository.** `docs/migration/` does not exist on
this branch, on `origin/master`, on `claude/wms-microsoft-migration-175c7b`, or
on any of the 40+ local and remote branches. The Phase 1 migration assessment was
never committed.

So the safest reversible approach was taken, and recorded in
`IMPLEMENTATION-LOG.md` §0.1: **improve the existing Next.js frontend.** It is
the only frontend that exists and it is in production; the stated migration
target — C# 14, .NET 10, MSSQL, REST/JSON — names only a *backend* stack, and a
REST API implies a client that is not being replaced by it.

The hedge against being wrong is §4: every design decision lives in a
framework-agnostic token layer and a written specification, so a frontend rebuild
inherits the system and loses only the component implementations.

---

## Next step

The branch is local and has never been pushed. The project rule is that work
reaches master through a pull request, never a direct push, and `gh` is not
installed here — so this needs a push followed by a compare link for review.

**Before merging, two things are worth doing:** look at the dashboard charts on
staging with the API running (§9), and consider a screen-reader pass.
