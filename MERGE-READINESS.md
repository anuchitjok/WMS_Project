# PR #35 — Merge Readiness Report

**Branch** `claude/wms-uiux-audit-c94e39` → `master`
**Head** `68e7f68` · **Base** `45739db` · **Date** 22 December 2026
**Verdict — ready to merge, with one deployment condition in §7.**

The final QA pass was not a formality. It found a release-blocking build
failure, a dead-state leftover and a file that had escaped the entire
transformation. All three are fixed and verified. What follows is the evidence.

---

## 1. What QA found and fixed

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | **Blocker** | CI had been **red on every pushed commit** and nobody had looked. Removing the `shadcn` dependency in P6 broke the build on a clean install | `428ccd9` — dependency restored |
| 2 | **High** | `login.module.css` was never touched by the token codemod or seen by the guard: three contrast failures and 10px type on `/login` | `68e7f68` |
| 3 | Low | `cloneTarget` state on the roles page: written twice, never read | `428ccd9` |
| 4 | Prevention | The guard could not have caught #1 | `55fc0a2` — new rule, proven by simulation |

### 1.1 The blocker, in full

`WMS-UIUX-COMPLETION-REPORT.md` claimed one dependency removed, `shadcn`,
on the evidence "0 imports anywhere in the codebase". The scan read JS/TS
`import` statements only. Nothing imports the module — but `globals.css` line 3
does:

```css
@import "shadcn/tailwind.css";
```

That stylesheet defines the `data-open`, `data-closed`, `data-active`,
`data-disabled` and `data-horizontal` Tailwind variants, **used 51 times**
across the codebase. Every local check stayed green because `node_modules`
still held the package. A fresh install — which is what CI does — fails:

```
CssSyntaxError: globals.css:1:1: Can't resolve 'shadcn/tailwind.css'
```

Two failure modes were in play. The build breaking is the loud one. The quiet
one: had the import resolved while the package was absent from the manifest,
51 class usages would have stopped applying and every dialog and dropdown would
have silently lost its open/closed styling.

**Why no local check caught it.** `tsc`, `next build`, `check:design` and
`check:i18n` all run against the installed `node_modules`. None of them can see
a dependency that is missing from `package.json` but present on disk. The only
check that can is a clean install, and I had not run one before opening the PR.

**Evidence.** Cloudflare Pages on baseline `45739db`: success. On `7f05b8e` and
`d9ef15c`: failure. Reproduced locally by cloning the pushed branch into an
empty directory and running `npm ci && npm run build` — same error. After the
fix, the same clean-clone run completes and prerenders all routes, and CI is
green on `55fc0a2` and `68e7f68`.

**Dependency state after the fix:** `dependencies` and `devDependencies` are
**byte-identical to the baseline**. `package-lock.json` is the baseline file,
untouched — an intermediate regeneration drifted 72 transitive versions and was
discarded rather than shipped. Only the three `check:*` scripts differ.

---

## 2. CI

| Commit | Cloudflare Pages |
|---|---|
| `45739db` baseline | success |
| `7f05b8e` | **failure** |
| `d9ef15c` | **failure** |
| `55fc0a2` after the fix | **success** |
| `68e7f68` head | **success** — `https://be47e995.wms-project.pages.dev` |

The green build also produced something the project had been missing: a real
per-branch **preview deployment**. It exists for every PR and had simply been
failing. It is the closest thing to a staging environment here, and §5 is
measured on it.

## 3. Build, types, guards

Run on the head commit, and again from a clean clone:

