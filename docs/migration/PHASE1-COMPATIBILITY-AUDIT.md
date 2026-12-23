# Phase 1 — Architecture & Compatibility Audit
**WMS Technology Migration → Microsoft Enterprise Stack**

| | |
|---|---|
| วันที่ | 17 ธันวาคม 2026 |
| Baseline | `master` @ `45739db` |
| ขอบเขต | สำรวจโค้ดทั้ง repo ก่อนแก้ไขใดๆ — **ยังไม่มีการแก้โค้ดในเฟสนี้** |
| สถานะ | ✅ Audit เสร็จ — รอ review ก่อนเข้า Phase 2 |

---

## 1. สรุปผู้บริหาร (Executive Summary)

WMS ปัจจุบันเป็น **3 โปรเจกต์แยกกัน** (NestJS API + Next.js web + Expo mobile) ที่คุยกันผ่าน REST/JSON
อย่างชัดเจนอยู่แล้ว ซึ่งเป็นผลดีมากต่อการย้ายไป Microsoft stack เพราะ **สัญญา (contract) ระหว่างชั้นต่างๆ
ถูกแยกไว้แล้ว** งานหลักจึงกระจุกอยู่ที่ backend และ database เท่านั้น

ข้อค้นพบที่สำคัญที่สุด 5 ข้อ:

1. **Frontend ไม่ต้องเขียนใหม่ และพร้อมขึ้น IIS อยู่แล้ว** — `next.config.ts` ตั้ง `output: "export"`
   อยู่แล้ว, ไม่มี Route Handler, ไม่มี middleware, ไม่มี Server Action, ไม่มี dynamic route
   → build ออกมาเป็น static HTML/JS ล้วน วางบน IIS ได้ตรงๆ **ไม่ต้องติดตั้ง Node.js บน Windows Server**
2. **ไม่มี Supabase Auth และไม่มี Supabase Storage** — Supabase ถูกใช้เป็น "PostgreSQL ที่ host ไว้"
   เท่านั้น (อ้างถึงแค่ comment ใน `prisma.service.ts`) Authentication เป็น JWT ที่เขียนเองทั้งหมด
   → ตัด Supabase ออกได้โดยแทบไม่กระทบโค้ด
3. **ไม่มีการเก็บไฟล์ลง disk หรือ object storage เลย** — ไฟล์อัปโหลด (Excel) ประมวลผลใน memory,
   โลโก้บริษัทเก็บเป็น `Bytes` ในฐานข้อมูล → ไม่มีงาน migrate storage, ไม่ต้องตั้ง file share/permission ซับซ้อน
4. **งานหนักที่แท้จริงอยู่ที่ backend** — 45 modules, 43 controllers, 64 services, **387 REST endpoints**,
   ~50,000 บรรทัด TypeScript ที่ต้องแปลงเป็น C# — นี่คือ 60–70% ของ effort ทั้งโครงการ
5. **ความเสี่ยงอันดับ 1 ไม่ใช่ขนาดงาน แต่เป็นความต่างเชิงพฤติกรรมของฐานข้อมูล** 2 เรื่อง:
   (ก) **Collation / case-sensitivity** — PostgreSQL เปรียบเทียบ string แบบ case-sensitive,
   SQL Server ค่า default เป็น case-**insensitive** ซึ่งจะทำให้ unique index ที่เคยยอมรับ
   `A01` กับ `a01` พร้อมกัน กลายเป็นชนกัน (ย้ายข้อมูลไม่ขึ้น) และ logic การค้นหาเปลี่ยนพฤติกรรมเงียบๆ
   (ข) **Row-level locking** — โค้ด inventory พึ่ง `SELECT … FOR UPDATE [SKIP LOCKED|NOWAIT]` และ
   `pg_advisory_xact_lock` รวม 26 จุด ซึ่งเป็นหัวใจของการกันของชนกัน ต้องแปลงเป็น table hint
   (`UPDLOCK, ROWLOCK, READPAST`) และ `sp_getapplock` อย่างระมัดระวัง — ทั้งสองเรื่องมีทางแก้ตรงตัว
   แต่พลาดแล้วเป็นบั๊กเงียบที่ทดสอบจับยาก

