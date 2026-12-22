# PR #35 — End-to-End Workflow QA

**Head** `7be6228` · **Base** `master` @ `45739db` (unmoved) · 22 December 2026
**CI** green · **Preview** https://cb183f82.wms-project.pages.dev · **mergeable: clean**

**Verdict — READY TO MERGE.** One deployment-side item in §6 needs the owner's
decision, but it is not a code defect and does not block this PR.

---

## 1. A blocker found before testing could start

The preview deployment **cannot reach the API**. Every call fails at the
browser:

```
Access to fetch at 'https://hsnt-wms-api.onrender.com/api/health'
from origin 'https://cb183f82.wms-project.pages.dev'
has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header
```

The backend allows `https://wms-project.pages.dev`; every preview is a
per-deployment subdomain. So the preview can be used for layout, contrast and
type checks, but **not** for signed-in workflow testing.

Fixing it means changing backend configuration, which is out of bounds for this
PR. Instead the PR head was built locally and served through a same-origin
proxy against the **real production API**, so the workflows below ran on real
data, on the identical source Cloudflare built. The preview was used for the
checks it can support.

## 2. Workflows chosen — on evidence, not assumption

The live work queue decides it: `{Putaway: 10, Approve: 3, Fulfil: 1}`.

| # | Workflow | Screens |
|---|---|---|
| 1 | **Goods in** | Work Queue → Receiving → Putaway |
| 2 | **Goods out** | Fulfillment Execution → Shipment Detail |
| 3 | **Master data / stock** | Product Master → Inventory |

## 3. Results

| Screen | Rows (real) | Contrast | Targets <24px | Min text | Overflow |
|---|---|---|---|---|---|
| Work Queue | 15 | 0 | 0 *(was 15)* | 12px | none |
| Receiving | 1 + 5 KPIs | 0 *(was 1)* | 0 | 12px | none |
| Putaway | 10 | 0 | 0 | 12px | none |
| Fulfillment | 1 + 7 KPIs | 0 | 0 *(was 2)* | 12px | none |
| Shipment Detail | 0 (empty state) | 0 | 0 | 12px | none |
| Product Master | 31 | 0 | 0 *(was 156)* | 12px | none |
| Inventory | 28 | 0 | 3† *(was 59)* | 12px | none |

† the three checkbox inputs themselves, each inside a 24px label that is the
actual click target.

Mobile (375×812), all three workflows: **0 contrast failures, no horizontal
overflow, 12px minimum text**. Cell padding reads 12px, confirming the
`pointer: coarse` comfortable density is active on touch.

Command palette: opens on Ctrl+K, `role="dialog"` over a `listbox`, 35 options,
`aria-activedescendant` tracking, filters to one match on "fulfil", Enter
navigates and the palette closes.

## 4. Bugs found and fixed

### 4.1 64 table cells rendered with no padding — the serious one

The P5 density codemod rewrote `py-2` where it sat inside `py-2.5`, leaving
**`py-cell.5`**, a class Tailwind never generates. 64 cells across 11 files —
Inventory, Products, Fulfillment, Planning, the dashboard activity and
low-stock tables, rack types — had **zero vertical padding** since P5.

Proof, not inference: the built stylesheet contains
`.py-cell{padding-top:var(--cell-py);padding-bottom:var(--cell-py)}` and no
rule matching `py-cell.5`.

Nothing could have caught it. `tsc` does not read class strings, the build does
not validate them, and the guard only looked for classes that were *banned*,
not ones that *do not exist*. It now has a `malformed-token-class` rule, proved
by reintroducing the defect, watching the check exit 1, then pass once restored.

### 4.2 The rest

