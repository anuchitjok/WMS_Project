# HSNT WMS — UI/UX Improvement Roadmap

**Date:** 22 December 2026
**Status:** proposal — **awaiting approval. No application code has been changed.**
**Companion documents:** [`WMS-UIUX-AUDIT.md`](WMS-UIUX-AUDIT.md) · [`WMS-DESIGN-SYSTEM.md`](WMS-DESIGN-SYSTEM.md)

---

## 1. How this roadmap was prioritised

Each finding was scored on three axes and ordered by **(Impact × Reach) ÷ Effort**, with Risk
as the tie-breaker.

| Axis | Scale |
|---|---|
| **Impact** | 3 = blocks or excludes users (accessibility failure, dead control) · 2 = daily friction · 1 = polish |
| **Reach** | 3 = every page · 2 = a module or a page class · 1 = one page |
| **Effort** | S ≤ 2 days · M 3–8 days · L 9–20 days · XL > 20 days |
| **Risk** | how likely the change is to alter behaviour rather than appearance |

Three rules shaped the ordering:

1. **Foundations before surfaces.** Fixing the token layer first means every later phase is
   cheaper; doing it last means re-doing the phases before it.
2. **Accessibility is not a phase at the end.** The AA failures are mechanical, cheap, and
   affect whether some people can use the system at all. They go early.
3. **Build the shared component before migrating pages to it.** The single table (P2) is the
   largest single win in the audit and everything after it depends on it existing.

> **All effort figures are estimates for one developer familiar with this codebase**, including
> review and manual verification but excluding QA sign-off and deployment. They have not been
> validated against the team's historical velocity. Treat them as relative sizing, not as a
> schedule commitment.

---

## 2. Phase summary

| Phase | Name | Findings closed | Effort | Risk | Visible to users |
|---|---|---|---|---|---|
| **P0** | Token & contrast foundation | F-01, F-02, F-03, F-21 | **M** (5–7 d) | Low | Yes — app-wide, subtle |
| **P1** | Accessibility baseline | F-05, F-19, part of F-09 | **M** (6–8 d) | Low | Mostly invisible |
| **P2** | The one data table | F-06, F-13, F-16 | **L** (12–18 d) | Medium | Yes — every list screen |
| **P3** | Forms, feedback & states | F-09, F-10, F-11, F-18 | **L** (10–14 d) | Medium | Yes — every form |
| **P4** | Navigation & information architecture | F-04, F-12 | **M** (6–9 d) | Medium | Yes — high |
| **P5** | Density, responsive & floor operations | F-07, F-08, F-15 | **L** (10–15 d) | Low | Yes — high on tablets |
| **P6** | Dashboard, KPIs & cleanup | F-14, F-17, F-20, F-22 | **M** (5–8 d) | Low | Yes — dashboard only |
| | **Total** | 22 findings | **54–79 days** | | |

Phases are sequential by default. §7 identifies what can run in parallel.

---

## P0 — Token & contrast foundation

**Goal:** make `globals.css` the only place a colour is defined, and make the interface pass
WCAG contrast. Nothing changes structurally; the whole application shifts a shade.

**Why first:** it is the cheapest phase with the widest reach, it fixes two Major accessibility
failures outright, and every later phase styles against it. Done last, it would require
re-touching every file the other phases produce.

### Work