**บทสรุป: ย้ายได้จริง ไม่มีอะไร BLOCKED แบบปิดประตู** มี 12 ข้อที่ต้องให้ IT ยืนยัน (หัวข้อ 8)
และประเมิน effort ที่ **~190–275 person-days** (≈ 4–7 เดือนปฏิทิน ขึ้นกับจำนวนคน) ดูรายละเอียดใน
`MIGRATION-PLAN.md`

---

## 2. สถาปัตยกรรมปัจจุบัน (As-Is)

```
┌──────────────────┐   REST /api/*   ┌────────────────────┐   Prisma 7 +    ┌──────────────┐
│ Next.js 16       │ ──────────────► │ NestJS 11          │ ──adapter-pg──► │ PostgreSQL   │
│ React 19 / TS    │ ◄────────────── │ Node 24 / TS 5.7   │                 │ (Supabase)   │
│ output: export   │   Socket.IO     │ 387 endpoints      │                 │ 74 tables    │
│ 54 pages (SPA)   │ ◄──────────────►│ 45 modules         │                 └──────────────┘
│ Cloudflare Pages │                 │ Render.com         │
└──────────────────┘                 └────────────────────┘
                                              ▲
┌──────────────────┐   REST + axios           │                 ┌─────────────────────────┐
│ Expo 56 / RN     │ ─────────────────────────┘                 │ SMTP (nodemailer)       │
│ expo-router      │                                            │ ← เป็น integration เดียว │
│ 13 screens       │                                            └─────────────────────────┘
└──────────────────┘
```

### 2.1 ตัวเลขจริงจากการสำรวจ

| ส่วน | ตัวเลข |
|---|---|
| Backend — ไฟล์ `.ts` | 331 ไฟล์ / **49,943 บรรทัด** |
| Backend — modules / controllers / services / DTO files | 45 / 43 / 64 / 23 |
| Backend — REST endpoints | **387** (GET 177, POST 109, PATCH 78, DELETE 18, PUT 5) |
| Backend — unit tests | 74 ไฟล์ `.spec.ts` / **12,253 บรรทัด** |
| Backend — integration tests | 21 ไฟล์ `.int-spec.ts` + 1 e2e |
| Database — Prisma schema | 2,075 บรรทัด / **74 models** / **31 enums** |
| Database — indexes & constraints | 99 `@@index`, 51 `@unique`, 15 `@@unique`, 29 `onDelete` |
| Database — raw SQL call sites | **65 จุด ใน 29 ไฟล์** |
| Database — `$transaction` call sites | **123 จุด** |
| Frontend — ไฟล์ `.tsx` / pages | 188 / **54 pages** |
| Frontend — client components | 162 จาก 188 (86%) |
| Frontend — Route Handlers / middleware / Server Actions | **0 / 0 / 0** |
| Mobile — screens | 13 (Expo Router) |
| Frontend/Mobile automated tests | **0** ⚠️ |

### 2.2 โมดูล backend ทั้งหมด (45)

`adjustment` `approval` `audit` `auth` `common` `company` `config` `containers` `cycle-count`
`dashboard` `dataio` `doa` `documents` `fulfillment` `fulfillment2` `inventory` `labels`
`master-data` `mrp` `notifications` `planning` `prisma` `products` `putaway` `rbac` `realtime`
`receiving` `relocation` `reports` `requests` `rma` `roles` `rtv` `scan` `scrap` `settings`
`shipment` `sla` `thai-address` `transfer` `unused` `users` `warehouse` `warehouse-layout`
`warehouse-master` `warranty`

### 2.3 Route prefixes (41 controllers ที่มี prefix)

`adjustment` `approvals` `audit` `audit/retention` `auth` `company-profile` `containers`
`cycle-count` `dashboard` `doa` `documents` `fulfillment` `fulfillment2` `inventory` `io`
`labels` `master-data` `mrp` `notifications` `planning` `products` `putaway` `receiving`
`relocations` `reports` `requests` `rma` `roles` `rtv` `scrap` `settings` `shipments` `sla`
`thai-addresses` `transfer` `unused` `users` `warehouse` `warehouse-layout` `warehouse-master`
`warranty` — ทั้งหมดอยู่ใต้ global prefix `/api`

---

## 3. ตารางจำแนกองค์ประกอบ (RETAIN / REPLACE / MODIFY / BLOCKED)

### 3.1 Frontend & Mobile

