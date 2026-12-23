# WMS Migration Plan — Microsoft Enterprise Stack
**แผนการดำเนินงานหลังจาก Phase 1 Audit**

| | |
|---|---|
| วันที่ | 17 ธันวาคม 2026 |
| อ้างอิง | [PHASE1-COMPATIBILITY-AUDIT.md](PHASE1-COMPATIBILITY-AUDIT.md) |
| สถานะ | 📋 **รอ review และอนุมัติ — ยังไม่เริ่ม implement** |
| Baseline | `master` @ `45739db` (ระบบเดิมคือ reference ตลอดโครงการ) |

---

## 1. กลยุทธ์หลัก

### 1.1 Parallel Run ไม่ใช่ Big-Bang

ระบบเดิมยังรันบน Render/Cloudflare ต่อไปตลอดโครงการ ระบบใหม่สร้างขึ้นคู่ขนานบน Windows Server
แล้วจึงสลับเมื่อผ่านเกณฑ์ parity ครบ

```
ช่วงที่ 1  ระบบเดิม (prod)  ────────────────────────────────────────────►  ยังใช้งานจริง
ช่วงที่ 2                     ระบบใหม่ (staging IIS) ◄── ข้อมูลสำเนา ──┐
ช่วงที่ 3                     parity test + UAT ────────────────────────┤
ช่วงที่ 4                     cutover (ย้ายข้อมูลรอบสุดท้าย) ──────────►  ระบบใหม่เป็น prod
ช่วงที่ 5  ระบบเดิม = rollback target (เก็บไว้อย่างน้อย 1 เดือน)
```

**เหตุผล**: WMS เป็นระบบที่ถ้าหยุดคือคลังหยุด และ 387 endpoints ไม่มีทางทดสอบครบได้ในหน้าต่าง
downtime เดียว การมีระบบเดิมพร้อมใช้ตลอดคือ rollback strategy ที่ถูกที่สุด

### 1.2 ลำดับการย้าย backend: Contract-First แบบ "ตัดทีละแนวตั้ง"

แทนที่จะย้ายทีละชั้น (controllers ทั้งหมด → services ทั้งหมด → repo ทั้งหมด) ให้ย้าย
**ทีละ domain แบบครบชั้น** (controller + service + EF + tests) เพราะ:
- ได้ของที่ทดสอบ parity ได้จริงเร็วที่สุด
- แพทเทิร์นที่ถูกต้องถูกตั้งขึ้นตั้งแต่ module แรก แล้วใช้ซ้ำกับอีก 44 modules
- ปัญหาเชิงสถาปัตยกรรม (locking, error shape, enum mapping) โผล่ตั้งแต่สัปดาห์แรก ไม่ใช่เดือนที่ห้า

**Module นำร่อง (vertical slice แรก) = `products` + `master-data`** — มี CRUD, import Excel,
validation, RBAC, audit ครบ แต่ไม่มี concurrency logic ซับซ้อน → ใช้ตั้งมาตรฐานทั้งโครงการ

**Module ที่ยากที่สุด = `requests` + `fulfillment` + `inventory`** — รวม `FOR UPDATE`,
`SKIP LOCKED`, advisory lock, transaction ยาว → ย้ายหลังจากแพทเทิร์นนิ่งแล้วเท่านั้น

### 1.3 Deployment ที่เลือก: Same-Origin IIS Site เดียว

```
IIS Site "WMS"  (https://wms.company.local)
│
├── /            → Next.js static export (physical path: C:\inetpub\wms\web)
│                  Static Content handler + URL Rewrite
│
└── /api         → ASP.NET Core 10 Application (C:\inetpub\wms\api)
                   AppPool "WMS-API" (No Managed Code, in-process hosting)
```

**ทำไมแบบนี้**
- ✅ **ไม่ต้องติดตั้ง Node.js บน Windows Server เลย** (frontend เป็น static อยู่แล้ว)
- ✅ ตัด CORS ทิ้งทั้งหมด — frontend กับ API อยู่ origin เดียวกัน
- ✅ ใช้ certificate ใบเดียว, DNS ชื่อเดียว, firewall rule ชุดเดียว
- ✅ เปิดทางเลือกใช้ HttpOnly cookie แทน localStorage ได้ในอนาคต
- ✅ ตรงตามข้อกำหนด "Simple, maintainable deployment without unnecessary infrastructure complexity"
- ⚠️ ข้อแลกเปลี่ยน: deploy frontend/backend พร้อมกันบนเครื่องเดียว — ยอมรับได้สำหรับ on-prem