| # | Task | Files | Effort |
|---|---|---|---|
| P0.1 | Rewrite the `:root` token block per design system §2.1–§2.5: neutrals, brand, status ramps, chart hues, radius, elevation, spacing and motion tokens | `app/globals.css` | 1 d |
| P0.2 | **Promote `--primary` from `#16a34a` to `#15803d`** (3.30:1 → 5.02:1) and `--primary-hover` to green-800 | `app/globals.css` | 0.5 d |
| P0.3 | Add semantic utility classes (`bg-canvas`, `text-fg-muted`, `bg-surface`, status tones) to the `@theme` block | `app/globals.css` | 0.5 d |
| P0.4 | Create `lib/status.ts` — the single status→tone map (design system §2.4) and migrate the 3 maps already in `lib/utils.ts` | `lib/status.ts`, `lib/utils.ts` | 1 d |
| P0.5 | Codemod the ~5,898 raw palette classes to token classes. Mechanical mapping (`slate-50`→`canvas`, `slate-500`→`fg-muted`, `green-600`→`primary`…), then a manual review pass over the 20 files with the widest colour spread | 153 `.tsx` files | 2–3 d |
| P0.6 | Replace **all 554 `text-slate-400`** content uses with `text-fg-muted`; keep slate-400 only on disabled controls. Delete the 54 `text-slate-300` uses | app-wide | folded into P0.5 |
| P0.7 | Remove the 16 primary-fill variants: all become `<Button variant="primary">` | 148 call sites | 1 d |
| P0.8 | Add the palette-class lint rule as a **warning** (upgraded to error at the end of P6) | `eslint.config.mjs` | 0.5 d |

### Acceptance criteria

- [ ] `grep -rohE '(bg\|text\|border\|ring)-(slate\|gray\|green\|emerald\|red\|amber\|blue\|purple\|teal\|cyan)-[0-9]+' --include=*.tsx src/app src/components` returns **0** outside `components/ui/`
- [ ] White on `--primary` measures ≥ 4.5:1 (target 5.02:1)
- [ ] No content text uses a colour below 4.5:1 against its background
- [ ] `grep -c 'text-slate-400'` over application code = 0
- [ ] Changing `--primary` in `globals.css` visibly re-themes the entire application
- [ ] Zero functional changes: every page renders the same elements in the same positions

### Risk & mitigation

| Risk | Mitigation |
|---|---|
| A codemod over 153 files mis-maps a colour used for meaning rather than neutrality | Run the codemod per directory, review each diff, and hand-audit the 11-colour `/inventory` page and the 8-colour `/outbound/fulfillment` page |
| Green-700 reads darker and some stakeholders will notice | It is the colour already used for hover, so it is already in the product. Show a before/after of one page before merging. |

---

## P1 — Accessibility baseline

**Goal:** close every mechanical WCAG 2.2 AA failure. No redesign, no new components.

**Why second:** these fixes are small, independent, and touch the same files P0 just touched —
doing them together halves the review cost.

### Work

| # | Task | Scope | Effort |
|---|---|---|---|
| P1.1 | Build `components/ui/field.tsx` — `Label` + control + hint + error, wiring `htmlFor`/`id`/`aria-describedby`/`aria-invalid` automatically | 1 new component | 1 d |
| P1.2 | Migrate the **150 unlabelled inputs** to `Field` (or add `id`/`htmlFor` where a full migration is not warranted) | ~40 files | 2–3 d |
| P1.3 | Add a skip link as the first focusable element of the dashboard shell | `(dashboard)/layout.tsx` | 0.25 d |
| P1.4 | Convert the **21 clickable `<div>`/`<span>`/`<tr>`** to buttons, or add `role` + `tabIndex` + `onKeyDown` | 21 sites | 1 d |
| P1.5 | Implement arrow-key navigation for the dashboard tab list, or drop the `role="tab"` ARIA and use plain links | `dashboard/page.tsx` | 0.5 d |
| P1.6 | Normalise focus: replace plain `focus:` with `focus-visible:`, ensure a 2px ring at ≥3:1 on every interactive element, audit the 31 files using `outline-none` | app-wide | 1 d |
| P1.7 | Add an `aria-live="polite"` region to the shell for async status, and `role="alert"` on error banners | shell + banner | 0.5 d |
| P1.8 | Fix heading order: one `<h1>` per page (`/r` has two), no skipped levels; `PageHeader` owns the `<h1>` | ~6 files | 0.5 d |
| P1.9 | Translate the 29 hardcoded `aria-label`s and the `"Close"` label in `dialog.tsx` | ~15 files | 0.5 d |
| P1.10 | Add `eslint-plugin-jsx-a11y` (dev dependency) with `label-has-associated-control`, `click-events-have-key-events`, `no-noninteractive-element-interactions` as errors | `eslint.config.mjs` | 0.5 d |