| องค์ประกอบ | ปัจจุบัน | ผลจำแนก | เหตุผล / สิ่งที่ต้องทำ |
|---|---|---|---|
| Next.js app (54 pages) | Next 16 / React 19 | **RETAIN** | `output: "export"` อยู่แล้ว → static files ล้วน IIS เสิร์ฟได้ตรงๆ |
| UI components / design system | shadcn + Tailwind 4 | **RETAIN** | ไม่แตะ |
| 3D warehouse view | three / react-three-fiber | **RETAIN** | ทำงานฝั่ง browser ทั้งหมด |
| i18n (EN/TH/ZH) | `src/i18n` | **RETAIN** | ไม่แตะ |
| API base URL | `NEXT_PUBLIC_API_URL` | **MODIFY** | ชี้ไปที่ IIS; แนะนำ same-origin `/api` |
| Realtime client | `socket.io-client` | **REPLACE** | Socket.IO ไม่มีฝั่ง server บน ASP.NET Core → เปลี่ยนเป็น `@microsoft/signalr` |
| Token storage | `localStorage['wms_token']` | **MODIFY** | ใช้ได้ต่อ แต่ควรทบทวนเป็น HttpOnly cookie (ดู §7.2) |
| Cloudflare Pages | production host | **REPLACE** | → IIS static site |
| Expo mobile app | Expo 56 / RN 0.85 | **RETAIN** | ใช้ axios + REST ล้วน |
| Mobile API base URL | `EXPO_PUBLIC_API_URL` | **MODIFY** | ชี้ไป IIS + ต้องมี cert ที่มือถือเชื่อถือ (ดู §8) |
| Frontend/Mobile tests | ไม่มี | **MODIFY** | ต้องเพิ่ม smoke test เพื่อพิสูจน์ parity (Phase 6) |

### 3.2 Backend

| องค์ประกอบ | ปัจจุบัน | ผลจำแนก | เหตุผล / สิ่งที่ต้องทำ |
|---|---|---|---|
| HTTP framework | NestJS 11 | **REPLACE** | → ASP.NET Core 10 Web API (Controllers) |
| Dependency Injection | Nest IoC | **REPLACE** | → `Microsoft.Extensions.DependencyInjection` (แนวคิดเดียวกัน) |
| Controllers (43) | `@Controller`/`@Get` | **REPLACE** | → `[ApiController]` + `[HttpGet]` — mapping ตรงตัว |
| Services (64) | Nest providers | **REPLACE** | → C# application services (งานหนักสุดของโครงการ) |
| DTO + validation | class-validator | **REPLACE** | → DataAnnotations + FluentValidation (ต้องคง error shape) |
| ORM | Prisma 7 | **REPLACE** | → EF Core 10 + SQL Server provider |
| Raw SQL (65 จุด) | `$queryRaw` | **REPLACE** | → `FromSql`/`ExecuteSql` + เขียน SQL ใหม่เป็น T-SQL (ดู §5) |
| Transactions (123 จุด) | `$transaction` | **REPLACE** | → `IDbContextTransaction` / `TransactionScope` + retry on deadlock |
| AuthN | passport-jwt + passport-local | **REPLACE** | → `JwtBearer` + custom login endpoint |
| Password hashing | `bcryptjs` cost 10–14 | **RETAIN (algo)** | **hash เดิมใช้ต่อได้** — `BCrypt.Net-Next` verify `$2a/$2b` ได้ → ผู้ใช้ไม่ต้องรีเซ็ตรหัส |
| AuthZ / RBAC | `@Access()` + 48 access keys + role grants + warehouse scope | **REPLACE** | → Policy-based authorization + `IAuthorizationHandler` — logic ต้องย้ายแบบ 1:1 |
| Token blocklist | ตาราง + cron รายชั่วโมง | **REPLACE** | → `BackgroundService` |
| Realtime gateway | Socket.IO + JWT handshake + permission rooms | **REPLACE** | → SignalR Hub + Groups (แนวคิด room ตรงกัน) |
| Scheduled jobs (3 ตัว) | `@nestjs/schedule` `@Cron` | **REPLACE** | → `BackgroundService` + `PeriodicTimer` (ไม่ต้องใช้ Hangfire/Quartz) |
| Rate limiting | `@nestjs/throttler` | **REPLACE** | → `Microsoft.AspNetCore.RateLimiting` (built-in) |
| Security headers | `helmet` | **REPLACE** | → middleware เขียนเอง + `web.config` |
| OpenAPI | `@nestjs/swagger` | **REPLACE** | → `Microsoft.AspNetCore.OpenApi` + Swashbuckle/Scalar |
| Excel import/export | `exceljs` | **REPLACE** | → **ClosedXML** (MIT) — *ไม่* แนะนำ EPPlus (ต้องซื้อ license) |
| PDF (ฉลาก/เอกสาร) | `pdfkit` + ฟอนต์ Sarabun | **REPLACE** | → **QuestPDF** (ต้องตรวจเงื่อนไข license, ดู §8) ต้องฝังฟอนต์ Sarabun เพื่อภาษาไทย |
| Barcode / QR | `bwip-js` | **REPLACE** | → `ZXing.Net` หรือ `BarcodeLib` |
| Email | `nodemailer` (SMTP) | **REPLACE** | → `MailKit` |
| ID generation | `cuid()` ฝั่ง Prisma client | **MODIFY** | ⚠️ ต้องสร้าง cuid ใน C# ให้ format เดิม (เช่น `Visus.Cuid`) ไม่งั้น ID ใหม่กับเก่าคนละรูปแบบ |
| Logging | Nest `Logger` | **REPLACE** | → `ILogger` + Serilog (file sink สำหรับ on-prem) |
| Audit trail | ตาราง + service | **RETAIN (logic)** | logic ย้ายตาม service — โครงสร้างข้อมูลคงเดิม |
| File upload | multer in-memory | **REPLACE** | → `IFormFile` (in-memory เหมือนเดิม) — **ไม่มีงาน storage migration** |
| Render.com | production host | **REPLACE** | → IIS + Kestrel (in-process) |
| Docker Compose | dev/deploy | **REPLACE** | → ตัดทิ้งตามนโยบาย "ไม่เพิ่ม infra" |

