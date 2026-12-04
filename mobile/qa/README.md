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

```powershell
node mobile/qa/integration-contracts.mjs
node mobile/qa/integration-screens.mjs
node mobile/qa/integration-rbac-and-writes.mjs
```

## What they cover

- `integration-contracts.mjs` — login, the permissions payload, barcode lookup,
  and that the retired write paths (stock transfer, cycle count, direct
  inventory edits) really do answer 410 Gone.
- `integration-screens.mjs` — the calls each PR 2 screen makes, in the shape it
  makes them.
- `integration-rbac-and-writes.mjs` — warehouse scoping across two users, the
  receiving inspect/verify pair including the replay refusal, put-away slot
  validation, and that an undeclared request field is rejected.

Note on scope: `wm_manager` is assigned one warehouse and legitimately sees
almost nothing in the demo seed (2 stock rows, 0 receipts) while `admin` sees
150 and 50. A list that looks empty under a scoped user is the scope working,
not a broken screen.