### Acceptance criteria

- [ ] `<Input>` count with an `id` equals the total `<Input>` count (currently 23 / 173)
- [ ] Every page is fully operable with Tab, Shift+Tab, Enter, Space and Escape — verified manually on 10 representative pages
- [ ] Tab from a fresh page load reaches "Skip to content" first
- [ ] `eslint-plugin-jsx-a11y` passes with zero errors
- [ ] A screen-reader pass (NVDA or Narrator) on Login, Dashboard, Products and Receiving announces every field by its visible label
- [ ] Axe DevTools reports zero critical or serious issues on those four pages

### Risk & mitigation

Low. The only behavioural change is keyboard activation on elements that previously had none —
strictly additive. The `role="tab"` decision (P1.5) should favour **dropping the ARIA** and
using links; a correct tab implementation costs more than it is worth here.

---

## P2 — The one data table

**Goal:** replace 61 hand-rolled tables with one component. This is the largest single
improvement available and the one operators will feel most.

**Why third:** it needs P0's tokens to be stylable and P1's patterns to be accessible, and
P3–P6 all assume it exists.

### Work

| # | Task | Scope | Effort |
|---|---|---|---|
| P2.1 | Build `components/ui/data-table.tsx` on `@tanstack/react-table` (**already a dependency, currently used by zero files**): sticky header, sort with `aria-sort`, column priority and visibility, selection, pagination, density, skeleton/empty/error rows, mobile card fallback | 1 new component | 4–5 d |
| P2.2 | Build `components/ui/status-badge.tsx` reading `lib/status.ts`; delete the 26 local colour maps | 1 new + 26 files | 1.5 d |
| P2.3 | Migrate **tier 1** tables — the five highest-traffic lists: Products, Inventory, Requests, Receiving, Fulfilment Board | 5 files (4,937 LOC) | 4–5 d |
| P2.4 | Migrate **tier 2** — Business Partners, Relocation, Containers, Approvals, Users, Roles, Audit Trail, Work Queue | 8 files | 3–4 d |
| P2.5 | Migrate **tier 3** — the remaining ~20 smaller tables | ~20 files | 2–3 d |
| P2.6 | Add pagination to every list over 50 rows; use server-side `skip`/`take` **only where the existing API already supports it**, client-side elsewhere | per page | folded in |

### Acceptance criteria

- [ ] `grep -rl "<table" --include=*.tsx src` returns only `components/ui/data-table.tsx`
- [ ] Every table has a sticky header, sortable columns, and a visible row count
- [ ] Every list over 50 rows paginates
- [ ] No `STATUS_*` or `*_BADGE` colour map exists outside `lib/status.ts`
- [ ] Row height, cell padding and hover colour are identical on every page
- [ ] Below `md`, tables render as card lists showing priority 1–2 columns
- [ ] **No API request changes** except adding `skip`/`take` to endpoints that already accept them — verified by diffing network calls before and after on five pages

### Risk & mitigation

| Risk | Mitigation |
|---|---|
| **Highest-risk phase.** Table migration touches row actions, selection and inline editing — real behaviour, not styling | Migrate in three tiers with a working app after each. Tier 1 goes through full manual regression per page before tier 2 starts. |
| Client-side pagination changes what "select all" means | `DataTable` defines "select all on this page" explicitly, with a count, and a separate "select all N matching" affordance where the API supports it |
| A page relies on rendering every row (e.g. print styles) | Audit the 61 tables for `print:` usage first; `DataTable` gets a `printAll` mode |

---

## P3 — Forms, feedback & states

**Goal:** errors appear where the problem is and stay until it is fixed.

### Work