### 3.3 Database

| องค์ประกอบ | ปัจจุบัน | ผลจำแนก | หมายเหตุ |
|---|---|---|---|
| RDBMS | PostgreSQL 15+ (Supabase) | **REPLACE** | → Microsoft SQL Server (on-prem) |
| ตาราง (74) / ความสัมพันธ์ | Prisma schema | **MODIFY** | map 1:1 ไป EF Core entities — ห้ามลด/ลบ |
| Enums (31) | PostgreSQL native `ENUM` | **REPLACE** | SQL Server ไม่มี enum → `varchar` + `CHECK` + EF value converter |
| Primary keys (67 ตัว) | `cuid()` text | **MODIFY** | คง type เดิม แต่ต้องตั้ง index strategy ใหม่ (ดู §6.2) |
| Json fields (11) | `Json` / jsonb | **MODIFY** | → `nvarchar(max)` + `OPENJSON` (หรือ `json` type ถ้าเป็น SQL Server 2025) |
| `String[]` (1 ฟิลด์) | PostgreSQL array | **REPLACE** | → delimited string หรือ child table |
| `Bytes` (โลโก้บริษัท) | `bytea` | **MODIFY** | → `varbinary(max)` |
| Partial unique index (1) | `WHERE status <> ALL(ARRAY[...])` | **MODIFY** | → SQL Server **filtered index** (รองรับ) แต่ต้องเขียน predicate ใหม่ |
| CHECK constraints | 1 ตัวบน prod + 21 ตัวในไฟล์ legacy | **MODIFY** | ต้องยืนยันกับ DB จริง (ดู §8 ข้อ 11) |
| Stored procedures / triggers / views | **ไม่มีบน schema ปัจจุบัน** | **RETAIN** | ✅ ไฟล์ `database/schema/00–17` ที่มี 11 function / 47 trigger / 4 view เป็น schema **รุ่นแรกที่เลิกใช้แล้ว**; ไฟล์ 18+ สร้างแต่ `CREATE TYPE` → **ยืนยันกับ prod ก่อน** |
| Sequences / identity | **ไม่ใช้เลย** (0 `autoincrement`) | **RETAIN** | ✅ ลดความเสี่ยงเรื่อง IDENTITY reseed ไปได้ทั้งหมด |
| Decimal / money | **0 `Decimal`** — ใช้ `Float` 83 ฟิลด์ | **MODIFY** | ⚠️ หนี้ทางเทคนิคเดิม: จำนวน/ราคาเป็น floating point — แนะนำ *คง* `float` ในเฟสนี้เพื่อไม่เปลี่ยนพฤติกรรม แล้วแยกเป็นงานต่างหาก |
| DateTime (174 ฟิลด์) | `timestamp(3)` ไม่มี timezone | **MODIFY** | → `datetime2(3)`; ต้องตัดสินใจเรื่อง UTC/local ให้ชัด (ดู §6.3) |
| Supabase connection pooler | `DATABASE_URL`/`DIRECT_URL` | **REPLACE** | → SQL Server connection string + connection pooling ของ ADO.NET |

