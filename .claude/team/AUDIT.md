# HSNT WMS — System Audit for the Agent Team

Snapshot taken 27 Oct 2026 on branch `claude/wms-ai-agent-team-ae6602` (base `master` @ `1e30482`).
Read-only audit; nothing in the codebase was changed. Treat this as a map, and verify against the code.

> **สรุปภาษาไทย:** ระบบมี 3 แอป (Backend NestJS, Web Next.js, Mobile Expo) ใช้ฐานข้อมูล PostgreSQL ตัวเดียว
> (Supabase ที่เป็น Production และทุก branch ใช้ร่วมกัน) จุดเสี่ยงสูงสุดคือกลุ่มโมดูลที่ขยับสถานะสต็อก
> ซึ่งใช้ helper กลางตัวเดียว (`common/stock-state.ts`) และ schema กลางไฟล์เดียว (`schema.prisma`)
> จึงแบ่งทีมตามขอบเขตไฟล์ไม่ให้ทับกัน และห้าม Agent ทุกตัวแตะฐานข้อมูลจริง

## 1. Applications

| App | Path | Stack | Notes |
|---|---|---|---|
| Backend API | `backend/` | NestJS 11, Prisma 7 (`@prisma/adapter-pg`), PostgreSQL, JWT/Passport, Socket.IO, exceljs, pdfkit + bwip-js | Global prefix `/api`, 37 modules, 34 controllers. Deployed on Render (`npm run start:prod` → `dist/src/main`). |
| Web | `frontend/` | Next.js 16.2 (static export), React 19, Tailwind 4, shadcn v4 on Base UI, Zustand, TanStack Table | Deployed on Cloudflare Pages. All HTTP through `src/lib/api.ts` (~770 lines). No lint setup. |
| Mobile | `mobile/` | Expo 56, RN 0.85, expo-router, react-query, axios, nativewind | 9 operation screens (receiving, putaway, picking, packing, handover, transfer, cycle-count, DOA/RTV, approval) plus home, notifications, settings. |
| DB history | `database/schema/` | Hand-written additive SQL `00`–`20` | Applied by hand; ORM view is `backend/prisma/schema.prisma` (45 models). |
| Legacy | `app/` | FastAPI prototype | Frozen, not deployed. |

## 2. Backend modules by domain → owner agent

| Domain | Modules (`backend/src/…`) | Owner |
|---|---|---|
| Identity & access | `auth` (JWT, `access.ts` rules, guards), `rbac` (permission cache), `roles`, `users` | wms-backend |
| Master data | `products`, `warehouse`, `warehouse-master`, `warehouse-layout` | wms-backend |
| Platform | `settings`, `notifications`, `audit`, `realtime`, `config`, `prisma`, `sla`, `approval` (engine, flag OFF) | wms-backend |
| Reporting & docs | `dashboard`, `reports`, `documents`, `labels`, `dataio` (Excel import/export) | wms-backend |
| Inbound | `receiving`, `putaway`, `scan` | wms-stock |
| Inventory control | `inventory`, `transfer`, `adjustment`, `cycle-count` | wms-stock |
| Outbound | `requests` (withdrawal + legacy approval reservation), `fulfillment`, `fulfillment2`, `shipment` | wms-stock |
| Returns / exceptions | `rma`, `rtv`, `doa`, `unused`, `scrap` | wms-stock |
| Shared stock helpers | `common/stock-state.ts`, `inventory-metrics.ts`, `shipped-unit-resolver.ts`, `location.dto.ts` | wms-stock |
| Shared infra helpers | `common/filters`, `common/interceptors`, `validation.ts`, `spreadsheet.ts` | wms-backend |
| Feature flags | `common/feature-flags.ts` | protected (user approval) |

## 3. Dependencies that matter for splitting work

- **Every module → `auth` + `prisma`.** Access rules for all write endpoints sit in `auth/access.ts`
  (51 `@Access(...)` uses). A stock endpoint that needs a new rule is a two-agent change (stock + backend).