**Mobile (Expo)** ยิงมาที่ `https://wms.company.local/api` ตัวเดียวกัน → แก้แค่
`EXPO_PUBLIC_API_URL` แต่ **ต้องเข้าถึงจากนอก LAN ได้ด้วย** (ดูข้อตัดสินใจ §6)

---

## 2. แผนงานรายเฟส

### P0 — Foundation & Pilot Slice *(ต้องเสร็จก่อน ถึงจะขยายได้)*

| # | งาน | ผลลัพธ์ที่ตรวจได้ |
|---|---|---|
| P0.1 | สร้าง solution: `Wms.Api`, `Wms.Domain`, `Wms.Infrastructure`, `Wms.Tests` (.NET 10, C# 14) | `dotnet build` ผ่าน |
| P0.2 | Middleware pipeline: exception handler → **error shape เหมือน Nest เป๊ะ**, security headers, rate limiting, Serilog | ยิง error แล้วได้ `{statusCode, message, error}` ตรงกับของเดิม |
| P0.3 | **Validation response override** — `InvalidModelStateResponseFactory` ให้คืน `message: string[]` แบบ class-validator | เทียบ response กับ API เดิมทีละเคส |
| P0.4 | JWT auth: login / refresh / blocklist + **verify bcrypt hash เดิมจาก prod ได้จริง** | test: hash จาก prod verify ผ่าน ✅ |
| P0.5 | RBAC: 48 access keys + role grants + warehouse scoping เป็น authorization policy | port `access.spec.ts` + `warehouse-write-authorization.spec.ts` เป็น xUnit แล้วเขียว |
| P0.6 | **cuid generator ฝั่ง C#** — ID ใหม่ต้อง format เดียวกับของเดิม | unit test ตรวจ format + ความยาว 25 |
| P0.7 | OpenAPI + Swagger UI | `/api/docs` ขึ้น, endpoint ครบตามที่ port แล้ว |
| P0.8 | Test harness: xUnit + SQL Server LocalDB/container + fixture seed | `dotnet test` รันได้จาก CI |
| P0.9 | **Vertical slice: `products` + `master-data`** ครบชั้น พร้อม Excel import | diff response กับ API เดิม 1:1 บนทุก endpoint ของ 2 modules นี้ |

**Gate P0**: ห้ามเริ่ม P2 จนกว่า P0.2, P0.3, P0.4, P0.9 จะผ่าน — นี่คือแพทเทิร์นที่อีก 43 controllers จะลอกไป

---

### P1 — Database Schema (EF Core Model)

| # | งาน | หมายเหตุ |
|---|---|---|
| P1.1 | **สำรวจ prod ก่อน**: row counts ทุกตาราง, ตรวจว่ามี trigger/function/view ตกค้างจริงไหม, และ **หาค่าที่ชนกันแบบ case-insensitive** ในทุก unique column | 🔴 ต้องทำก่อนทุกอย่าง — ผลลัพธ์กำหนด collation |
| P1.2 | ตัดสินใจ **collation** (แนะนำ `Latin1_General_100_CS_AS_SC_UTF8`) + เปิด `READ_COMMITTED_SNAPSHOT ON` | ต้องให้ IT ยืนยัน |
| P1.3 | สร้าง 74 entity classes + 31 enum (varchar + CHECK + value converter) | map 1:1 กับ Prisma — ห้ามลด/เพิ่มฟิลด์ |
| P1.4 | Fluent configuration: 99 index, 51+15 unique, 29 cascade rule, 1 filtered index | ⚠️ SQL Server ไม่ยอมให้มี multiple cascade path → บางความสัมพันธ์ต้องเปลี่ยนเป็น `NoAction` + ลบในโค้ด |
| P1.5 | Value converters: `DateTime` → UTC, `Json` → `nvarchar(max)`, `String[]` → delimited, `Bytes` → `varbinary(max)` | §6.3 ของ audit |
| P1.6 | Index strategy สำหรับ cuid PK (non-clustered PK + clustered บนคอลัมน์อื่น) | วัดกับข้อมูลจริง |
| P1.7 | EF Core migration ตัวแรก + สคริปต์ `--idempotent` สำหรับ IIS deploy | ห้ามใช้ `Database.Migrate()` ตอน startup บน prod |
| P1.8 | **Schema Mapping Report** + **Data Type Mapping Report** (ส่งมอบตามข้อกำหนด Phase 3) | เอกสาร 2 ฉบับ |

**Gate P1**: schema ใหม่สร้างได้จากศูนย์ และ `schema-drift` test (port จาก `schema-drift.int-spec.ts`) เขียว

---

### P2 — Backend Module Migration (งานหลัก 60–70% ของโครงการ)

ย้ายเป็นกลุ่ม เรียงจากง่าย→ยาก เพื่อให้แพทเทิร์นนิ่งก่อนเจอของยาก

| ลำดับ | กลุ่ม | Modules | ความเสี่ยง |
|---|---|---|---|
| 1 | **Master & Admin** | `products`¹ `master-data`¹ `users` `roles` `rbac` `settings` `company` `thai-address` `warehouse` `warehouse-master` `warehouse-layout` | 🟢 ต่ำ |
| 2 | **Inbound** | `receiving` `putaway` `containers` `dataio` | 🟠 กลาง (advisory lock 3 จุด, Excel import) |
| 3 | **Inventory Core** | `inventory` `adjustment` `relocation` `transfer` `scan` `cycle-count` | 🔴 สูง (FOR UPDATE, count lock) |
| 4 | **Outbound** | `requests` `fulfillment` `fulfillment2` `shipment` `approval` `doa` | 🔴 สูงสุด (allocation, SKIP LOCKED, NOWAIT, SoD) |
| 5 | **Reverse Logistics** | `rma` `rtv` `scrap` `unused` `warranty` | 🟠 กลาง |
| 6 | **Analytics & Support** | `dashboard` `reports` `audit` `notifications` `sla` `mrp` `planning` `labels` `documents` | 🟠 กลาง (SQL หนัก, PDF ไทย) |
| 7 | **Cross-cutting** | `realtime` (SignalR), scheduled jobs, email, barcode | 🟠 กลาง |

¹ ทำไปแล้วใน P0.9

**กติกาประจำทุก module** (Definition of Done):
1. ทุก endpoint ของ module ตอบ **status code + JSON shape เหมือนของเดิม** (พิสูจน์ด้วย response diff)
2. Unit test ที่เกี่ยวข้อง port เป็น xUnit แล้วเขียว
3. Integration test ที่เกี่ยวข้อง (จาก 21 ไฟล์) port แล้วเขียวบน SQL Server
4. Raw SQL ทุกจุดในโมดูลนั้นมี **test พิสูจน์พฤติกรรม locking** ไม่ใช่แค่ compile ผ่าน
5. บันทึก breaking change (ถ้ามี) ลง `BREAKING-CHANGES.md`

---

### P3 — Data Migration

| # | งาน | หมายเหตุ |
|---|---|---|
| P3.1 | เขียน ETL: อ่านจาก PostgreSQL → เขียนลง SQL Server ด้วย `SqlBulkCopy` เรียงตาม dependency ของ FK | ⚠️ **SSMA ของ Microsoft ไม่รองรับ PostgreSQL** → ต้องเขียนเอง (เป็น console app .NET) |
| P3.2 | จัดการ enum → varchar, Json → nvarchar, array → delimited, bytea → varbinary ใน ETL | ต้องตรงกับ value converter ของ EF |
| P3.3 | **Reconciliation script**: เทียบ row count ทุกตาราง + checksum ของคอลัมน์สำคัญ + spot-check ธุรกรรม (ยอดสต็อกคงเหลือต่อ location, สถานะ request ที่ค้าง) | 🔴 "schema ย้ายสำเร็จ ≠ ข้อมูลถูก" |
| P3.4 | ซ้อม cutover อย่างน้อย **2 รอบ** บน staging พร้อมจับเวลา | กำหนด downtime window ที่ใช้จริงได้ |
| P3.5 | **Rollback strategy**: ระบบเดิมยังอยู่ + SQL Server backup ก่อน cutover + สคริปต์ชี้ DNS กลับ | เอกสาร + ซ้อมจริง |
| P3.6 | Freeze window: หยุดเขียนบนระบบเดิมระหว่างย้ายรอบสุดท้าย | ประสานกับฝ่ายคลัง |

**Gate P3**: reconciliation ผ่าน 100% บนข้อมูลสำเนาของ prod ก่อน ถึงจะกำหนดวัน cutover

---

### P4 — Frontend & Mobile Compatibility *(งานน้อยที่สุด)*

| # | งาน |
|---|---|
| P4.1 | เปลี่ยน `NEXT_PUBLIC_API_URL` → `/api` (same-origin) หรือ URL ของ IIS |
| P4.2 | **แทน `socket.io-client` ด้วย `@microsoft/signalr`** — แก้เฉพาะ layer เชื่อมต่อ, event contract คงเดิม (payload เป็นแค่สัญญาณ re-fetch) |
| P4.3 | ตรวจ build static export + ทดสอบบน IIS: clean URL, 404 page, MIME type (`.woff2`, `.wasm`), caching header |
| P4.4 | ทดสอบ 54 หน้าให้ครบ โดยเฉพาะ 3D layout, scanner (ต้องใช้ HTTPS ถึงจะเปิดกล้องได้), Excel export, PDF ภาษาไทย |
| P4.5 | Expo: เปลี่ยน `EXPO_PUBLIC_API_URL`, ตรวจว่า device เชื่อถือ certificate, ทดสอบ 13 หน้าจอ |
| P4.6 | เพิ่ม smoke test อัตโนมัติชุดแรกของ frontend (ตอนนี้มี 0) เพื่อใช้พิสูจน์ parity |

---

### P5 — IIS Deployment

| # | งาน |
|---|---|
| P5.1 | เอกสาร prerequisites: Windows Server version, IIS role + features (**WebSocket**, Static Content), **.NET 10 Hosting Bundle**, URL Rewrite module |
| P5.2 | Application Pool: `No Managed Code`, in-process hosting, identity + recycling/idle-timeout (⚠️ ตั้ง `idleTimeout=0` ไม่งั้น request แรกช้า) |
| P5.3 | `web.config` ของ API (`AspNetCoreModuleV2`, stdout log, env vars) และของ static site (rewrite rules, MIME, security headers) |
| P5.4 | โครงสร้าง publish folder + สคริปต์ `publish-api.ps1` / `publish-web.ps1` (Publish to Folder ล้วน ไม่มี Docker) |
| P5.5 | HTTPS binding + certificate + HSTS + HTTP→HTTPS redirect |
| P5.6 | Configuration: `appsettings.Production.json` เก็บนอก publish folder + ACL เฉพาะ app pool identity (ห้าม commit) |
| P5.7 | File/folder permissions: อ่านอย่างเดียวสำหรับ publish folder, เขียนได้เฉพาะ log folder |
| P5.8 | Logging: Serilog rolling file + Windows Event Log + log retention |
| P5.9 | Backup & recovery: SQL Server full+log backup schedule, ทดสอบ restore จริง, backup ของ publish folder |
| P5.10 | **Deployment & Rollback runbook** — ขั้นตอนทีละบรรทัดที่ทีม IT ทำตามได้เอง |

---

### P6 — Testing & QA *(ห้าม mark เสร็จโดยไม่มีหลักฐาน)*

| ชุดทดสอบ | เกณฑ์ผ่าน |
|---|---|
| Backend build | `dotnet build -c Release` warning-free |
| Frontend build | `next build` สำเร็จ + static export ครบ 54 หน้า |
| Unit tests | port จาก 74 ไฟล์ / 12,253 บรรทัด — เขียวทั้งหมด |
| Integration tests | port จาก 21 ไฟล์ — เขียวบน SQL Server จริง |
| **API parity (สำคัญที่สุด)** | ยิง request ชุดเดียวกันเข้าระบบเก่า/ใหม่ แล้ว diff response ของ **387 endpoints** |
| Auth & RBAC | ทุก role (12 ค่าใน `UserRole`) × access key สำคัญ — ทั้ง allow และ **deny** |
| Concurrency | ทดสอบ allocation/receiving/cycle-count แบบยิงพร้อมกัน พิสูจน์ว่าไม่เกิด double-allocate |
| File upload/download | Excel import ทุกชนิด, export, PDF ฉลากภาษาไทย (ฟอนต์ Sarabun ต้องขึ้นถูก) |
| Warehouse workflows | receiving → putaway → request → allocate → pick → pack → ship → return แบบ end-to-end |
| Mobile API | ทดสอบ Expo app จริงกับ IIS API |
| IIS smoke | หลัง deploy: health, login, 1 workflow เต็ม, WebSocket/SignalR ต่อติด, restart app pool แล้วยังดี |

---

### P7 — Documentation & Handover

เอกสาร 10 ฉบับตามข้อกำหนด: System Architecture, Technology Stack, **ER Diagram**, API Documentation
(จาก OpenAPI), IIS Deployment Guide, Configuration Guide, Database Migration Guide, Backup & Recovery
Guide, Security & Maintenance Guide, Known Issues & Remaining Blockers

---

## 3. ประมาณการ Effort

หน่วย = person-day สำหรับ **นักพัฒนา C#/.NET ระดับ senior ที่อ่าน TypeScript ได้**
(ถ้าทีมยังไม่คุ้น .NET ให้บวก 25–40%)

| เฟส | งาน | ต่ำ | สูง |
|---|---|---:|---:|
| P0 | Foundation + pilot slice | 15 | 22 |
| P1 | EF Core model + SQL Server schema | 15 | 20 |
| P2.1 | Master & Admin (11 modules) | 15 | 20 |
| P2.2 | Inbound (4 modules) | 12 | 18 |
| P2.3 | Inventory Core (6 modules) | 15 | 22 |
| P2.4 | Outbound (6 modules) | 18 | 26 |
| P2.5 | Reverse Logistics (5 modules) | 10 | 14 |
| P2.6 | Analytics & Support (9 modules) | 18 | 25 |
| P2.7 | Cross-cutting (SignalR, jobs, email, PDF, Excel, barcode) | 10 | 15 |
| P3 | Data migration + reconciliation + ซ้อม cutover | 12 | 18 |
| P4 | Frontend + mobile adaptation | 8 | 13 |
| P5 | IIS deployment + runbook | 8 | 12 |
| P6 | Test port + parity + UAT | 22 | 32 |
| P7 | Documentation & handover | 6 | 10 |
| | **รวม** | **184** | **267** |

**แปลงเป็นเวลาปฏิทิน** (รวม buffer, ประชุม, รอ IT ยืนยัน ≈ +15%)

| ขนาดทีม | ระยะเวลาโดยประมาณ |
|---|---|
| 1 คน | 10–14 เดือน *(ไม่แนะนำ — ความเสี่ยง bus factor สูงเกิน)* |
| **2 คน** | **5–7 เดือน** ← จุดที่คุ้มที่สุด |
| 3 คน | 4–5 เดือน *(เริ่มมีค่าใช้จ่ายในการประสานงาน)* |
| 4 คนขึ้นไป | ไม่ลดลงมาก — งานติด dependency ของ P0/P1 |

> ⚠️ ตัวเลขนี้เป็นการประมาณจากปริมาณโค้ดที่นับได้จริง (50k บรรทัด, 387 endpoints, 74 ตาราง)
> ไม่ใช่การประมาณจากฟีเจอร์ ความแม่นยำจะดีขึ้นมากหลังจบ P0.9 (pilot slice) เพราะจะได้
> อัตราส่วน "บรรทัด TS ต่อวัน" ที่วัดจากของจริง — **แนะนำให้ re-estimate หลัง P0**

---

## 4. ทะเบียนความเสี่ยง

| # | ความเสี่ยง | ผลกระทบ | โอกาส | การรับมือ |
|---|---|---|---|---|
| R1 | **Collation CI ทำให้ unique key ชน / logic ค้นหาเปลี่ยนเงียบๆ** | 🔴 สูงมาก | กลาง | สำรวจข้อมูลจริงใน P1.1 ก่อนสร้าง DB; เลือก CS collation; test การเรียงภาษาไทย |
| R2 | **แปลง FOR UPDATE / SKIP LOCKED ผิด → ของถูกจองซ้ำ** | 🔴 สูงมาก | กลาง | ย้าย 26 จุดนี้โดยมี concurrency test คู่กันทุกจุด; ให้คนที่เข้าใจ T-SQL locking review |
| R3 | **Error/validation response shape ไม่ตรง → frontend พังทั้งระบบ** | 🔴 สูง | สูง | ทำใน P0.2/P0.3 ก่อนทุกอย่าง + response diff อัตโนมัติ |
| R4 | **MVCC → lock-based ทำให้ transaction บล็อกกันจนช้า/deadlock** | 🟠 กลาง | สูง | เปิด `READ_COMMITTED_SNAPSHOT`; retry policy on deadlock; load test |
| R5 | **ข้อมูลย้ายไม่ครบ/เพี้ยนโดยไม่มีใครรู้** | 🔴 สูงมาก | กลาง | reconciliation ที่เทียบยอดธุรกิจ ไม่ใช่แค่ row count; ซ้อม 2 รอบ |
| R6 | **ไม่มี test ฝั่ง frontend/mobile เลย → regression จับไม่ได้** | 🟠 กลาง | สูง | P4.6 เพิ่ม smoke test; พึ่ง API parity diff เป็นตาข่ายหลัก |
| R7 | **cuid ฝั่ง C# format ไม่ตรง → ข้อมูลเก่าใหม่คนละรูปแบบ** | 🟠 กลาง | ต่ำ | P0.6 + unit test; ตรวจกับ ID จริงจาก prod |
| R8 | **PDF ภาษาไทยเพี้ยน / ฟอนต์ไม่ฝัง** | 🟠 กลาง | กลาง | ทดสอบ QuestPDF + Sarabun ตั้งแต่ P0 (spike 1 วัน) ก่อนผูกมัด library |
| R9 | **IIS ไม่เปิด WebSocket → realtime ตกไป long-polling** | 🟡 ต่ำ | กลาง | ยืนยันกับ IT ตั้งแต่ต้น; SignalR fallback ใช้ได้แต่ช้ากว่า |
| R10 | **Scope creep: IT ขอ AD/SSO เพิ่มกลางทาง** | 🟠 กลาง | กลาง | ถามให้ชัดตั้งแต่ตอนนี้ (§6 ข้อ 6 ของ audit) ไม่ใช่เดือนที่ 4 |
| R11 | **License ของ QuestPDF/EPPlus ไม่ผ่าน procurement** | 🟡 ต่ำ | กลาง | ยืนยันก่อน P2.7; ClosedXML เป็น MIT จึงปลอดภัย |
| R12 | **ทีมไม่มีประสบการณ์ .NET/EF Core** | 🔴 สูง | ? | บวก effort 25–40%; ให้ P0 เป็นช่วงเรียนรู้ที่ตั้งใจ; จัด code review จากคนมีประสบการณ์ |

---

## 5. Dependencies

```
P1.1 (สำรวจ prod)  ──┬──► P1.2 (collation)  ──► P1.3–P1.7 (EF model)  ──┐
                     └──► P3 (ETL design)                                │
P0.1–P0.8 (foundation) ──► P0.9 (pilot slice) ─────────────────────────┬─┴──► P2.* (modules)
                                                                        │
IT ยืนยัน #1,#2,#3 ─────────────────────────────────────────────────────┘
IT ยืนยัน #7,#8,#9 ──────────────────────────────────────────► P5 (IIS)
P2.* ครบ ──► P4 ──► P6 (parity + UAT) ──► P3.4–P3.6 (cutover) ──► P7
```

**เส้นทางวิกฤต (critical path)**: `IT ยืนยัน collation → P1 → P2.3/P2.4 → P6 → cutover`

---

## 6. สิ่งที่ต้องขอจาก IT **ตอนนี้** (ก่อนเริ่ม P1)

ขอคำตอบ 4 ข้อนี้ก่อน ที่เหลือรอได้:

1. **SQL Server เวอร์ชัน/edition** ที่จะใช้จริง
2. **Collation** ที่อนุญาต — และขอ **สิทธิ์อ่าน schema + row counts ของ prod** เพื่อสำรวจ (P1.1)
3. เปิด **`READ_COMMITTED_SNAPSHOT`** ได้หรือไม่
4. ต้องการ **AD / Windows SSO** สำหรับ login ผู้ใช้หรือไม่ (ถ้าต้องการ = งานเพิ่มและต้องแก้ทั้ง frontend/mobile)

อีก 8 ข้อที่ต้องตามเก็บก่อน P5 อยู่ในตาราง §8 ของ audit report

---

## 7. ข้อเสนอแนะเชิงกลยุทธ์ (ความเห็นตรงไปตรงมา)

1. **อย่าเริ่ม P2 จนกว่า P0 จะเสร็จจริง** — ถ้าแพทเทิร์น error shape / locking / RBAC ยังไม่นิ่ง
   แล้วเริ่มย้าย 43 controllers พร้อมกัน จะได้งานที่ต้องรื้อทั้งหมดในเดือนที่สาม
2. **ให้ 21 integration tests เป็นเกณฑ์ตัดสิน ไม่ใช่ unit tests** — unit test ปัจจุบัน mock Prisma
   เป็นหลัก ซึ่ง "mock Prisma" ไม่มีความหมายใน EF Core; แต่ integration test ทดสอบพฤติกรรมจริง
   ซึ่งคือสิ่งเดียวที่พิสูจน์ parity ได้
3. **สร้างเครื่องมือ response-diff ตั้งแต่ P0** (ยิง request เดียวกันเข้าทั้งสองระบบแล้วเทียบ JSON)
   นี่คือการลงทุน 3–5 วันที่จะประหยัดเวลาเป็นเดือนในเฟส QA และทำให้ "ห้ามเปลี่ยน API contract"
   เป็นสิ่งที่ตรวจได้จริง ไม่ใช่แค่กติกาบนกระดาษ
4. **อย่าแก้หนี้ทางเทคนิคระหว่างย้าย** — `Float` แทน `Decimal`, token ใน localStorage, สอง fulfillment
   module (`fulfillment` + `fulfillment2`) ล้วนควรแก้ แต่ **ไม่ใช่ตอนนี้** การย้ายที่เปลี่ยนพฤติกรรมไปด้วย
   จะทำให้แยกไม่ออกว่าบั๊กมาจากการย้ายหรือจากการแก้ → บันทึกไว้ใน Known Issues แล้วทำหลัง cutover
5. **เก็บระบบเดิมไว้อย่างน้อย 1 เดือนหลัง cutover** — เป็น rollback plan ที่ถูกที่สุดและได้ผลที่สุด
6. **จุดที่อาจทบทวนได้**: `fulfillment` กับ `fulfillment2` ทำงานซ้ำซ้อนกันอยู่ — ถ้ายืนยันได้ว่า
   `fulfillment` (ตัวเก่า) ไม่ถูกเรียกใช้แล้วจริง การไม่ต้อง port ตัวเก่าจะประหยัดได้ ~5–8 person-days
   **ต้องยืนยันกับผู้ใช้งานจริงก่อน** และถือเป็นข้อยกเว้นเดียวของกฎ "ห้ามตัดฟีเจอร์"

---

## 8. สิ่งที่จะส่งมอบ (Deliverables)

| # | เอกสาร/ผลงาน | เฟส | สถานะ |
|---|---|---|---|
| 1 | Migration Compatibility Report | P1 | ✅ [เสร็จแล้ว](PHASE1-COMPATIBILITY-AUDIT.md) |
| 2 | Migration Plan (ฉบับนี้) | P1 | ✅ รอ review |
| 3 | Database Schema Mapping Report | P1 | ⬜ |
| 4 | PostgreSQL → SQL Server Data Type Mapping | P1 | ⬜ |
| 5 | Database Migration Scripts (EF migrations + ETL) | P1/P3 | ⬜ |
| 6 | Data Validation & Reconciliation Scripts | P3 | ⬜ |
| 7 | Rollback Strategy | P3 | ⬜ |
| 8 | API Documentation (OpenAPI) | P2 | ⬜ |
| 9 | Breaking Changes Log | ตลอดโครงการ | ⬜ |
| 10 | IIS Deployment Guide + Runbook | P5 | ⬜ |
| 11 | Configuration Guide | P5 | ⬜ |
| 12 | Backup & Recovery Guide | P5 | ⬜ |
| 13 | Security & Maintenance Guide | P7 | ⬜ |
| 14 | Updated System Architecture + ER Diagram | P7 | ⬜ |
| 15 | Known Issues & Remaining Blockers | P7 | ⬜ |

---

## 9. ขั้นถัดไป

1. **Review แผนนี้** และตัดสินใจเรื่องขอบเขต (โดยเฉพาะ §7 ข้อ 6)
2. **ส่งคำถาม 4 ข้อใน §6 ให้ IT** — เป็น blocker ของ critical path
3. เมื่อได้คำตอบ → เริ่ม **P0.1–P0.9** (Foundation + pilot slice `products`/`master-data`)
4. **Re-estimate หลังจบ P0.9** ด้วยตัวเลขความเร็วจริง

> ตามข้อกำหนด Execution Strategy: **ยังไม่เริ่ม implement จนกว่าแผนนี้จะได้รับการ review**
> และระบบเดิมคือ reference baseline ตลอดโครงการ