### 3.4 รายการที่ต้องให้ IT ยืนยัน — **BLOCKED**

ดูหัวข้อ 8 — มี 12 ข้อ ไม่มีข้อใดที่ปิดกั้นการเริ่ม Phase 2 (งาน scaffold + EF model เริ่มได้เลย)
แต่มี 4 ข้อที่ต้องได้คำตอบ **ก่อนสร้าง database จริง**

---

## 4. API Contract Inventory

- **Base path**: `/api` (global prefix) — คงเดิมได้ 100% บน ASP.NET Core
- **Auth**: `Authorization: Bearer <JWT>`, access token อายุ 8 ชม. + refresh token 7 วัน
- **Content type**: JSON ทั้งหมด ยกเว้น upload (`multipart/form-data`) และ export (`xlsx` / `pdf` binary)
- **Error shape**: Nest `HttpException` → `{ statusCode, message, error }` — **ต้องทำ middleware ให้ ASP.NET Core
  ตอบ shape เดียวกัน** ไม่งั้น frontend/mobile ที่อ่าน `message` จะพัง (หนึ่งในงาน Phase 2 ที่พลาดบ่อย)
- **Validation errors**: class-validator คืน `message: string[]` — ASP.NET Core default คืน
  `ProblemDetails` คนละรูปแบบ → **ต้อง override `InvalidModelStateResponseFactory`**
- **Realtime**: Socket.IO namespace + rooms (`perm:inventory`, `perm:request`, `perm:dashboard`,
  `user:{id}`, `wh:{id}`, `wh:*`) payload เป็นแค่สัญญาณให้ client ไป re-fetch → **แปลงเป็น SignalR Groups
  ได้ตรงตัว** แต่ **protocol ฝั่ง client เปลี่ยน → เป็น breaking change ที่ต้องบันทึก**

---

## 5. Raw SQL & Concurrency — จุดเสี่ยงสูงสุดของโครงการ

65 จุดใน 29 ไฟล์ ใช้ SQL ดิบ และเกือบทั้งหมดอยู่ใน **เส้นทางที่ป้องกันของชนกัน** (double allocation,
double receiving, นับสต็อกซ้ำ) จึงต้องแปลงด้วยความเข้าใจ ไม่ใช่แค่แทนคำ

| PostgreSQL idiom | พบ | T-SQL ที่เทียบเท่า | ความเสี่ยง |
|---|---|---|---|
| `SELECT … FOR UPDATE` | 20 จุด | `WITH (UPDLOCK, ROWLOCK, HOLDLOCK)` | 🔴 สูง — ล็อกผิดระดับ = ของชนกันเงียบๆ |
| `FOR UPDATE … SKIP LOCKED` | 4 ไฟล์ | `WITH (UPDLOCK, READPAST, ROWLOCK)` | 🔴 สูง |
| `FOR UPDATE … NOWAIT` | 1 จุด | `WITH (UPDLOCK, ROWLOCK, NOWAIT)` | 🟠 กลาง |
| `pg_advisory_xact_lock(hashtext(...))` | 6 จุด | `sp_getapplock @LockOwner='Transaction'` | 🟠 กลาง — ต้องใช้ string key ตรงๆ แทน hashtext |
| `= ANY(${ids}::text[])` | ~47 จุดที่มี `::` cast | Table-Valued Parameter / `STRING_SPLIT` / `IN` | 🟠 กลาง — กระทบ performance ถ้าทำผิด |
| `DISTINCT ON (…)` | 2 จุด | `ROW_NUMBER() OVER (PARTITION BY …)` | 🟡 ต่ำ |
| `date_trunc()` | 5 จุด | `DATETRUNC()` (SQL 2022+) หรือ `DATEADD/DATEDIFF` | 🟡 ต่ำ — ขึ้นกับเวอร์ชัน (§8 ข้อ 1) |
| `generate_series()` | 1 จุด | recursive CTE หรือ numbers table | 🟡 ต่ำ |
| `ON CONFLICT DO …` | 2 จุด | `MERGE` (ระวังบั๊ก) หรือ try/catch unique violation | 🟠 กลาง — แนะนำ **ไม่** ใช้ `MERGE` |
| `ILIKE` | 1 จุด | `LIKE` + CI collation | 🟡 ต่ำ |
| `to_char()` | 2 จุด | `FORMAT()` / `CONVERT()` | 🟡 ต่ำ |
| enum cast `"status"::text` | หลายจุด | ไม่ต้องแคสต์ (เป็น varchar อยู่แล้ว) | 🟢 ลดลง |