| # | Task | Scope | Effort |
|---|---|---|---|
| P3.1 | Implement the validation contract (design system §3.3): submit always enabled, validate on blur and submit, inline errors, error summary, focus to first error | `field.tsx` + a `useFormErrors` hook | 2 d |
| P3.2 | Migrate the ~25 form dialogs to the contract, removing the disabled-submit pattern | ~25 files | 3–4 d |
| P3.3 | Build `components/ui/banner.tsx` (persistent inline feedback) and route action-required errors to it instead of toasts; keep toasts for completed, consequence-free actions | 1 new + ~60 call sites | 2 d |
| P3.4 | Build `components/ui/confirm-dialog.tsx`; replace the 4 `window.confirm()` calls with translated, tone-aware dialogs; add type-to-confirm for irreversible bulk operations (scrap, audit archive, reverse receipt) | 1 new + 4 files | 1 d |
| P3.5 | Build a result panel for bulk operations; apply to Import/Export, which currently reports a bulk import through toasts | `data-io/page.tsx` + 1 new | 1.5 d |
| P3.6 | Standardise empty / loading / error states; add route-level `loading.tsx` and `not-found.tsx`; stop rendering raw `error.message` to users | shell + ~30 files | 1.5 d |
| P3.7 | Replace the 131 informational `title` tooltips with a visible hint or a proper tooltip; translate the rest | ~40 files | 1 d |

### Acceptance criteria

- [ ] No submit button is disabled for validation reasons
- [ ] Every validation failure marks its field with `aria-invalid` and a message bound by `aria-describedby`
- [ ] `window.confirm` / `window.alert` return zero matches
- [ ] Every destructive action states whether it can be undone before it runs
- [ ] An import reports its result in a panel that survives a page scroll
- [ ] Every list has a distinct "no data yet" and "no results for this filter" state, each with the right action
- [ ] No raw exception text reaches the user

---

## P4 — Navigation & information architecture

**Goal:** the user always knows where they are and can reach everything.

### Work

| # | Task | Scope | Effort |
|---|---|---|---|
| P4.1 | **Fix the active-state match** to `pathname === href \|\| pathname.startsWith(href + '/')` — a one-line change that un-breaks four pages | `sidebar.tsx:170` | 0.25 d |
| P4.2 | Restructure the nav definition into the 5 groups of design system §4.1, with sub-navigation; surface `/planning/*` and `/warehouse-layout/smart-3d` | `sidebar.tsx` | 1.5 d |
| P4.3 | Add breadcrumbs derived from the same nav definition, rendered by `PageHeader` | `page-header.tsx` + nav module | 1.5 d |
| P4.4 | Add sidebar collapse to a 64px icon rail with tooltips and persisted state | `sidebar.tsx`, `(dashboard)/layout.tsx` | 1.5 d |
| P4.5 | **Decide the global search** (see below) and implement or remove | `app-header.tsx` | 1.5–3 d |
| P4.6 | ~~Resolve the five unreachable routes~~ — **closed during P4, no change needed.** All five are documented backward-compatibility redirects (`router.replace` to the live page, with a visible "redirecting" state). They are not dead ends; they keep old bookmarks working. The audit was wrong to list them as an open question. | 5 files | 0 d |

### The global search decision — needs a product answer

The header search box is the most prominent control in the application and does nothing
(audit F-04). Three options:

| Option | Effort | Notes |
|---|---|---|
| **A — Remove it** | 0.25 d | Honest immediately. Loses a visible affordance users may already expect. |
| **B — Navigation palette** (`Ctrl/Cmd+K` jumps to any page) | 1.5 d | **Recommended.** Needs no API change at all, genuinely useful with 54 routes, and establishes the surface for option C later. |
| **C — Cross-entity search** (SKU / serial / request / GR / location) | 3 d frontend **+ backend work** | The real answer, but it needs a search endpoint that does not exist. Out of scope for a UI/UX phase and must not be smuggled in — it is an API change. |

**Recommendation: B now, C as a separate backend-inclusive initiative.** Shipping a dead
control for another quarter is the one option with no defence.

### Acceptance criteria

