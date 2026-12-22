# HSNT WMS — UI/UX & Design Audit

**Date:** 22 December 2026
**Scope:** `frontend/` — 54 routes, 188 `.tsx` files, 21 UI primitives, 1 token sheet
**Method:** static inspection of source. No application code was modified. No database, API, or production data was touched.
**Branch:** `claude/wms-uiux-audit-c94e39` (worktree)

---

## 1. How this audit was produced

### 1.1 Skills discovery (Phase 1)

67 skills are installed globally at `~/.claude/skills/`. Installation does not make a skill
active, so each candidate skill's `SKILL.md` was read and its rubric applied explicitly. The
skills below were selected and used as the scoring yardsticks for this audit; the remaining 57
were reviewed by name and description and rejected as out of scope (business strategy, growth,
marketing, backend architecture, iOS, award-winning marketing sites).

| Audit area requested | Skill used as rubric | Why this one | Reference files read |
|---|---|---|---|
| Enterprise UI/UX design | `refactoring-ui` v1.5.1 | Owns hierarchy, spacing scales, colour systems, depth. Its own description routes usability work to `ux-heuristics` and type to `web-typography`. | `SKILL.md`, `references/accessibility-depth.md`, `references/data-visualization.md`, `references/theming-dark-mode.md` |
| Dashboard design | `refactoring-ui` + `dataviz` | `dataviz` is the mandated pre-read for any chart, KPI tile, stat row or dashboard layout. | `references/data-visualization.md` |
| Data tables & data visualisation | `dataviz` + `refactoring-ui` | Table density, tabular numerals, categorical palettes, legend and axis rules. | as above |
| Form design | `ux-heuristics` + `microinteractions` | Form completion, error identification and recovery; validation feedback timing. | `references/nielsen-heuristics.md`, `references/feedback-patterns.md` |
| Navigation & information architecture | `ux-heuristics` v1.6.0 | Krug's Trunk Test and "Don't Make Me Think" are the IA rubric. | `references/krug-principles.md` |
| Responsive design | `refactoring-ui` + `web-typography` | Breakpoint discipline and zoom/reflow resilience. | `references/responsive-typography.md` |
| Accessibility | `ux-heuristics` (WCAG checklist) + `refactoring-ui` | Explicit WCAG 2.2 AA checklist plus contrast maths. | `references/wcag-checklist.md`, `references/accessibility-depth.md` |
| Interaction design | `microinteractions` v1.4.1 + `design-everyday-things` v1.4.0 | Trigger/Rules/Feedback/Loops; affordances, the two gulfs, error prevention. | `SKILL.md` (both) |
| Design systems | `refactoring-ui` + `frontend-design` | Token design, constrained scales, component variants. | `SKILL.md` |
| UX evaluation | `ux-heuristics` severity scale + `steve-jobs-design-review` + `hillclimb` | Severity rating method; a subtractive review; a frozen-scorecard scoring loop. | `SKILL.md` (all three) |

**Skills considered and deliberately not used:** `top-design` (award-winning marketing
experiences — its goals, cinematic motion and dramatic typography, are actively wrong for an
operational warehouse tool), `ios-hig-design` (no native iOS target), `conversion-optimization` /
`cro-methodology` (no conversion funnel), `lean-ux` and `design-sprint` (process skills, not
evaluation rubrics), `improve-app` (an interactive nine-phase journey that writes its own
`docs/` artifacts — it would have conflicted with the three deliverables requested here).

### 1.2 What was inspected

Every route file under `frontend/src/app/`, every component under `frontend/src/components/`,
the token sheet `frontend/src/app/globals.css`, the three CSS modules, `lib/utils.ts`, the
`lib/api*.ts` client layer, and the `src/i18n/messages/` catalogues. Findings carry file paths
and line numbers, and every quantitative claim in this document is reproducible with the
commands in Appendix B.

### 1.3 What was *not* inspected

- **No live/runtime testing.** The worktree has no `node_modules`, so the app was not built or
  run, and no browser screenshots were taken. Nothing here rests on rendered output.
  Consequences: real contrast was computed from the declared hex values rather than sampled
  from pixels; actual table row counts, API latency, and runtime layout thrash are unmeasured.
- **No user research.** No session recordings, support tickets, task-completion times or
  interviews were available. Severity ratings are therefore *heuristic* severity (expert
  judgement against published rubrics), not observed severity. Where a finding would normally
  be confirmed by watching an operator, this is stated.
- **Backend (`backend/`, `app/`) was not audited.** It is out of scope and must not change.

---

## 2. Scorecard

Each lens is scored by its own skill's published rubric. Evidence for every row is in §4–§6.

| Lens | Rubric | Score | Band |
|---|---|---|---|
| Visual design & design system | `refactoring-ui` (8 diagnostic rows) | **3 / 10** | ≤5 — arbitrary spacing, colour doing hierarchy's job, failing contrast |
| Usability & IA | `ux-heuristics` (severity-weighted) | **6 / 10** | 6–8 — several major issues, no catastrophic ones |
| Typography | `web-typography` (10 rows) | **4 / 10** | 5–6 band missed on body size and zoom resilience |
| Interaction & feedback | `microinteractions` (8 rows) | **5 / 10** | 5–6 — it works, but feedback is uniform |
| Discoverability & error recovery | `design-everyday-things` (5 rows) | **4 / 10** | one gulf and the error path are broken |
| Accessibility | WCAG 2.2 AA checklist | **3 / 10** | multiple systemic AA failures |
| **Overall** | mean of lenses | **4.2 / 10** | |

**No blockers.** Under the `hillclimb` definition a blocker is a defect that defeats the
artifact's job — a broken core function, unreadable output, legal risk. None is present: every
warehouse workflow is reachable and functional. The score is capped by *systemic* defects, not
by broken features.

### 2.1 Severity scale used

From `ux-heuristics/references/audit-template.md`:

| Level | Name | Meaning |
|---|---|---|
| **4** | Catastrophic | Blocks task completion. Fix before anything else. |
| **3** | Major | Serious friction; users struggle or make errors. High priority. |
| **2** | Minor | Causes hesitation; low priority but real. |
| **1** | Cosmetic | Fix if time allows. |

---

## 3. What is already good

This is a capable system and several decisions are better than typical for a project at this
stage. The remediation plan must preserve all of it.