**ข้อสังเกตสำคัญ**: PostgreSQL ใช้ MVCC (reader ไม่บล็อก writer) ส่วน SQL Server ค่า default เป็น
`READ COMMITTED` แบบใช้ lock → **transaction ยาวๆ 123 จุดที่เคยไม่บล็อกใคร อาจเริ่มบล็อกกัน**
→ แนะนำเปิด **`READ_COMMITTED_SNAPSHOT ON`** บน database ใหม่ เพื่อให้พฤติกรรมใกล้ของเดิมที่สุด
(ต้องยืนยันกับ IT — §8 ข้อ 2)

---

## 6. ความต่างเชิงพฤติกรรมที่ต้องตัดสินใจก่อนสร้าง DB

### 6.1 🔴 Collation / Case sensitivity
- PostgreSQL: `WHERE code = 'A01'` **ไม่** match `'a01'`; unique index มองเป็นคนละค่า
- SQL Server default (`SQL_Latin1_General_CP1_CI_AS`): match กัน และ unique index มองเป็นค่าเดียวกัน
- **ผลกระทบ**: ถ้ามีข้อมูลจริงที่ต่างกันแค่ตัวพิมพ์ (location code, product code, SKU, warehouse code)
  → **ย้ายข้อมูลไม่ขึ้น** เพราะชน unique constraint; และถ้าไม่มี → logic ค้นหาจะกลายเป็นหลวมกว่าเดิมเงียบๆ
- **แนะนำ**: ใช้ `Latin1_General_100_CS_AS_SC_UTF8` (case-sensitive) ระดับ database เพื่อคงพฤติกรรมเดิม
  และ **ต้องรัน query สำรวจบน prod ก่อน** ว่ามีค่าที่ชนกันแบบ case-insensitive หรือไม่ (Phase 3, งานแรก)
- ⚠️ Collation ที่เลือกมีผลกับ `ORDER BY` ภาษาไทยด้วย → ต้องทดสอบการเรียงชื่อสินค้าไทย

### 6.2 🟠 Primary key เป็น string (cuid) 25 ตัวอักษร
- SQL Server สร้าง **clustered index** บน PK โดยอัตโนมัติ; cuid เรียงตามเวลาแบบหยาบๆ
  แต่ไม่ monotonic เท่า identity → page split + fragmentation บนตารางใหญ่ (`StockItem`, `AuditLog`, `StockMovement`)
- **แนะนำ**: PK เป็น **non-clustered**, แล้วสร้าง clustered index บน `createdAt`
  หรือใช้คอลัมน์ `bigint IDENTITY` ซ่อนไว้เป็น clustered key (ไม่กระทบ API เพราะไม่ expose)
- ต้องวัดจริงด้วยปริมาณข้อมูล prod ก่อนสรุป

### 6.3 🟠 วันที่และ timezone
- Prisma ใช้ `timestamp(3)` (ไม่มี timezone) และ Node เขียนค่าเป็น UTC
- SQL Server: `datetime2(3)` เก็บได้เหมือนกัน แต่ **ไม่มีการบังคับ UTC** และ `GETDATE()` คืนเวลาเครื่อง
- **แนะนำ**: บังคับ UTC ทุกจุด ใช้ `SYSUTCDATETIME()` แทน `GETDATE()` และกำหนด
  `DateTimeKind.Utc` ใน EF Core value converter ทั้งก้อน — มิฉะนั้นรายงาน/SLA จะเพี้ยน 7 ชั่วโมง
- ⚠️ 66 ฟิลด์ใช้ `@default(now())` และ 39 ฟิลด์ใช้ `@updatedAt` → ต้อง map ให้ครบทุกตัว