- [ ] Every route highlights its sidebar entry, including nested routes
- [ ] Every page below the top level shows a breadcrumb trail
- [ ] Every route is reachable from the navigation, or is a deliberate deep-link target documented as such
- [ ] The sidebar collapses and remembers the choice
- [ ] No control in the interface does nothing when activated

### Risk & mitigation

Regrouping navigation retrains muscle memory. Mitigation: keep group *order* aligned with the
physical warehouse flow (which it already is), change labels in one release, and announce it.
No URL changes, so bookmarks and QR deep links keep working.

---

## P5 — Density, responsive & floor operations

**Goal:** the system is usable on the warehouse floor, not only at a desk.

### Work

| # | Task | Scope | Effort |
|---|---|---|---|
| P5.1 | Implement the density setting (Compact / Default / Comfortable) as `data-density` on `<html>`, with `@media (pointer: coarse)` defaulting to Comfortable, and a control in user settings | `globals.css`, `lib/density.ts`, `settings/page.tsx` | 2 d |
| P5.2 | Reduce the button size set from 8 to 3 (`sm` 32 / `md` 36 / `lg` 44); migrate the 226 `size="sm"` and 11 `xs`/`icon-xs` call sites | `button.tsx` + ~90 files | 2 d |
| P5.3 | Apply the type scale: remove all `text-[9px]`, `[10px]`, `[11px]`, `[13px]`, `[15px]`; raise content from `text-xs` to `text-sm`, keeping 12px for metadata and badges only | app-wide (~1,400 sites) | 2–3 d |
| P5.4 | Apply the single page gutter `p-4 sm:p-6` to all 54 pages | 54 files | 0.5 d |
| P5.5 | **Make the six floor-operation pages mobile-first** — Receiving, Putaway, Containers, Relocation, Handover, Scanner: single-column layouts, 44px targets, card lists instead of tables, scanner-friendly inputs | 6 pages | 3–4 d |
| P5.6 | Give the remaining 17 non-responsive pages a declared responsive behaviour | 17 files | 1.5 d |
| P5.7 | Verify 200% zoom and 320px reflow on every page | all | 1 d |

### Acceptance criteria

- [ ] Changing the density setting changes row height, control height and body size app-wide
- [ ] On a coarse pointer, every interactive target is ≥44×44px
- [ ] No text below 12px anywhere; no content text below 14px
- [ ] Zero arbitrary `text-[Npx]` classes
- [ ] The six floor pages complete their primary task one-handed at 375px — verified on a real device
- [ ] Every page reflows at 320px and at 200% zoom with no loss of content or function

### Risk & mitigation

Raising `text-xs` → `text-sm` across 1,170 sites will reflow dense tables. Mitigation: do P5.3
**after** P2, so the table owns its own typography and the change is made in one component for
most of those sites; and ship Compact density simultaneously so desk users who prefer the
current information density keep it.

---

## P6 — Dashboard, KPIs & cleanup

**Goal:** finish the visual system and remove what is dead.

### Work

| # | Task | Scope | Effort |
|---|---|---|---|
| P6.1 | Build `components/ui/kpi-tile.tsx` per design system §3.6 — white surface, colour only on a value needing attention; retire `StatTile`'s six tinted tones | 1 new + ~15 files | 1.5 d |
| P6.2 | Reduce the Products 12-tile KPI row to 6 tiles; move the rest to table filter chips. Apply the 6-tile ceiling to every KPI row | ~8 pages | 1 d |
| P6.3 | Apply the 6-hue categorical chart palette; add direct labels and `tabular-nums`; verify every chart in greyscale and under a colour-blindness simulation | `control-tower/charts.tsx` + consumers | 1.5 d |
| P6.4 | Fold `login.module.css` (732 lines) into the token system, or isolate it explicitly as a documented exception | `components/auth/` | 1.5 d |
| P6.5 | **Delete the 13 verified dead components** (~1,100 LOC) and `warehouse-hero.module.css` | 14 files | 0.5 d |
| P6.6 | **Decide dark mode**: remove the dead `.dark` block and `dark:` classes, or schedule it as designed work. Recommendation: remove now, design later | `globals.css`, primitives | 0.5 d |
| P6.7 | Move the 2 stray `fetch()` calls into `lib/api` — the only two places a .NET backend swap would break a component directly | `containers/page.tsx:110`, `products/page.tsx:59` | 0.5 d |
| P6.8 | Remove `shadcn` as a runtime dependency (zero imports); upgrade the palette lint rule from warning to **error** | `package.json`, `eslint.config.mjs` | 0.5 d |