| Finding | Where | Fix |
|---|---|---|
| "Next action" links 19px — the primary control on the busiest screen | Work Queue | 24px + focus ring |
| Sort headers a 16px target, fixed `py-3` | Fulfillment | 24px button, `py-cell` |
| 24 cells still on `py-3`, ignoring the density control | 6 files | `py-cell` |
| Row-expand chevron 14×14 **and no accessible name** (4.1.2) | Inventory | 24×24, `aria-label`, `aria-expanded` |
| Row action buttons 22×22 | Inventory, Products | 24×24 |
| Filter checkbox labels 16px tall | Inventory | labels 24px, boxes 16px |
| `muted-foreground` on `bg-border` = 4.44:1 | Receiving tab chip | `bg-muted`, 5.00:1 |
| 6 more standalone links under 24px | Planning, 3D tasks, space | 24px |

`expandRow` added to en/th/zh-CN in lockstep — 3,873 keys, all three at 100%.

Links **inside a sentence** were deliberately left alone: WCAG 2.5.8 exempts
them, and inflating them would break the prose.

## 5. Checked and found clean

- **No real transactions performed.** Confirm, Next→, Allocate and every other
  mutating control were left untouched. Testing was navigation, loading,
  filters, sorting, dialogs and layout only.
- Build, `tsc`, `check:design` (327 files, 0 errors, 31 warnings) and
  `check:i18n` pass on the head commit.
- No console errors other than §6.
- Empty states render correctly (Shipment Detail, Operations Trend).
- Thai text renders correctly throughout (`สาย Serial เครื่องชั่ง UWE`).
- Horizontal scrolling works on the wide tables rather than clipping.

## 6. Remaining risks and limitations

**Correction — the "166 prefetch 404s" reported here earlier were not 404s.**
This section previously said Next.js prefetches RSC segment files that a static
export never generates, so every sidebar link 404s. That was wrong, and it was
wrong because the claim was read off a request list rather than tested.

Measured on production at `61534c8`: **34 of 34** segment files
(`__next.!….txt`, `__next._tree.txt`, `__next._head.txt`) return **200 with a
real body** — 390 to 5,392 bytes each. A deliberately bogus URL
(`__next.!THIS_DOES_NOT_EXIST.txt`) returns 404 from the same probe, so the
check does detect a real 404; there simply are none. A clean load of
`/work-queue` reports **zero console errors**.

What was misread: alongside the prefetches Next sends a `HEAD` to each route,
which the browser logs as `200 [FAILED: net::ERR_ABORTED]`. `ERR_ABORTED` is
the client cancelling a request it no longer needs — not a server error and not
a failure. Counting those lines as failures produced the "166".

What is actually true: a dashboard load issues about **66 segment prefetches**
plus ~44 chunks. They all succeed, they are what makes navigation instant, and
they are cached by the CDN. That is prefetching working, not a defect. There is
nothing here to fix.

**The preview cannot exercise the API** (§1). Either add the preview domain to
the backend's allowed origins, or accept that preview deployments are for
layout review only. A deployment decision, not a code change, and the owner's
to make.

**No frontend tests exist**, at baseline or now, so no regression suite backs
any of this.

**Coverage is three workflows, not all 54 routes.** The other screens were
verified by build, types, guard and earlier targeted measurement — not by
working through them on real data. Given that this pass found a 64-cell defect
on screens nobody had opened, the untested routes may hold similar things.

**31 guard warnings** remain — per-file status colour maps not yet moved to
`lib/status.ts`. Warnings, not errors, and the count is unchanged.

## 7. Scope and safety

| Constraint | Status |
|---|---|
| Do not merge PR #35 | **Held** — not merged |
| Do not modify master | **Held** — still at `45739db`, 18 behind the branch, 0 ahead |
| Do not deploy to production | **Held** — only the PR branch was pushed; Cloudflare previews build per branch automatically and are not production |
| Do not modify production DB, backend config or schema | **Held** — the CORS limit was diagnosed and deliberately **not** fixed |
| Do not perform destructive or irreversible actions | **Held** — no mutating control was used |
| Do not expand scope | **Held** — the prefetch 404s were reported, not fixed |

## 8. Commits added by this pass

| | |
|---|---|
| `de4ffa5` | 64 cells that rendered with no padding at all |
| `7be6228` | targets on the inventory and product screens |

Both on top of the merge-readiness work (`7defb59`).