### 6.4 🟡 Float สำหรับจำนวนและมูลค่า
- ไม่มี `Decimal` เลยในระบบ — 83 ฟิลด์เป็น `Float`
- PostgreSQL `double precision` ↔ SQL Server `float(53)` เท่ากัน → **ย้ายตรงตัว พฤติกรรมไม่เปลี่ยน**
- บันทึกเป็นหนี้ทางเทคนิคที่ควรแก้แยกต่างหาก (ไม่ใช่ในเฟสนี้ เพราะจะเปลี่ยนพฤติกรรมธุรกิจ)

---

## 7. ความปลอดภัยและ Session

### 7.1 สิ่งที่ย้ายได้ตรงตัว
- bcrypt hash เดิม verify ได้ด้วย `BCrypt.Net-Next` → **ไม่ต้องรีเซ็ตรหัสผ่านใคร** ✅
- กลไก re-hash on login (`needsRehash`) ย้ายตามได้
- JWT access/refresh + token blocklist → `JwtBearer` + `BackgroundService` ล้างของหมดอายุ
- RBAC 48 access keys + role grants + warehouse scoping → policy-based authorization

### 7.2 สิ่งที่ควรทบทวนระหว่างย้าย
- Access token เก็บใน `localStorage` → เสี่ยง XSS; ย้ายขึ้น IIS เป็นโอกาสเปลี่ยนเป็น **HttpOnly + Secure
  + SameSite cookie** โดยเฉพาะถ้าเลือก host แบบ same-origin (`/` + `/api`) ซึ่งทำให้ไม่ต้องใช้ CORS เลย
  → **เสนอเป็นทางเลือก ไม่ใช่งานบังคับ** เพราะกระทบ frontend และ mobile (ต้องคง Bearer สำหรับ Expo)
- CORS ปัจจุบันเป็น allow-list จาก `FRONTEND_URL` → ถ้าใช้ same-origin จะตัดทิ้งได้ทั้งหมด