### Acceptance criteria

- [ ] No KPI tile has a tinted background; no KPI row exceeds 6 tiles
- [ ] Every chart series is distinguishable in greyscale and under deuteranopia simulation
- [ ] Zero unreferenced components remain
- [ ] Either dark mode works and is branded, or it is fully removed
- [ ] Zero `fetch()` calls outside `lib/`
- [ ] The palette lint rule is an error and CI is green

---

## 3. Guardrails — what must not happen

These apply to every phase and should be checked at every review.

| Guardrail | How it is verified |
|---|---|
| **No database schema change** | No migration file in any PR of this programme |
| **No API contract change** | Network calls diffed before/after on five representative pages per phase; no new endpoint, field or parameter except `skip`/`take` on endpoints that already accept them |
| **No functionality removed** | Every route, action and permission that exists today still exists. The five "unreachable" routes turned out to be deliberate redirect aliases and were left untouched. |
| **No production data touched** | Work happens on a branch, against a dev database |
| **No new runtime dependency** | `package.json` dependency count does not increase; it *decreases* by one. Two dev-only lint plugins are the sole additions. |
| **No deployment** | Out of scope for this programme |
| **Behaviour vs. appearance** | Every PR states which it is. P0, P5, P6 are appearance-only. P2, P3, P4 change behaviour and need manual regression. |
| **.NET migration safety** | All presentation logic stays in `globals.css`, `lib/status.ts`, `lib/density.ts` and `components/ui/`. The API is never asked to return a colour, a label or a CSS class. |
| **i18n is never regressed** | `npm run check:i18n` passes in every PR; the Thai/Chinese font and leading rules in `globals.css` are not modified |

---

## 4. Verification per phase

Each phase is done when all four pass:

1. **Automated** — ESLint (including the palette rule and `jsx-a11y`), TypeScript, `check:i18n`, and the existing `backend/*-test.js` suites, all green.
2. **Measured** — the audit's Appendix B commands re-run and the relevant numbers hit their targets.
3. **Manual** — a keyboard-only pass, a 200% zoom pass and a 375px pass on the pages the phase touched.
4. **Regression** — for behaviour-changing phases (P2, P3, P4), the primary workflow of each touched module exercised end to end: receive → inspect → putaway → request → approve → allocate → hand over → return.

### Target metrics

| Metric | Today | Target |
|---|---|---|
| Raw palette classes in application code | 5,898 | **0** |
| Primary-button contrast | 3.30 : 1 ✗ | **≥ 4.5 : 1** ✓ |
| Content text below 4.5:1 | 608 instances | **0** |
| Inputs without a programmatic label | 150 of 173 | **0** |
| Hand-rolled tables | 61 | **0** |
| Distinct `<thead>` signatures | 15 | **1** |
| Local status→colour maps | 26 | **1** |
| Pages with no responsive classes | 23 of 54 | **0** |
| Distinct page gutters | 7 | **1** |
| Content text below 14px | ~1,400 sites | **0** |
| `window.confirm` calls | 4 | **0** |
| Toasts carrying actionable errors | 262 | **0** (toasts keep only completion messages) |
| Dead components | 13 | **0** |
| Routes with no sidebar anchor | 4 | **0** |
| Controls that do nothing | 1 | **0** |
| WCAG 2.2 AA critical/serious (axe) | not measured | **0** |

---

## 5. Sequencing

