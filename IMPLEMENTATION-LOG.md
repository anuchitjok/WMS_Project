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