### 7.3 Secrets ปัจจุบัน (ต้องไม่หลุดเข้า repo)
`DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `SMTP_*`
→ บน Windows Server แนะนำ **Environment variables ระดับ Application Pool** หรือ
`appsettings.Production.json` ที่อยู่นอก publish folder + ACL จำกัดเฉพาะ app pool identity
(ห้าม commit — ข้อ 9 ของ Mandatory Rules)

---

## 8. รายการที่ต้องให้ IT ยืนยัน (BLOCKED / Decisions Required)

| # | เรื่อง | ทำไมต้องรู้ | ต้องรู้ก่อน |
|---|---|---|---|
| 1 | **SQL Server เวอร์ชันและ edition** (2019 / 2022 / 2025, Standard/Enterprise) | มีผลกับ `DATETRUNC`, native `json` type, compression, จำนวน core | Phase 3 |
| 2 | เปิด **`READ_COMMITTED_SNAPSHOT`** ได้หรือไม่ | รักษาพฤติกรรม concurrency เดิม (§5) | Phase 3 |
| 3 | **Collation** ที่อนุญาต (CS vs CI) | 🔴 ความเสี่ยงอันดับ 1 (§6.1) | Phase 3 |
| 4 | วิธีเก็บ connection string / secrets ที่ IT ยอมรับ | Mandatory Rule #9 | Phase 5 |
| 5 | **SQL auth หรือ Windows auth** + service account | เขียน connection string และตั้ง app pool identity | Phase 5 |
| 6 | ต้องการ **AD / Windows SSO** สำหรับ login ผู้ใช้หรือไม่ | ถ้าต้องการ = งานเพิ่มใหญ่ (ไม่อยู่ใน requirement ปัจจุบัน) | Phase 2 |
| 7 | สิทธิ์ติดตั้ง **.NET 10 Hosting Bundle** + เปิด **WebSocket feature** บน IIS | SignalR ต้องใช้ WebSocket; ไม่งั้น fallback เป็น long-polling | Phase 5 |
| 8 | ติดตั้ง **IIS URL Rewrite module** ได้หรือไม่ | จัดการ clean URL ของ static export + redirect HTTPS | Phase 5 |
| 9 | **HTTPS certificate** (internal CA หรือ public) | มือถือ Expo ต้องเชื่อถือ cert ไม่งั้นต่อ API ไม่ได้ | Phase 4/5 |
| 10 | อนุมัติ **license ของ library**: QuestPDF (PDF), ClosedXML (MIT), ZXing.Net | ถ้าไม่ผ่าน ต้องหาทางอื่น/เขียนเอง | Phase 2 |
| 11 | **อ่าน schema ของ prod ได้หรือไม่** เพื่อยืนยันว่าไม่มี trigger/function/view ตกค้าง | audit นี้สรุปจากไฟล์ในโค้ด ยังไม่ได้ยืนยันกับ DB จริง (DB port ถูกบล็อกจากเครื่องนี้) | Phase 3 |
| 12 | **หน้าต่างเวลา downtime** สำหรับย้ายข้อมูล + ปริมาณข้อมูลจริง (row counts) | กำหนดวิธี cutover และ rollback | Phase 3 |

---

## 9. สิ่งที่ *ไม่* พบ — ความเสี่ยงที่ตัดออกไปได้

ข้อดีเหล่านี้ลด effort ลงอย่างมีนัยสำคัญ และควรบันทึกไว้:

- ❌ ไม่มี Supabase Auth / Supabase Storage / Supabase Realtime / Edge Functions / RLS policies
- ❌ ไม่มีการเก็บไฟล์ลง disk หรือ blob storage (ไม่มี storage migration)
- ❌ ไม่มี stored procedure / trigger / materialized view บน schema ปัจจุบัน *(รอยืนยันกับ prod)*
- ❌ ไม่มี sequence / `autoincrement` / IDENTITY
- ❌ ไม่มี PostgreSQL extension ที่ใช้งานจริงใน runtime (`CREATE EXTENSION` อยู่แต่ในไฟล์รุ่นเก่า)
- ❌ ไม่มี external integration อื่นนอกจาก **SMTP** (ไม่มี ERP, ไม่มี payment, ไม่มี 3PL API)
- ❌ ไม่มี message queue / Redis / cache layer แยก
- ❌ ไม่มี Next.js Route Handler / middleware / Server Action (static export ล้วน)
- ❌ ไม่มี multi-tenancy หรือ sharding

---

## 10. Testing Coverage ปัจจุบัน (baseline ที่ต้องรักษา)

| ประเภท | จำนวน | หมายเหตุ |
|---|---|---|
| Backend unit (`*.spec.ts`) | 74 ไฟล์ / 12,253 บรรทัด | mock Prisma เป็นส่วนใหญ่ → **port เป็น xUnit ได้ แต่ต้องเขียน mock ใหม่** |
| Backend integration (`*.int-spec.ts`) | 21 ไฟล์ | รันบน PGlite (local Postgres) → **ต้องเปลี่ยนเป็น SQL Server LocalDB / container** |
| Backend e2e | 1 ไฟล์ + `e2e-test.js` + `hardening-test.js` | smoke ระดับ HTTP |
| Frontend | **0** ⚠️ | ไม่มี regression net เลย |
| Mobile | **0** ⚠️ | ไม่มี regression net เลย |

ชุด integration 21 ไฟล์คือ **สินทรัพย์ที่มีค่าที่สุดสำหรับการพิสูจน์ parity** — แนะนำให้ port ชุดนี้
เป็นลำดับแรกๆ และใช้เป็นเกณฑ์ตัดสินว่าแต่ละ module "ย้ายเสร็จ" จริงหรือยัง

---

## 11. ข้อสรุปและขั้นถัดไป

Phase 1 เสร็จแล้ว ไม่พบรายการที่ทำให้โครงการเดินต่อไม่ได้ ทางเทคนิคที่แนะนำคือ:

1. **เก็บ frontend และ mobile ไว้ทั้งหมด** (เปลี่ยนแค่ config + realtime client)
2. **เขียน backend ใหม่เป็น ASP.NET Core 10** โดยยึด 387 endpoints เดิมเป็น contract ที่ห้ามเปลี่ยน
3. **ย้าย database แบบ schema-first จาก Prisma → EF Core** แล้วจึงย้ายข้อมูลพร้อม reconciliation
4. **Host แบบ same-origin บน IIS site เดียว**: static export ที่ `/` + ASP.NET Core application ที่ `/api`
   → ตัด CORS ทิ้ง, ลด cert เหลือใบเดียว, config ง่ายที่สุด ตรงตามนโยบาย "simple deployment"
5. **รันคู่ขนาน (parallel run)** กับระบบเดิมช่วงหนึ่ง ก่อน cutover — ไม่ big-bang

👉 แผนการดำเนินงาน ลำดับงาน effort และความเสี่ยง อยู่ใน **[MIGRATION-PLAN.md](MIGRATION-PLAN.md)**