```
P0 Tokens & contrast      ███████
P1 Accessibility                 ████████
P2 Data table                            ██████████████████
P3 Forms & feedback                                       ██████████████
P4 Navigation & IA                       ─────────┐
                                                  █████████   (parallel with P2/P3)
P5 Density & responsive                                      ███████████████
P6 Dashboard & cleanup                                                      ████████
                          └─ week 1 ──── 3 ──── 6 ──── 9 ──── 12 ──── 15 ──── 17 ─┘
```

**Hard dependencies**

- P0 → everything. Tokens must land before anything is styled against them.
- P1's `field.tsx` → P3's validation contract.
- P2's `DataTable` → P5.3 (type scale), because most text-size changes then happen inside one component.
- P4.1 (the one-line active-state fix) has **no dependencies** and can ship immediately with P0.

**Can run in parallel**

- P4 (navigation) is independent of P2 and P3 — different files, different developer.
- P6.5 (dead-code deletion) and P6.7 (stray fetches) can land any time after P0.

**Smallest useful increment**, if the full programme is not approved: **P0 + P1 + P4.1**
(~12–16 days). That alone fixes both Major contrast failures, labels every input, makes the app
keyboard-navigable, un-breaks the four orphaned routes, and makes the token layer real — which
means any future work is cheaper. It changes no behaviour and carries low risk.

---

## 6. Open decisions for the product owner

These cannot be answered from the code and block or reshape specific tasks.

| # | Decision | Blocks | Recommendation |
|---|---|---|---|
| 1 | **Global search** — remove, navigation palette, or real cross-entity search? | P4.5 | Navigation palette now; cross-entity search as a separate backend initiative |
| 2 | **Dark mode** — remove, or schedule as designed work? | P6.6 | Remove now; it currently cannot ship |
| 3 | ~~The five unreachable routes~~ — **answered, closed.** They already redirect. No decision required. | P4.6 | — |
| 4 | **Default density** — is 14px/40px right for the majority, or should the floor default to Comfortable? | P5.1 | Default for desk, Comfortable auto-selected on touch devices |
| 5 | **Mobile table strategy** — card lists on all tables, or only the floor-operation pages? | P2.1 | Card lists everywhere; the component makes it free once built |
| 6 | **Does the .NET migration change the UI timeline?** If the frontend is also being rewritten, P2–P6 should be specifications for the new build rather than changes to this one | all | Confirm before P2 — this is the single most expensive assumption in the roadmap |

> **Decision 6 matters most.** This roadmap assumes the existing Next.js frontend continues and
> the migration replaces the NestJS backend behind the existing API contracts. If the frontend
> is in scope for the migration too, P0/P1 are still worth doing (they are cheap and improve the
> product now), but P2–P6 should become build specifications for the new client instead of
> refactors of this one.

---

## 7. Implementation plan — what I propose to do next

**Nothing has been implemented.** The three documents in this set are the Phase 1–4 deliverables
requested; all application code is untouched and `git status` on this branch shows only the
three new markdown files.

On approval, I propose to start with **P0 — Token & contrast foundation**, in this order:

1. Rewrite the token block in `frontend/src/app/globals.css` per design system §2, including the
   `--primary` promotion to green-700 that fixes WCAG contrast on every primary button.
2. Create `frontend/src/lib/status.ts` as the single status→tone map.
3. Codemod raw palette classes to semantic token classes, directory by directory, reviewing each
   diff — starting with `components/layout/` and `components/ui/`, then the five
   highest-traffic pages, then the rest.
4. Remove the 148 hardcoded `<Button className="bg-…">` overrides.
5. Add the palette lint rule as a warning.
6. Verify against the P0 acceptance criteria and report the before/after measurements.

P0 changes **no behaviour, no API call, no schema and no business rule** — only which CSS
variable a colour comes from. It is reversible as a single revert.

I would prefer an answer to **open decision 6** (is the frontend in scope for the .NET
migration?) before P2, but it does not block P0 or P1.

---

*End of roadmap.*