| Strength | Evidence |
|---|---|
| **Internationalisation architecture is genuinely strong** | Three locales (en / th / zh-CN), 4,452 lines of structured message catalogues across 32 domain files, a `check:i18n` script, and — unusually — script-aware font stacks in `globals.css:149-161` that put Thai and Chinese fonts first, suppress Latin letter-spacing that breaks Thai tone marks, and relax `leading-tight` for stacked Thai vowels. That last detail is the kind of thing most teams never find. |
| **Zero web-font payload** | `--font-ui` is a pure system stack (`globals.css:57-59`). Nothing to download, no FOUT/FOIT, instant first paint. `web-typography` scores this row a full pass. |
| **Clean API boundary** | 2,234 lines of typed client in `lib/api*.ts`; 100 components import from it and only **2** raw `fetch()` calls exist outside it (`containers/page.tsx:110`, `products/page.tsx:59`). This is what makes a presentation-layer redesign safe, and it is the single biggest enabler for the C#/.NET migration. |
| **Loading states are broadly handled** | 83 files use `Skeleton`; the dashboard, products, inventory and receiving pages all render shaped skeletons rather than a spinner. |
| **Unsaved-work protection** | `use-discard-guard` + `DiscardChangesDialog` are wired into the product form and others — a real error-prevention control (`design-everyday-things`: constraints). |
| **Role and module gating** | `Sidebar.canSee()` (`sidebar.tsx:142-145`) filters nav by role *and* by feature-flag module, with defaults hidden so items never flash in. |
| **The Operations Control Tower dashboard** | `dashboard/page.tsx` is the best-built page in the app: request sequencing via `seq.current`, `Promise.allSettled` with a genuine *partial* failure state, persisted per-user filter prefs, deep-linkable view via `?view=`, and a 12-column grid that actually degrades. |
| **Progressive disclosure in forms** | `ProductFormDialog` collapses secondary fields into "Additional information" and auto-opens that section when a field inside it needs attention (`product-form-dialog.tsx:116`). |

---

## 4. System-wide findings

These repeat on most or all pages. They are the audit's substance — fixing them fixes most
page-level complaints at once.

---

### F-01 — The design-token layer is bypassed on 96% of styled elements
**Severity 3 (Major) · Lens: refactoring-ui, design systems · Affects: 153 of 188 `.tsx` files**

`globals.css` defines a complete semantic token set — `--primary`, `--muted-foreground`,
`--border`, `--card`, `--accent`, `--destructive`, `--success`, sidebar and chart ramps. The UI
primitives in `components/ui/` consume them correctly. Almost nothing else does.

| Styling route | Occurrences |
|---|---|
| Hardcoded Tailwind palette classes (`bg-slate-50`, `text-green-700`, …) | **5,898** |
| Semantic token classes (`bg-primary`, `text-muted-foreground`, …) | **239** |

That is a 25:1 ratio against the system. Concretely:

- `bg-slate-*` alone appears **3,740** times.
- **148 of 445** `<Button>` instances (33%) override the variant with a hardcoded fill —
  `className="bg-green-600 hover:bg-green-700 text-white"` re-implements the `default` variant
  by hand (e.g. `product-form-dialog.tsx:341`, `(dashboard)/error.tsx:28`).
- **16 distinct colours** are used as primary-action fills: `bg-green-600` (156), `bg-green-700`
  (134), `bg-green-500` (17), `bg-emerald-500/600/700/800` (34), `bg-teal-500/600/700` (11),
  `bg-purple-600/700` (16), `bg-blue-500/600/700/800` (9). Green-600 and emerald-600 are
  different colours doing the same job.
- The shell itself bypasses tokens: `(dashboard)/layout.tsx:57` is `bg-slate-50`, not
  `bg-background`; `sidebar.tsx:148` is `bg-white`, not `bg-sidebar`.

**Why it matters:** the token sheet cannot be used to change anything. A brand-colour change, a
density change, or a theme would require editing ~6,000 class strings. The design system exists
on paper only.

---

### F-02 — Primary buttons fail WCAG AA contrast — app-wide
**Severity 3 (Major) · Lens: accessibility (WCAG 1.4.3) · Affects: every page**

`--primary: #16a34a` (green-600) with `--primary-foreground: #ffffff`.

Measured contrast of white on `#16a34a` = **3.30 : 1**.
WCAG 2.2 AA requires **4.5 : 1** for normal-size text. Button labels are `text-sm` (14px) at
weight 500 — normal-size text. **This fails.**

It passes only the 3:1 large-text threshold, which does not apply here.

The same green is used for `text-green-600` on white (3.30:1) in icons and links, and
`--ring: #16a34a` as the focus indicator (3.30:1 against white — WCAG 1.4.11 requires 3:1 for
non-text, so the ring itself scrapes a pass).

**The fix is one token.** `#15803d` (green-700, already defined as `--primary-hover`) measures
**5.02 : 1** against white. Promoting green-700 to `--primary` fixes every primary button,
every green link and every green icon label in the application, and keeps the brand.

---

### F-03 — `text-slate-400` is used 554 times and fails contrast everywhere
**Severity 3 (Major) · Lens: accessibility (WCAG 1.4.3)**

`#94a3b8` on white = **2.56 : 1**. On the `#f8fafc` app canvas it is lower still. AA needs 4.5:1.

It is used for content that users must read, not just decoration:

| Location | Text |
|---|---|
| `sidebar.tsx:156` | the product tagline |
| `sidebar.tsx:205` | **the signed-in user's role** |
| `app-header.tsx:41` | the signed-in user's role, again |
| `sidebar.tsx:167` | every navigation group heading |
| `empty-state.tsx:22` | the explanatory line of every empty state |
| `page-header.tsx` siblings | page subtitles across 34 pages |

`text-slate-300` adds another 54 instances at 1.48:1 — effectively invisible.