- `requests` → `approval`, `fulfillment`, `inventory`, `notifications` — the busiest junction.
- `fulfillment` ↔ `inventory` (fulfillment imports `InventoryModule`; inventory imports `fulfillment/services/task-state`).
- `scan` → `fulfillment` (scan SHIP reuses `dispatchInTx`); `labels` → `scan` (barcode formats).
- `inventory`, `receiving`, `putaway`, `rma`, `doa`, `unused`, `scan`, `requests`, `notifications` → `realtime`.
- **Single files many agents depend on:** `schema.prisma` (wms-database), `auth/access.ts` and
  `app.module.ts` (wms-backend), `common/stock-state.ts` (wms-stock), `frontend/src/lib/api.ts` (wms-frontend).
  Each has exactly one owner; others request changes through wms-lead.

## 4. Business rules and invariants

1. **Stock lifecycle** (`StockStatus`): PENDING_RECEIVING → PENDING_INSPECTION → AVAILABLE → RESERVED → PICKING →
   PICKED → PACKED → READY_FOR_PICKUP → SHIPPED / ISSUED_TO_RMA → CONSUMED / RETURNED_UNUSED / RTV_PENDING → RTV_SHIPPED.
   Side states QUARANTINE, DAMAGED, DOA. Finals: CONSUMED, CLOSED, CANCELLED, RTV_SHIPPED.
2. **Atomic transitions:** `transitionStock()` = compare-and-set `updateMany` with a from-status guard; a race → 409.
   Used in 10 files. Bypassing it is the #1 review red flag.
3. **Serial vs bulk:** serial = one row per unit, never split; bulk rows split via `splitStockRow` on partial reserve/issue.
4. **Reservation:** legacy approval reserves with `FOR UPDATE SKIP LOCKED` (`requests.service.ts`); `lockApprovalPool`
   releases/consumes; cancel/reject/finish must release (stuck-reservation fix in PR #6). `ENABLE_UNIFIED_RESERVATION` stays OFF.
5. **Goods issue:** `dispatchInTx` is the single path (handover + scan SHIP).
6. **Access:** DB permission matrix canonical; legacy `UserRole` list only for users without DB roles; SUPER_ADMIN bypass
   and immutable; privilege-escalation guard; warehouse scoping by `UserWarehouse`.
7. **Products:** `isActive === (productStatus === 'ACTIVE')`; INACTIVE/DISCONTINUED disappear from receiving and request pickers.
8. **Data I/O:** column headers are parsed by name — never rename them. Partial import in a transaction, MAX_ROWS 5000.
9. **Audit:** admin, security and stock mutations write `AuditLog` (35 files reference it).

## 5. Environment risks (why the guards exist)

| Risk | Consequence | Guard |
|---|---|---|
| `backend/.env` points at the **live shared Supabase** | any seed, push, legacy test script or local backend write hits production data | bash guard blocks prisma db/migrate/seed, `*-test.js`, backend start, mutating curl, prod hosts |
| Branches diverged on the shared DB | `prisma db push` would drop columns other branches use | only additive SQL files; create-only for existing SQL |
| One owner per hot file | parallel agents overwriting each other | scope guard + `ownership.json` |
| Worktrees share `node_modules` (junction) | `npm install` in one worktree changes all | dependency commands blocked; user installs |
| Free-tier Supabase pauses after 7 idle days | "can't log in" looks like a bug | not an agent concern; check `/api/health` |

## 6. Verification toolbox (safe)

- Backend: `npx tsc --noEmit -p backend/tsconfig.json`; `cd backend && npx jest` (10 spec files; baseline: `app.controller.spec.ts`
  fails with a pre-existing DI error); `cd backend && npm run test:integration` (4 suites on in-memory PGlite).
- Frontend: `npx tsc --noEmit -p frontend/tsconfig.json` (no lint).
- Mobile: `npx tsc --noEmit -p mobile/tsconfig.json`.
- Browser QA needs the full stack against a non-production DB — not available to agents today.

## 7. Gaps noticed (not fixed — report only)

- No frontend or mobile automated tests; QA can only typecheck those today.
- The legacy `backend/*-test.js` suites are the only end-to-end tests and they need a live DB; a PGlite-backed
  e2e harness would let agents verify full flows safely.
- No root `CLAUDE.md`; project conventions live in `frontend/AGENTS.md`, `mobile/AGENTS.md` and this team folder.
