# Checkpoint — frontend test suite

Paused 22 Dec 2026 at the user's request. Resume on "resume".

## Where it stands

Branch **`claude/frontend-tests`**, head **`a857bb8`**, pushed, 0 uncommitted.
Base: master `3b3273c`. **No PR opened yet — that is the next step.**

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

## Next steps on resume

1. Open the PR for `claude/frontend-tests` (base master) — not yet created
2. Watch CI: the new workflow runs for the first time on that PR, so expect to
   fix workflow issues (it has never executed)
3. The Cloudflare check will also run as usual
4. Merge only on the user's say-so

## Verified before pausing

`npm ci` from a clean tree → `check:all` (i18n OK, guard 329 files 0 errors,
tsc pass, 70 tests pass) → `npm run build` compiled in 12.4s.

## Not covered, deliberately

jsdom has no layout engine, so target sizes, overflow and contrast cannot be
tested here — every measurement would read 0 and pass while the page is broken.
Those stay with `check-design-system.mjs` and the browser pass.