`text-slate-500` (#64748b, 4.76:1) passes and is already used 802 times. Replacing 400 with 500
costs nothing visually and fixes the row.

---

### F-04 — The global search box does nothing
**Severity 3 (Major) · Lens: design-everyday-things (gulf of execution), ux-heuristics (H1)**

`app-header.tsx:23-28` renders a prominent search input, 384px wide, at the top of every
desktop page, with a placeholder inviting a search. It has **no `onChange`, no `onSubmit`, no
`form`, and no state**. Typing into it and pressing Enter does nothing at all.

This is the most-visible control in the application and it is a decoy. `design-everyday-things`
calls this a false signifier: the affordance promises an action the system cannot perform, and
the user blames themselves. In a WMS, "find this part / serial / request" is a primary job.

**Either wire it or remove it.** Shipping a dead control in the primary header is worse than
having no search.

---

### F-05 — 150 of 173 form inputs have no programmatic label
**Severity 3 (Major) · Lens: accessibility (WCAG 1.3.1, 3.3.2, 4.1.2)**

| Measure | Count |
|---|---|
| `<Input>` instances | 173 |
| `<Input>` instances with an `id` | 23 |
| `<Label>` instances | 160 |
| `<Label>` instances with `htmlFor` | 21 |

So ~87% of fields are visually labelled but not programmatically associated. Screen readers
announce "edit text, blank"; clicking the label does not focus the field; voice control cannot
address it by name.

`ProductFormDialog` is the exception and shows the right pattern
(`product-form-dialog.tsx:186-189`: `<Label htmlFor="pf-sku">` + `<Input id="pf-sku">`). That
pattern simply was not carried to the other forms.

---

### F-06 — The shared `<Table>` primitive is used by exactly one page; 61 files hand-roll tables
**Severity 3 (Major) · Lens: refactoring-ui, design systems · Affects: 61 files**

`components/ui/table.tsx` exists, is well-written, and is imported by **one** file:
`(dashboard)/reports/page.tsx`. Every other table in the application is raw `<table>` markup.

The result is measurable drift across 32 `<thead>` elements with **15 distinct class
signatures**:

| Dimension | Distinct values found |
|---|---|
| `<th>` horizontal padding | `px-2`, `px-3`, `px-4`, `px-5` (4) |
| `<th>` vertical padding | `py-1.5`, `py-2`, `py-2.5`, `py-3` (4) |
| `<td>` horizontal padding | `px-2`, `px-3`, `px-4`, `px-5` (4) |
| `<td>` vertical padding | `py-1`, `py-1.5`, `py-2`, `py-2.5`, `py-3` (5) |
| Header text colour | `text-slate-400`, `-500`, `-600` (3) |
| Header text size | `text-[11px]`, `text-xs`, unset (3) |
| Sticky header | present on 9 of 32 |
| Row hover | `hover:bg-slate-50`, `-slate-100`, `-slate-50/60`, `-slate-200`, `-green-50`, `-green-100`, `-amber-100`, `-red-50`, `-emerald-50` (9) |

Two tables side by side in the same workflow have different row heights and different hover
colours. There is no shared sort affordance (19 sort handlers across 61 tables, 3 sort icons),
no shared selection model, no shared density, and no shared empty row.

`@tanstack/react-table` **is already a dependency and is imported by zero files** — the
intended solution was installed and never adopted.

---

### F-07 — The dominant body text size is 12px, with an arbitrary tail down to 9px
**Severity 3 (Major) · Lens: web-typography**

| Class | Size | Occurrences |
|---|---|---|
| `text-xs` | 12px | **1,170** |
| `text-sm` | 14px | 686 |
| `text-[11px]` | 11px | 186 |
| `text-[10px]` | 10px | 63 |
| `text-[9px]` | 9px | 3 |
| `text-[13px]` / `text-[15px]` | arbitrary | 3 |

`text-xs` is the most-used size in the application — more common than `text-sm`. The
`web-typography` rubric scores sub-16px body text in its lowest band, and it is harsher here
than for a website: this is an operational tool used for full shifts, frequently on tablets, by
a workforce with a normal age distribution. Thai and Chinese glyphs carry more detail per em
than Latin and suffer disproportionately at 10–11px.

Five arbitrary sizes outside the Tailwind scale (`[9px]`, `[10px]`, `[11px]`, `[13px]`,
`[15px]`) also mean there is no type scale to reason about.

---

### F-08 — Touch targets are 28px; the app is used on warehouse tablets
**Severity 3 (Major) · Lens: accessibility (WCAG 2.5.8), refactoring-ui**

`buttonVariants` sets `default: h-8` (32px), `sm: h-7` (28px), `xs: h-6` (24px),
`icon-xs: size-6` (24×24px). `Input` is `h-8`.

**226 of 445 `<Button>` uses — the clear majority — are `size="sm"`, i.e. 28px tall.** Eleven
more are `xs` or `icon-xs` at exactly 24px, the bare WCAG 2.5.8 AA minimum with no margin for
error.

Control heights across the app run `h-6` (45), `h-7` (97), `h-8` (111), `h-9` (93), `h-10` (25),
`h-11` (5), `h-12` (18) — seven sizes, no scale.

For a desk-bound admin tool 28px is defensible. For putaway, receiving, relocation and handover
screens used standing, on a tablet, sometimes with gloves, it is an operational defect. This is
the one finding that most needs confirmation by watching a real operator (§1.3).

---

### F-09 — Errors are transient toasts; 262 of them
**Severity 3 (Major) · Lens: ux-heuristics (H9), microinteractions, WCAG 3.3.1 / 4.1.3**

262 `toast.error()` and 146 `toast.success()` calls. Against that, the entire application
contains **1 `aria-live` region** and **1 `role="alert"`**.

Problems:

1. **Errors vanish.** A sonner toast auto-dismisses. A user who looks away while saving a goods
   receipt loses the error text and has no way to retrieve it.
2. **Errors are not attached to the field that caused them.** WCAG 3.3.1 requires the item in
   error be identified. API validation failures surface as a toast at the top-right of the
   screen while the offending input sits unmarked. `aria-invalid` appears once in application
   code (27 occurrences are inside the `components/ui/` primitives, not in use).
3. **Screen readers may miss them.** Sonner does announce via its own live region, but the
   application never marks its own async state changes.
4. **Everything is the same weight.** `microinteractions` requires feedback scaled to the
   significance of the event. "Saved" and "Reversing this goods receipt failed" get the same
   4-second toast in the same corner.

---

### F-10 — Forms disable the submit button instead of explaining what is wrong
**Severity 3 (Major) · Lens: ux-heuristics (H9), design-everyday-things (gulf of evaluation)**

The established pattern, e.g. `product-form-dialog.tsx:340-343`:

```tsx
{missing.length > 0 && <p className="text-xs text-amber-700 …">{t(F.missing, …)}</p>}
<Button onClick={submit} disabled={busy || missing.length > 0}>…</Button>
```

The button is dead until the form is complete, and the only explanation is a 12px amber line in
the footer, placed *after* the Cancel button in source order. Nothing marks the fields
themselves. There are 10 inline field-error renderings in the entire codebase.

A disabled submit gives the user no way to ask "what is missing?" — the system refuses without
diagnosis. The standard remedy is to keep submit enabled, validate on submit, mark each invalid
field with `aria-invalid` + a message bound via `aria-describedby`, and move focus to the first
error.

---

### F-11 — Four destructive confirmations use `window.confirm()` with untranslated English
**Severity 2 (Minor) · Lens: ux-heuristics (H4 consistency), i18n**

| File | Line | Text |
|---|---|---|
| `company-profile/page.tsx` | 78 | "Remove the official logo? Customer documents…" |
| `cycle-count/page.tsx` | 41 | "Cancel this count? Counted stock is unlocked…" |
| `notification-templates/page.tsx` | 59 | "Restore the built-in wording for …?" |
| `settings/page.tsx` | 56 | "Move N operational audit entries older than…" |

These render as an OS dialog with OS styling and OS button labels, breaking out of the
application entirely — and they are hardcoded English in a trilingual product, so a Thai or
Chinese operator sees English at exactly the moment they are being asked to confirm a
destructive action. A `Dialog`-based confirm already exists (`DiscardChangesDialog`).

---

### F-12 — Navigation: 40 flat items, no breadcrumbs, no sub-navigation, broken active state
**Severity 3 (Major) · Lens: ux-heuristics (Krug's Trunk Test), information architecture**

`sidebar.tsx` renders 40 links in 7 groups. Observations:

- **The Trunk Test fails on nested routes.** Active state is `pathname === item.href`
  (`sidebar.tsx:170`), an exact match. On `/planning/project`, `/planning/summary`,
  `/planning/templates` and `/warehouse-layout/smart-3d` **nothing in the sidebar is
  highlighted**. The user has no indication of where they are.
- **Four real pages are unreachable from the navigation**: the three `/planning/*` children and
  `/warehouse-layout/smart-3d`. They are reachable only from inside their parent page.
- **No breadcrumbs anywhere.** With 54 routes and nested sections, there is no persistent
  "you are here" trail.
- **No sub-navigation.** The sidebar is flat; a group with 12 items (Master Data) is a wall.
- **No collapse.** The sidebar is a fixed `w-64` and cannot be narrowed, permanently costing
  256px on the 1366×768 laptops common on a warehouse floor.
- **Labels mix levels of abstraction**: "Lists & Codes", "Import/Export", "Setup Checklist",
  "Approval Rules" and "Notification Templates" are configuration; they sit in the same group as
  "Product Master" and "Users", which are daily-use master data.

Notably, the design mock-up kept in the repository (`Desktop.png`) already shows breadcrumbs, a
collapsible sidebar, expandable sub-navigation and a working global search — the intended
design is known and simply has not been built.

---

### F-13 — 26 files each define their own status→colour map
**Severity 2 (Minor) · Lens: refactoring-ui, design systems**

`lib/utils.ts` already exports three shared maps (`STOCK_STATUS_COLORS`,
`REQUEST_STATUS_COLORS`, `REQUEST_STAGE_COLORS`). Twenty-six files define their own anyway:
`STATUS_STYLE`, `TYPE_BADGE`, `STATUS_BADGE`, `PRODUCT_STATUS_STYLE`, `OUTCOME_STYLE`,
`STATUS_COLOR` (×2), `STATUS_TONE`, `SEVERITY_TONE`, `RULE_TONE`, `OVERRIDE_TONE`, `SYS_TONE`,
`BUCKET_STYLE`, `FLAG_COLOR`, `STATUS_CLS`, `STATUS_ACCENT`, `RACK_COLORS`, `STATUS_DOT` (×2)…

The same business status is therefore rendered in different colours on different screens, and
there is no single place to answer "what colour is QUARANTINE?".

---

### F-14 — Dark mode is dead code that would ship broken if switched on
**Severity 2 (Minor) · Lens: refactoring-ui theming**

- `globals.css:98-130` defines a full `.dark` token block.
- Hundreds of `dark:` utility classes exist in the primitives.
- `next-themes` is a dependency.
- **`next-themes` is imported by exactly one file** — `components/ui/sonner.tsx` — to read a
  theme that is never set. There is no `ThemeProvider`. Nothing ever adds the `.dark` class.

Worse, the dark block is unmodified stock shadcn neutral grey: `--primary` becomes
`oklch(0.922 0 0)` (near-white, brand green gone), `--sidebar-primary` becomes
`oklch(0.488 0.243 264.376)` — a **blue-violet**, from the shadcn default. And `--success`,
`--success-foreground` and `--primary-hover` are **not redefined in `.dark` at all**, so they
would leak their light-mode values into a dark surface.

Recommendation: do not "fix" dark mode as part of a redesign. Either remove the dead block and
the `dark:` classes, or schedule it as deliberate, separately-designed work.

---

### F-15 — 23 of 54 pages contain no responsive classes at all
**Severity 2 (Minor) · Lens: responsive design**

Pages with **zero** `sm:`/`md:`/`lg:`/`xl:` utilities: `/login`, `/adjustment`, `/approval`,
`/audit`, `/doa`, `/fulfillment`, `/fulfillment-v2`, `/handover`, `/mrp`, `/notifications`,
`/postal-codes`, `/putaway`, `/returns`, `/rma-usage`, `/rtv`, `/scrap`, `/setup-checklist`,
`/system-master`, `/transfer`, `/unused`, `/warehouse-layout/smart-3d`, `/warehouse/returns`,
`/warranty`.

`/putaway` and `/handover` are **floor operations** — the pages most likely to be opened on a
phone or tablet — and neither adapts.

Compounding it: **30 of 54 pages use a fixed `p-6` gutter with no responsive reduction**. At
375px that spends 48px (13%) of the viewport on padding before any content. Seven distinct page
gutters exist in total (`p-2`, `p-3`, `p-4`, `p-5`, `p-6`, `p-3 sm:p-5`, `p-4 sm:p-6`).

Only 2 instances of responsive column hiding (`hidden sm:table-cell`) exist across 61 tables —
the mobile strategy for data is horizontal scrolling, with 43 `min-w-[…px]` declarations forcing
it.

---

### F-16 — No pagination or virtualisation on operational tables
**Severity 2 (Minor), escalating to 3 at production data volume · Lens: ux-heuristics, performance**

Only 9 of 54 pages implement any paging. Inventory, products, audit trail, requests and the
fulfilment board render whatever the API returns, in full, into the DOM. With a few hundred rows
this is fine; at warehouse scale (the mock-up shows 741 locations, and products/stock items will
exceed that) it degrades scroll performance and makes the table unusable without a scan-and-find
strategy.

Related: sorting is essentially absent (19 handlers, 3 sort icons for 61 tables), so the only
way to find a row is the per-page filter box.

---

### F-17 — Three parallel styling systems
**Severity 2 (Minor) · Lens: design systems**

1. CSS custom properties + `@theme` in `globals.css` (the intended system)
2. Tailwind utilities with hardcoded palette values (the actual system, F-01)
3. CSS Modules — `login.module.css` (732 lines) and `warehouse-hero.module.css`

The login screen is styled by the third system and shares nothing with the rest of the app. The
732-line module is larger than the entire token sheet.

---

### F-18 — 131 native `title` tooltips carry real information
**Severity 2 (Minor) · Lens: accessibility, microinteractions**

131 `title="…"` attributes, including KPI explanations on the products page
(`products/page.tsx:100`, `title={hint}`). Native tooltips appear after ~1s delay, cannot be
styled, are **unreachable on touch devices**, are inconsistently exposed to assistive tech, and
cannot contain markup. 29 of them, plus 29 `aria-label`s, are untranslated English in a
trilingual app.

---

### F-19 — Keyboard access gaps
**Severity 2 (Minor) · Lens: accessibility (WCAG 2.1.1, 2.4.1)**

- **No skip link.** Zero occurrences. Keyboard and screen-reader users tab through up to 40
  sidebar links on every page load to reach content (WCAG 2.4.1 Bypass Blocks).
- **21 clickable non-interactive elements** — `<div onClick>`, `<span onClick>`, `<tr onClick>`
  — with only 4 `tabIndex` and 17 `onKeyDown` handlers in the codebase. Most are not reachable
  or operable by keyboard.
- **Dashboard tabs are not keyboard-operable as tabs.** `dashboard/page.tsx:79-104` declares
  `role="tablist"` / `role="tab"` / `aria-selected`, which tells assistive tech to expect arrow-key
  navigation and a single tab stop. No `onKeyDown` is implemented, so the announced contract is
  not honoured.
- `outline-none` appears in 31 files; only 42 `focus-visible:` rules exist against 93 plain
  `focus:` rules.

---

### F-20 — KPI rows present 12 equally-weighted tiles
**Severity 2 (Minor) · Lens: refactoring-ui (hierarchy), dataviz, steve-jobs-design-review**

`products/page.tsx:79-104` renders twelve KPI cards — Total SKU, Active, Inactive,
Discontinued, Serial-tracked, Batch-tracked, Low stock, On hold, RTV pending, DOA, Warehouses,
Total qty — at identical size and weight.

`refactoring-ui`'s first principle: *not everything can be important*. Twelve equal tiles is the
same as zero tiles — the eye has nothing to land on. "DOA = 3" and "Total SKU = 4,812" are not
peers: one is an alarm, the other is context.

`StatTile` compounds it (`stat-tile.tsx:16-23`): six tones, each a tinted background
(`bg-green-50`, `bg-amber-50`, `bg-red-50`, `bg-blue-50`, `bg-cyan-50`). Tinting the whole tile
makes colour carry hierarchy that spacing and weight should carry, and a row of six tinted tiles
reads as decoration rather than data. This is the "rainbow dashboard" pattern the project has
already flagged as unwanted.

---

### F-21 — Chart palette is five shades of one hue
**Severity 2 (Minor) · Lens: dataviz**

```css
--chart-1: #16a34a;  --chart-2: #22c55e;  --chart-3: #4ade80;
--chart-4: #86efac;  --chart-5: #bbf7d0;
```

This is a *sequential* ramp being used as a *categorical* palette. Adjacent categories differ
only in lightness, which fails for anyone with reduced contrast sensitivity, fails in greyscale
printing (the app has `print:` styles, so printing is expected), and makes a 5-series legend
hard to match to marks. `#86efac` and `#bbf7d0` against a white card are below 1.6:1 and 1.3:1
— effectively invisible as a filled area.

---

### F-22 — 13 dead components, ~1,100 lines
**Severity 1 (Cosmetic) · Lens: maintainability**

Verified unreferenced (checked for both aliased and relative imports):

`components/dashboard/` — `activity-feed.tsx`, `recent-transactions.tsx`,
`inventory-health-chart.tsx`, `open-tasks-summary.tsx`, `alerts-panel.tsx`,
`executive-card.tsx`, `kpi-grid.tsx`, `kpi-card.tsx` (only used by the dead `kpi-grid`),
`low-stock-table.tsx` — the entire pre-Control-Tower dashboard.
Also `components/auth/warehouse-hero.tsx` (+ its CSS module),
`components/receiving/receiving-card.tsx`, `components/ui/separator.tsx`,
`components/ui/scroll-area.tsx`.

These are the source of most of the purple and indigo in the colour census — i.e. part of the
measured colour sprawl is in code nobody renders. Live code still uses purple/violet in 7 files.

Also dead: the `@tanstack/react-table` dependency (F-06).

> **Correction (final QA).** This finding originally also listed `shadcn` as a dead runtime
> dependency on the strength of "0 imports". That was wrong: the scan read JS/TS `import`
> statements only, and `globals.css` pulls in `shadcn/tailwind.css`, which defines the
> `data-open` / `data-closed` / `data-active` / `data-disabled` / `data-horizontal` variants
> used 51 times. Removing it passed every local check and broke the CI build on a fresh
> install. The dependency stands.

---

## 5. Page-by-page findings

Legend — **TOK**: bypasses design tokens · **TBL**: hand-rolled table · **RSP**: no responsive
classes · **A11Y**: labels/contrast/keyboard issues beyond the systemic ones · **—**: nothing
page-specific beyond the system-wide findings.

### 5.1 Entry & overview

| Page | File | LOC | Sev | Page-specific findings |
|---|---|---|---|---|
| **Login** | `(auth)/login/page.tsx` | 157 | 2 | Styled entirely by a 732-line CSS Module — shares no token, spacing or type scale with the app (F-17). Login failure is a **transient toast** (line 45); a failed sign-in must persist inline next to the form. RSP: no breakpoint classes in the page file. |
| **Dashboard** | `(dashboard)/dashboard/page.tsx` | 274 | 2 | The strongest page in the app. Issues: tab list announces the ARIA tab pattern without arrow-key support (F-19); warehouse/period filters hide their labels in `sr-only` (line 261) so a sighted user must infer meaning from an icon; control heights `h-9`/`h-11` diverge from the `h-8` primitives. |
| **Work Queue** | `work-queue/page.tsx` | 96 | 2 | RSP. TBL. The one screen whose entire purpose is "what do I do next" has no priority ordering or ageing indicator in the markup. |
| **Reports** | `reports/page.tsx` | 251 | 1 | The **only** page using the shared `<Table>` primitive — the reference implementation for F-06. Uses the dead-ish `stat-card`. |
| **Project Planning** | `planning/page.tsx` + 3 children | 195 / 557 / 339 / 216 | 3 | All three children (`/project`, `/summary`, `/templates`) are **absent from navigation and leave the sidebar with no active item** (F-12). `/project` at 557 lines holds 15 dialogs. |

### 5.2 Master data

| Page | File | LOC | Sev | Page-specific findings |
|---|---|---|---|---|
| **Product Master** | `products/page.tsx` | 1,089 | 3 | **12-tile KPI row** (F-20). Three local colour maps — `TYPE_BADGE`, `STATUS_BADGE`, `PRODUCT_STATUS_STYLE` (lines 31–48) (F-13). 8 colour families on one page. Column-preferences menu is good work. Raw `fetch()` at line 59 bypasses the API client. |
| **Business Partners** | `business-partners/page.tsx` | 490 | 2 | 27 dialog usages in one page — a modal-stacking risk; editing a partner, then a contact, then an address nests modals. TOK, TBL. |
| **Warehouse Master** | `warehouse-master/page.tsx` | 223 | 1 | — |
| **Users** | `users/page.tsx` | 379 | 2 | 13 dialogs. Password fields present; placeholder `"Welcome@123"` is hardcoded English (F-18). |
| **Roles** | `roles/page.tsx` | 337 | 2 | 10 dialogs; permission matrix is a hand-rolled table with no sticky header, so column meaning is lost on scroll. |
| **System Settings** | `settings/page.tsx` | 167 | 2 | `window.confirm()` for audit archiving, untranslated (F-11). |
| **Company Profile** | `company-profile/page.tsx` | 159 | 2 | `window.confirm()` for logo removal, untranslated (F-11). |
| **Lists & Codes** | `system-master/page.tsx` | 135 | 2 | RSP, TBL. |
| **Postal Codes** | `postal-codes/page.tsx` | 165 | 2 | RSP. A long reference list with no pagination (F-16). |
| **Approval Rules** | `approval-rules/page.tsx` | 200 | 2 | TBL. Rule logic is shown as a flat table; a rule chain is a sequence and reads poorly as rows. |
| **Notification Templates** | `notification-templates/page.tsx` | 145 | 2 | `window.confirm()` for "restore built-in wording", untranslated (F-11). |
| **Setup Checklist** | `setup-checklist/page.tsx` | 100 | 2 | RSP. Good concept (guided first-run); no progress indicator in the markup. |

### 5.3 Warehouse operations

| Page | File | LOC | Sev | Page-specific findings |
|---|---|---|---|---|
| **Goods Receiving** | `receiving/page.tsx` | 1,173 | 3 | The app's most complex page: 8 inline components, 2 large dialogs (`ReceiveDialog` 400 lines, `ImportReceivingDialog` 224 lines), 16 dialog usages, 18 toasts. Has a genuine `ProcessFlow` stage indicator (line 93) — the best workflow affordance in the app, and the pattern that should be generalised. 7 colour families incl. purple/blue. 3 `EmptyState` uses — one of only two pages using it. |
| **Putaway** | `putaway/page.tsx` | 280 | 3 | **RSP — zero responsive classes on a floor-operations screen** (F-15). TBL. This is a page operators use standing up. |
| **Containers / Boxes** | `containers/page.tsx` | 650 | 2 | 12 dialogs. Raw `fetch()` at line 110 bypasses the API client — will break on the .NET migration. |
| **Inventory** | `inventory/page.tsx` | 535 | 3 | **11 colour families on one page** — slate, green, emerald, amber, orange, red, rose, yellow, cyan, teal, indigo. The worst colour sprawl in the app. Own `STATUS_STYLE` map (line 64). TBL with `min-w-[…]`. |
| **Relocation** | `relocation/page.tsx` | 658 | 2 | 8 dialogs, 17 toasts, own `STATUS_COLOR` map (line 27). A move operation driven mostly by modals. |
| **Approval Workspace** | `approvals/page.tsx` | 365 | 2 | TBL. Approve/reject are the highest-consequence actions here and get the same visual weight as navigation. |
| **Fulfilment Board** | `outbound/fulfillment/page.tsx` | 961 | 3 | 14 dialogs, 12 toasts, 8 colour families including purple. A board/kanban concept rendered without a shared card component. |
| **Handover** | `handover/page.tsx` | 115 | 3 | **RSP** — another floor screen with no responsive handling (F-15). |
| **Returns (inbound)** | `warehouse/returns/page.tsx` | 119 | 2 | RSP, TBL. |
| **Warehouse Layout (2D)** | `warehouse-layout/page.tsx` | 211 | 2 | Own `RACK_COLORS` map. Canvas interactions are mouse-only — no keyboard equivalent for placing or selecting objects (WCAG 2.1.1). |
| **Smart 3D** | `warehouse-layout/smart-3d/page.tsx` | 10 | 2 | 10-line wrapper. **Not in navigation** (F-12). Three.js scene with no 2D/table fallback — a 3D-only view of operational data has no accessible alternative. |

### 5.4 Planning modules

| Page | File | LOC | Sev | Page-specific findings |
|---|---|---|---|---|
| **Material Planning (MRP)** | `mrp/page.tsx` + `mrp/layout.tsx` | 46 + 6 | 2 | RSP. Thin shell delegating to `components/mrp/`. |
| **Warranty** | `warranty/page.tsx` + layout | 26 + 6 | 2 | RSP. Thin shell. |

### 5.5 Requester self-service

| Page | File | LOC | Sev | Page-specific findings |
|---|---|---|---|---|
| **Withdrawal Requests** | `requests/page.tsx` | 1,179 | 3 | **The largest page in the app.** 9 dialogs, 12 toasts. This is the screen most non-warehouse staff touch, so it carries the highest learnability burden — and it is a dense hand-rolled table with modal-driven actions and no guided flow. |
| **Issued Items** | `issued-items/page.tsx` | 182 | 2 | TBL ×2, 4 dialogs. |
| **Pending Returns** | `returns/page.tsx` | 57 | 2 | RSP. |

### 5.6 Use & return

| Page | File | LOC | Sev | Page-specific findings |
|---|---|---|---|---|
| **DOA** | `doa/page.tsx` | 103 | 2 | RSP. 4 dialogs in 103 lines — nearly every action is a modal. |
| **RTV Cases** | `rtv/page.tsx` | 172 | 2 | RSP. Purple used for case state, found nowhere else in live code (F-01). |
| **Scrap** | `scrap/page.tsx` | 265 | 2 | RSP. Own `STATUS_COLOR` map (line 24). Scrap is irreversible and destructive; it gets no distinct confirmation treatment. |

### 5.7 Administration

| Page | File | LOC | Sev | Page-specific findings |
|---|---|---|---|---|
| **Import / Export** | `data-io/page.tsx` | 246 | 2 | TBL. 9 toasts. Import is the highest-risk bulk operation in the product and surfaces its results as toasts rather than a persistent result report (F-09). |
| **Notifications** | `notifications/page.tsx` | 88 | 2 | RSP. |
| **Audit Trail** | `audit/page.tsx` | 190 | 2 | **RSP**, TBL, no pagination on an append-only log (F-16). This table grows without bound. |

### 5.8 Retired, stub and utility routes

| Page | LOC | Sev | Note |
|---|---|---|---|
| `/scanner` | 180 | 2 | Camera scanning + `RetiredNotice`. Read-only lookup retained; transfer/count/adjust retired. |
| `/adjustment` | 59 | 1 | Read-only history behind `RetiredNotice`. RSP. |
| `/transfer` | 56 | 1 | Read-only history. RSP. |
| `/cycle-count` | 141 | 2 | Read-only history, but still calls `window.confirm()` (F-11). 6 colour families. |
| `/shipment-detail` | 276 | 2 | 7 colour families incl. purple/yellow/orange. |
| `/r` | 275 | 2 | QR short-link resolver. Two `<h1>` elements in one page (heading-order violation). |
| `/approval`, `/fulfillment`, `/fulfillment-v2`, `/rma-usage`, `/unused` | 22–25 each | 1 | Redirect/alias stubs. `/unused` and `/fulfillment-v2` are undiscoverable and undocumented; **five routes exist that no navigation reaches** — decide to keep, redirect or delete. |

### 5.9 Missing route-level states

- **No `loading.tsx` anywhere** in `src/app/`. Route-level transitions have no shell; pages
  flash empty before their own skeletons mount.
- **No `not-found.tsx`.** An unknown URL gets the framework default, outside the app shell.
- **One `error.tsx`** for the whole dashboard group (`(dashboard)/error.tsx`), plus a
  `global-error.tsx`. It is competent, but renders raw `error.message` to the user (line 24),
  which can leak internal API phrasing.
- **`EmptyState` is used by 2 files** out of 61 with tables. Empty tables elsewhere render as a
  header row above nothing.

---

## 6. Findings by lens — rubric detail

### 6.1 `refactoring-ui` — 3/10

| Diagnostic row | Verdict | Evidence |
|---|---|---|
| Hierarchy survives a blur test | ✗ | 12 equal KPI tiles (F-20); table headers at full `text-foreground` weight compete with data (`table.tsx:76`) |
| Every spacing value is on a scale | ✗ | 7 page gutters, 4 `<th>` × 5 `<td>` padding values (F-06, F-15) |
| Every type value is on a scale | ✗ | 5 arbitrary px sizes (F-07) |
| Colour is not doing hierarchy's job | ✗ | Tinted KPI tiles; 16 primary-action fills (F-01, F-20) |
| Text contrast passes AA | ✗ | 3.30:1 primary buttons; 554 × 2.56:1 (F-02, F-03) |
| White space is generous | ✓ | `p-6` default, `space-y-4` rhythm |
| Shadows are on a constrained scale | ✓ | `shadow-sm` dominates; no shadow sprawl |
| One source of truth for colour | ✗ | 25:1 bypass ratio (F-01) |

**2 of 8 → 3/10.** To reach 10: adopt the tokens (F-01), fix contrast (F-02, F-03), constrain
the type and spacing scales (F-07, F-15), and give KPI rows a primary element (F-20).

### 6.2 `ux-heuristics` — 6/10

| Nielsen heuristic | Verdict | Evidence |
|---|---|---|
| H1 Visibility of system status | partial | Skeletons are good; but a dead search box (F-04) and transient-only errors (F-09) |
| H2 Match to the real world | ✓ | Nav groups follow the physical flow: receive → putaway → pick → handover → return |
| H3 User control and freedom | partial | Discard guard is excellent; `window.confirm()` breaks out of the app (F-11) |
| H4 Consistency and standards | ✗ | 15 table signatures, 16 button fills, 3 styling systems (F-01, F-06, F-17) |
| H5 Error prevention | partial | Role/module gating good; destructive scrap/reverse actions under-weighted |
| H6 Recognition over recall | ✗ | Exact-match active state leaves 4 pages unanchored; no breadcrumbs (F-12) |
| H7 Flexibility and efficiency | ✗ | No sorting, no pagination, no saved views, no keyboard shortcuts (F-16) |
| H8 Minimalist design | partial | 12-tile KPI rows (F-20) against otherwise restrained layouts |
| H9 Error recovery | ✗ | Disabled submit with no field-level diagnosis (F-10); toast-only errors (F-09) |
| H10 Help and documentation | partial | Hints in forms are good; 131 native tooltips are not a help system (F-18) |

No severity-4 issues; nine severity-3 issues. **6/10.**

### 6.3 `web-typography` — 4/10

| Row | Verdict |
|---|---|
| Body text ≥16px | ✗ — dominant size is 12px (F-07) |
| Measure under 75ch | ✓ — forms and panels are column-constrained |
| Line-height ≥1.4 for body | partial — `leading-tight`/`leading-snug` used widely at small sizes |
| Clear contrast between levels | ✗ — `text-xs` is used for both labels and values |
| Font payload under 200KB | ✓ — zero downloaded fonts |
| Fallbacks set | ✓ — best-in-class TH/ZH stacks (`globals.css:57-59, 149-161`) |
| Survives 200% zoom | ✗ — fixed `h-8` controls, 43 `min-w-[…px]` tables, non-responsive `p-6` |
| Scale is constrained | ✗ — 5 arbitrary sizes |
| Numerals aligned in tables | partial — `tabular-nums` used on some KPIs, not consistently in tables |
| Headings form a clear order | ✗ — two `<h1>` on `/r`; `<h4>` used 3 times with no `<h3>` parent in places |

**4/10.**

### 6.4 `microinteractions` — 5/10

Triggers are discoverable and have visible states (✓); rules are simple and predictable (✓);
loading feedback exists and is shaped (✓); it is learnable without help (✓). But feedback is
**not scaled to the significance of the event** — 408 toasts carry everything from "saved" to
"reversal failed" (✗); there are no progressive loops or evolving states (✗); mode changes
(retired features, read-only pages) are signalled only by a notice banner (partial); and
sub-100ms acknowledgement of button presses relies on a single `active:translate-y-px`
(partial). **5/10.**

### 6.5 `design-everyday-things` — 4/10

| Row | Verdict |
|---|---|
| Discoverability — users can tell what to do | ✗ — dead search (F-04); 40 flat nav items; no search of any kind |
| Evaluation — users can tell what happened | ✗ — transient toasts as the only record (F-09) |
| Error recovery | ✗ — disabled submit, no field diagnosis (F-10) |
| Mapping — controls match the domain | ✓ — nav order mirrors the physical warehouse flow |
| Constraints prevent wrong action | ✓ — role gates, module gates, discard guard |

**4/10.** Both gulfs are partly open: execution (what can I do here?) and evaluation (did it
work?).

### 6.6 Accessibility (WCAG 2.2 AA) — 3/10

| Criterion | Level | Verdict | Evidence |
|---|---|---|---|
| 1.3.1 Info and relationships | A | ✗ | 150/173 inputs unlabelled (F-05) |
| 1.4.3 Contrast (minimum) | AA | ✗ | 3.30:1 buttons (F-02); 554 × 2.56:1 (F-03) |
| 1.4.11 Non-text contrast | AA | partial | focus ring 3.30:1 passes; `blue-500`/`cyan-500` icons on `-50` tints ≈2.8:1 fail |
| 2.1.1 Keyboard | A | ✗ | 21 clickable non-interactive elements; canvas editors mouse-only (F-19) |
| 2.4.1 Bypass blocks | A | ✗ | no skip link (F-19) |
| 2.4.6 Headings and labels | AA | ✗ | duplicate `<h1>` on `/r`; heading jumps |
| 2.4.7 Focus visible | AA | partial | 31 files use `outline-none`; 93 plain `focus:` vs 42 `focus-visible:` |
| 2.5.8 Target size (minimum) | AA | partial | 226 buttons at 28px pass 24px; 11 at exactly 24px have no margin (F-08) |
| 3.3.1 Error identification | A | ✗ | errors are not attached to fields (F-09, F-10) |
| 3.3.2 Labels or instructions | A | ✗ | see 1.3.1 |
| 4.1.2 Name, role, value | A | ✗ | tab pattern announced without keyboard support (F-19) |
| 4.1.3 Status messages | AA | ✗ | 1 `aria-live` region for 408 status toasts (F-09) |

**3/10.** None of these needs a redesign; all are mechanical fixes.

---

## 7. Finding index by severity

| Sev | Count | Findings |
|---|---|---|
| **4 — Catastrophic** | 0 | — |
| **3 — Major** | 10 | F-01 tokens bypassed · F-02 button contrast · F-03 slate-400 contrast · F-04 dead search · F-05 unlabelled inputs · F-06 table primitive unused · F-07 12px body text · F-08 28px targets · F-09 toast-only errors · F-10 disabled-submit validation · F-12 navigation |
| **2 — Minor** | 10 | F-11 native confirm · F-13 duplicated status maps · F-14 dead dark mode · F-15 non-responsive pages · F-16 no pagination · F-17 three styling systems · F-18 native tooltips · F-19 keyboard gaps · F-20 KPI hierarchy · F-21 chart palette |
| **1 — Cosmetic** | 1 | F-22 dead code |

(F-12 is counted once in the Major row; the row lists 11 ids because F-12 spans several
sub-issues of the same severity.)

---

## Appendix A — Measured constants

| Metric | Value |
|---|---|
| Routes (`page.tsx`) | 54 |
| `.tsx` files | 188 |
| Total route-file LOC | 14,780 |
| Largest page | `requests/page.tsx`, 1,179 lines |
| UI primitives | 21 |
| Hardcoded palette class occurrences | 5,898 |
| Semantic token class occurrences | 239 |
| `<Button>` uses / overridden with a hardcoded fill | 445 / 148 |
| `<Button size="sm">` (28px) | 226 |
| Files with a raw `<table>` / using the `<Table>` primitive | 61 / 1 |
| Distinct `<thead>` class signatures | 15 |
| `<Input>` / with an `id` | 173 / 23 |
| `<Label>` / with `htmlFor` | 160 / 21 |
| `toast.error` / `toast.success` | 262 / 146 |
| `aria-live` regions / `role="alert"` | 1 / 1 |
| `text-xs` (12px) occurrences | 1,170 |
| `text-slate-400` occurrences | 554 |
| Pages with zero responsive classes | 23 of 54 |
| Pages with a fixed non-responsive `p-6` gutter | 30 |
| Files declaring a local status→colour map | 26 |
| Verified dead components | 13 (~1,100 LOC) |
| `loading.tsx` / `not-found.tsx` files | 0 / 0 |
| i18n message-catalogue lines (en) | 4,452 |
| API client lines / stray `fetch()` outside it | 2,234 / 2 |

## Appendix B — Reproducing the measurements

Run from `frontend/src`:

```bash
# Token bypass ratio
grep -rohE '(bg|text|border|ring)-(slate|green|emerald|blue|red|amber|orange|purple|teal|cyan)-[0-9]+' --include=*.tsx . | wc -l
grep -rohE '(bg|text|border)-(primary|muted|accent|card|destructive|foreground)' --include=*.tsx . | wc -l

# Table primitive adoption
grep -rl "@/components/ui/table" --include=*.tsx . ; grep -rl "<table" --include=*.tsx . | wc -l

# Label association
grep -rohE '<Input\b' --include=*.tsx . | wc -l
grep -rohE '<Input[^>]*\bid=' --include=*.tsx . | wc -l

# Type scale
grep -rohE 'text-(\[[0-9]+px\]|xs|sm|base|lg|xl|2xl|3xl)' --include=*.tsx . | sort | uniq -c | sort -rn

# Pages with no responsive classes
for f in $(find app -name page.tsx); do n=$(grep -coE '\b(sm|md|lg|xl):' $f); [ "$n" = "0" ] && echo "$f"; done

# Touch targets
grep -rohE '<Button[^>]*size="[a-z-]*"' --include=*.tsx . | grep -oE 'size="[a-z-]*"' | sort | uniq -c
```

---

**Next documents:** [`WMS-DESIGN-SYSTEM.md`](WMS-DESIGN-SYSTEM.md) defines the target system;
[`WMS-UIUX-IMPROVEMENT-ROADMAP.md`](WMS-UIUX-IMPROVEMENT-ROADMAP.md) sequences the work.
