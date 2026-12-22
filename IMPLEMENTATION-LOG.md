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