| Check | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run build` | pass — 13.1s, 56 static routes |
| `npm run check:design` | pass — 327 files, 0 errors, 31 warnings |
| `npm run check:i18n` | pass — 3,872 keys, TH and ZH 100% |
| `npm ci && npm run build` **from a clean clone** | **pass** (this is the one that was failing) |

Automated tests: **the frontend has none, at baseline or now**
(`find frontend/src -name "*.test.*" -o -name "*.spec.*"` → 0). The backend has
a full suite and was not run, because no backend file is in the diff. Stating
this plainly rather than implying a test pass.

## 4. Diff review

212 files, +11,115 / −6,227. Reviewed for regressions, not just skimmed:

| Area | Result |
|---|---|
| Secrets, keys, tokens introduced | **none** — all matches were the word "token" in design-token comments |
| `dangerouslySetInnerHTML`, `eval`, `innerHTML`, `document.write` | **none added** |
| New runtime dependencies | **none** (one removed, then restored — net zero) |
| Backend / database / schema / `.sql` files touched | **0 files** |
| Exports removed from `lib/api.ts` | **0** |
| Files outside `frontend/` | 5 markdown + `.gitignore` + `.claude/launch.json` |
| Auth and permission logic | styling and error-message changes only; `rolesApi.clone/toggle/remove` call sites unchanged |
| Import casing (Linux is case-sensitive) | 327 files checked, **0 mismatches** |
| Every source file committed | 329 on disk = 329 tracked |
| CSS `@import`s resolving to declared packages | **3 of 3** |
| Duplicate JSX attributes, malformed codemod output, merge markers, stray `console.log` | **none** |
| Unused state introduced | 1, removed. (`editUserBaseline` in `users/page.tsx` is pre-existing, from `af2ebe7` — left alone as out of scope) |

The roles page was read line by line because it is the highest-risk file in the
diff. `window.prompt` → `ConfirmDialog` and `e.message` → `localizeError(e)`;
the permission calls themselves are untouched. `clone(id, name?)` narrows
through `if (!name) return`, and the dialog's `required` flag blocks an empty
confirm.

### 4.1 `cn()` merge behaviour, verified rather than assumed

The P6 `extendTailwindMerge` fix was tested against 12 cases, including that it
does not break standard merging:

| Input | Output | |
|---|---|---|
| `text-primary-foreground text-label` | both kept | the bug that is fixed |
| `text-sm text-label` | `text-label` | two font sizes still collapse |
| `h-8 h-control` | `h-control` | density height wins |
| `h-control h-8` | `h-8` | and the reverse |
| `text-red-500 text-blue-500` | `text-blue-500` | standard merge intact |
| `px-2 px-4` | `px-4` | standard merge intact |

Before the fix, plain `twMerge('text-primary-foreground text-label')` returned
`text-label` alone — the colour silently dropped.

## 5. Accessibility, measured on real data and the real deployment

Not computed from CSS. Measured in a live browser, signed in against the
production API, and on the Cloudflare preview.

| Page / surface | Contrast failures | Targets < 24px | Smallest text | Overflow |
|---|---|---|---|---|
| `/dashboard`, real data, 1440×900 | **0** | **0** | 12px | none |
| `/dashboard`, 390×844 | **0** | **0** | 12px | none |
| `/login` preview deployment, 1440×900 | **0** | **0** | 12px | none |
| `/login` local, 820 and 375 | **0** | **0** | 12px | none |

The disabled Sign In button measures 1.97:1 on an empty form. That is the
inactive state, which WCAG 1.4.3 exempts; enabled it is 5.02:1. Called out
because an automated sweep will flag it.

Chart hues verified by reading the rendered stroke of each donut arc against
the live tokens: `--chart-1` `#15803d`, `-2` `#1d4ed8`, `-3` `#b45309`,
`-4` `#7e22ce`, `-6` `#be123c`. All six clear 3:1 against white (1.4.11).

## 6. Scope and safety

| Constraint | Status |
|---|---|
| Never modify production data | **Held.** Read-only sign-in; no write performed |
| Never deploy without authorization | **Held.** `master` untouched; only the PR branch was pushed. Cloudflare previews build automatically per branch and are not production |
| Never modify DB schemas or API contracts | **Held.** 0 backend, schema or `.sql` files in the diff |
| Do not delete existing functionality | **Held.** 13 deleted components each re-verified unreferenced, including from CSS and JSON this time |
| Avoid unnecessary dependencies | **Held.** Net zero. The guard remains zero-dependency |
| Do not modify production configuration | **Held.** The Render CORS setting was diagnosed and deliberately *not* changed; a local proxy was used instead |
| Do not work outside the PR's scope | **Held.** The one out-of-scope item found (`editUserBaseline`) was reported, not touched |

## 7. The one condition before merging

**No database migration is required** — this PR contains no schema change, so
the migrations-before-merge rule does not apply here.

The condition is different. `master` deploys to production on merge, and the
production backend sets `FRONTEND_URL=https://wms-project.pages.dev`. That is
unchanged by this PR and needs no action — noted only so it is not mistaken for
a regression if the preview URL behaves differently from production.

**What is genuinely unverified:** nobody has used the redesigned app while
signed in beyond the dashboard. The dashboard was exercised against real
production data; the other 53 routes were verified by build, types, guard and
targeted browser measurement, not by a human working through them. A short
pass over the two or three busiest operational screens on the preview URL
before merging would close that gap.

## 8. Known limitations, carried forward honestly

- **No frontend tests exist**, so no regression suite backs this change.
- **Sorting is capped by the API contract** on server-paged tables; left
  unsorted deliberately rather than sorting a single page and misrepresenting
  the data.
- **31 guard warnings** remain — per-file status colour maps that have not yet
  moved to `lib/status.ts`. Warnings, not errors, and unchanged in count.
- **The 7 → 5 navigation regrouping** was deliberately not done; it is a
  product-owner decision.
- **Cold start ~47s** on the free-tier backend is unrelated to this PR.

## 9. Commits

15 commits, `45739db..68e7f68`. The last four are this QA pass:

| | |
|---|---|
| `d9ef15c` | invisible activity count and an undersized link, found on real data |
| `428ccd9` | **restore the shadcn dependency — removing it broke CI** |
| `55fc0a2` | guard rule: fail when CSS imports an undeclared package |
| `68e7f68` | login CSS module — the file both the codemod and the guard were blind to |

Documentation corrected rather than left standing: the audit's F-22, the design
system's dependency claim, the implementation log's P6 table and the completion
report's guardrail row all asserted `shadcn` was removed as unused. Each now
records what the check missed.

---

**Merge decision is the reviewer's.** `master` has not been touched, and
nothing here has been merged or deployed.
