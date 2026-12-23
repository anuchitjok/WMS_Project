# Checkpoint — frontend test suite

**MERGED 23 Dec 2026 — PR #38, master `f3311a3`** (parents `3b3273c` + `cfda984`).
Post-merge checks on master green; production verified. Nothing outstanding.
https://github.com/anuchitjok/WMS_Project/pull/38

## Where it stands

Branch **`claude/frontend-tests`**, base master `3b3273c`, `mergeable: clean`.
11 files, +2603/-38. 0 files under `backend/`, `app/`, `*.sql` or `schema.prisma`.

**Awaiting the user's say-so to merge.** `gh` is absent so the app cannot bind
or watch the PR — CI was read through the GitHub API instead.

### CI, read from the run's own logs (run 51221122997)

```
added 552 packages, and audited 553 packages in 15s
every language has the same keys and placeholders.
design-system check passed - 329 files, 0 errors, 31 warning(s)
[ok] src/lib/status.test.ts                          (39 tests)
[ok] src/lib/utils.test.ts                           (11 tests)
[ok] src/lib/length.test.ts                          (16 tests)
[ok] src/app/(dashboard)/shipment-detail/page.test.tsx (4 tests)
Test Files  4 passed (4)
Tests      70 passed (70)
Compiled successfully in 10.5s
```

The new workflow passed on its first ever execution; Cloudflare Pages also green.

## What is done

A first test suite for the frontend, which had none. 70 tests, 4 files, ~8s.

| File | Tests | Covers |
|---|---|---|
| `src/lib/utils.test.ts` | 11 | `cn()` tailwind-merge config, `hasUnsavedChanges` |
| `src/lib/length.test.ts` | 16 | m/cm/mm conversion, rounding, the precision contract |
| `src/lib/status.test.ts` | 39 | all 27 statuses → tone, every tone renders |
| `src/app/(dashboard)/shipment-detail/page.test.tsx` | 4 | the stuck-skeleton regression |

Plus `.github/workflows/frontend-checks.yml` — the repo had no CI but the
Cloudflare build, which asserts nothing. Runs `npm ci` → `check:all` → `build`.

## Every test was proved by breaking the code

- Remove the `extendTailwindMerge` config → **4 fail**, "expected 'text-label'
  to contain 'text-primary-foreground'" (the real 3.56:1 contrast bug)
- Revert the `/shipment-detail` one-liner → **4 fail**, "Unable to find /not found/i"
- Delete `DAMAGED` from the tone table → **3 fail**, "expected 'neutral' to be 'danger'"
- Add a status to the type union → **tsc fails in the test file** (the `satisfies` guard)
- Plant a raw palette class in real UI → design guard still **exits 1**

## Decisions worth remembering

- **No `@vitejs/plugin-react`** — its current major needs `@babel/core` 8, the
  project is on 7 via `shadcn`. esbuild compiles TSX from tsconfig without it.
- **Vitest pinned `~4.0.18`** — `^4` resolves to 4.1.12 which trips an npm
  `edgesOut` tree bug here; 5.x needs `@types/node` 26 vs the project's 20.
- **No `@testing-library/jest-dom`** — v8 demands Vitest 5.
- **Guard skips `*.test.ts(x)`** — `utils.test.ts` feeds `cn()` raw palette
  classes deliberately. Verified the guard still catches real UI violations.
- 5 dev dependencies added, **runtime dependencies unchanged**; lockfile drift
  limited to 4 patch bumps (nanoid, picomatch, postcss, source-map-js).

## Two of my expectations were wrong, the code was right

- `roundTo(-1.235, 2)` is `-1.23` — `Math.round` goes toward +Infinity
- 12.34 mm cannot round-trip: storage is cm at 2dp, so it reads back 12.3 mm

Both now assert what the code actually guarantees, and the precision contract
is documented in the test for the first time.

## Done

Merged, post-merge CI green on master, production verified: 6/6 routes 200,
backend `status: ok` / `database: up` (first call hit the known Render cold
start; warm call 0.24s). Confirmed by diff against `3b3273c` that the merge
changed **no application code and no runtime dependency**.

## Verified before pausing

`npm ci` from a clean tree → `check:all` (i18n OK, guard 329 files 0 errors,
tsc pass, 70 tests pass) → `npm run build` compiled in 12.4s.

## Not covered, deliberately

jsdom has no layout engine, so target sizes, overflow and contrast cannot be
tested here — every measurement would read 0 and pass while the page is broken.
Those stay with `check-design-system.mjs` and the browser pass.
