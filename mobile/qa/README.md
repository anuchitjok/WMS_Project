# Mobile integration checks

These scripts call a **local** WMS API with seeded data and assert the exact
contracts the mobile screens depend on. They are how a claim like "the picking
screen is wired" gets evidence without a device in hand.

They must never be pointed at production: they create and complete receipts,
confirm picks and move stock.

## Setting up a local API

The workstation has no Docker and cannot reach Supabase, so the database is
PGlite (real PostgreSQL 17, in-process) served over a socket:

```powershell
# 1. a local Postgres on 127.0.0.1:5433
npm i @electric-sql/pglite@0.3.15 @electric-sql/pglite-socket@0.0.20
node server.mjs      # PGlite.create('./data') + PGLiteSocketServer port 5433

# 2. schema + data
cd backend
npx prisma db push --accept-data-loss --url "postgresql://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable"
node -r ./pool1.qa.cjs node_modules/ts-node/dist/bin.js -r tsconfig-paths/register prisma/seed.ts
# then seed-rbac.ts and seed-demo.ts the same way

# 3. the API, pinned to one connection (PGlite serves one at a time)
node -r ./pool1.qa.cjs dist/src/main.js
```

`pool1.qa.cjs` subclasses `pg.Pool` with `max: 1`. Without it the pool opens
several connections and PGlite stalls.

## Running

Run them through the runner, from `mobile/`:

```powershell
node qa/run-all.mjs
```

It signs in **once** as `admin` and once as `wm_manager` and passes the tokens
down as `QA_TOKEN` / `QA_TOKEN_MANAGER`. That matters: `POST /auth/login` is
throttled to 5 attempts a minute per IP (`@Throttle` in `auth.controller.ts`),
so suites that each sign in for themselves cannot be run back to back — they
start getting 429 and then 401 on everything, which looks like a broken app and
is not. The runner also refuses any API URL that is not localhost.

A single suite still runs on its own (`node qa/integration-pr3.mjs`); it signs
in itself when no token is supplied.

**Reseed before a run you intend to compare.** The suites consume seed data:
they complete receipts, declare stock DOA, raise relocation requests and close
tasks.

```powershell
cd ..ackend
$env:x=1; # see .env.qa for DATABASE_URL / DIRECT_URL
node -r ./pool1.qa.cjs node_modules/ts-node/dist/bin.js -r tsconfig-paths/register prisma/seed-demo.ts
```

Last clean run (4 Dec 2026, after a reseed): **118/118 assertions, 5/5 suites
green** — 18 contracts, 23 screens, 15 RBAC, 41 PR 3, 21 scan.

## What they cover

- `integration-contracts.mjs` — login, the permissions payload, barcode lookup,
  and that the retired write paths (stock transfer, cycle count, direct
  inventory edits) really do answer 410 Gone.
- `integration-screens.mjs` — the calls each PR 2 screen makes, in the shape it
  makes them.
- `integration-rbac-and-writes.mjs` — warehouse scoping across two users, the
  receiving inspect/verify pair including the replay refusal, put-away slot
  validation, and that an undeclared request field is rejected.
- `integration-pr3.mjs` — the PR 3 screens: the approval queue and its decision,
  notifications, cycle count as history plus its retired writes, DOA declaration
  and RTV, the relocation request (product → row → destination → raise), packing,
  and handover including that a closed task refuses a second handover.
- `integration-scan.mjs` — the scan module PR 4 is built on: the parser's
  vocabulary (canonical `TYPE|value`, GS1 AIs, bare codes), that refusals arrive
  as **200 with a result code** rather than an HTTP error, `clientScanId`
  idempotency on both `/scan` and `/scan/batch`, and that the device id the app
  generates is stored on the ScanEvent.

## The demo seed is random

`prisma/seed-demo.ts` draws fulfillment task statuses at random, so one reseed
gives two `PICKING` tasks and the next gives none. Assertions that depend on a
particular task state therefore state the *invariant* rather than the state: a
pick lands once or is refused; packing starts or is refused with the reason. A
suite that insisted on finding a `PICKING` task would fail on half the reseeds
and tell you nothing about the app.

## What the demo seed cannot reach

Two things the suites deliberately assert *around*, because the seed cannot
produce them — both are seed-data limits, not app defects:

- **Picking an open line, end to end.** Every `PICKING` task in the demo seed
  already has `qtyPicked == qtyRequested`, and its stock rows are already
  `PICKED`. `PATCH .../advance` therefore answers 409 (`expected RESERVED or
  PICKING`), so no task ever reaches `PICKED`. The suites assert the invariant
  that *is* reachable: a pick lands once or is refused, never applied twice.
- **Completing packing.** Because nothing reaches `PICKED`, `packing/start` is
  refused on seed data, so the full start → cartons → complete chain cannot be
  driven from a fresh seed. It was exercised against a task that had been moved
  to `PACKING` by hand: start 201, carton count / weight saved 200, and
  `complete` correctly refused with 409 *"3 line(s) have no confirmed pick"*.
  The suite asserts the guard instead.

Approving a request also cannot be driven through to allocation: every pending
request in the seed has a stock shortage, so `approve` answers 400 with the
shortfall named. The suite asserts that message rather than pretending it passed.

## A backend fix this work required

`prisma/demo-cleanup.ts` did not clear `RelocationLine` / `RelocationRequest`,
so once any relocation had been raised against demo stock — which the Relocate
screen does — reseeding failed with `RelocationLine_stockItemId_fkey`. The
cleanup now removes those requests before the stock rows. Dev seed script only;
nothing production touches it.

Note on scope: `wm_manager` is assigned one warehouse and legitimately sees
almost nothing in the demo seed (2 stock rows, 0 receipts) while `admin` sees
150 and 50. A list that looks empty under a scoped user is the scope working,
not a broken screen.
