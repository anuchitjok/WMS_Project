# คำถามสำหรับฝ่าย IT — ก่อนสร้าง SQL Server Database

| | |
|---|---|
| วันที่ | 23 ธันวาคม 2026 |
| อ้างอิง | [PHASE1-COMPATIBILITY-AUDIT.md](PHASE1-COMPATIBILITY-AUDIT.md) · [MIGRATION-PLAN.md](MIGRATION-PLAN.md) |
| สถานะ | 📋 รอคำตอบ — **เป็น blocker ของ critical path** |
| ตัวเลขในเอกสารนี้ | นับจากโค้ดจริงเมื่อ 23 ธ.ค. 2026 ไม่ใช่ตัวเลขจาก audit เดิม |

ห้าคำถามนี้ต้องได้คำตอบ **ก่อนสร้าง database จริง** เพราะทุกข้อเปลี่ยนวิธีสร้าง schema
หรือวิธีเขียนโค้ด ถ้าตอบทีหลังคือต้องรื้อ

> **สิ่งที่ยังไม่ได้ยืนยัน**: เอกสารนี้สรุปจากโค้ดใน repo ทั้งหมด **ยังไม่ได้เทียบกับฐานข้อมูล
> production จริง** เพราะ DB port ถูกบล็อกจากเครื่องที่ทำ audit — ข้อ 6 จึงเป็นคำขอสิทธิ์อ่าน

---

## 1. 🔴 Collation — ความเสี่ยงอันดับหนึ่งของทั้งโครงการ

### ปัญหาปัจจุบัน
PostgreSQL เปรียบเทียบ string แบบ **case-sensitive** → `WHERE code = 'A01'` ไม่ match `'a01'`
และ unique index มอง `A01` กับ `a01` เป็นคนละค่า **จึงเก็บทั้งสองค่าพร้อมกันได้**

SQL Server ค่า default คือ `SQL_Latin1_General_CP1_CI_AS` ซึ่งเป็น case-**insensitive** →
สองค่านั้นกลายเป็นค่าเดียวกัน

ระบบนี้มีคอลัมน์ที่ประกาศ `@unique` เป็น string อยู่จำนวนมาก และเกือบทั้งหมดเป็นรหัสที่ผู้ใช้พิมพ์เอง:
`username`, `email`, รหัสสินค้า, รหัส location, รหัส rack, รหัส slot, `partNumber`,
`@@unique([warehouseId, code])`, `@@unique([rackId, code])`

### ผลกระทบหากไม่รองรับ (ถ้าใช้ CI collation)
1. **ย้ายข้อมูลไม่ขึ้น** — ถ้า production มีค่าที่ต่างกันแค่ตัวพิมพ์อยู่จริง เช่น location `A01` กับ `a01`
   การ insert ตัวที่สองจะชน unique constraint → ETL ล้มกลางคัน และต้องตัดสินใจรายแถวว่าจะรวมหรือทิ้งข้อมูลไหน
2. **ถ้าไม่มีค่าชนกัน ก็ยังอันตราย** — logic ค้นหาจะ "หลวมกว่าเดิมเงียบๆ" โดยไม่มี error ใดๆ
   ผู้ใช้สแกน `a01` แล้วเจอ `A01` ทั้งที่ระบบเดิมจะไม่เจอ **บั๊กประเภทนี้ไม่มี test จับได้ถ้าไม่ได้ตั้งใจหา**
3. กระทบการเรียงลำดับ (`ORDER BY`) ของ**ชื่อสินค้าภาษาไทย**ด้วย

### ทางเลือกทางเทคนิค
| ทางเลือก | ผล | ข้อเสีย |
|---|---|---|
| **`Latin1_General_100_CS_AS_SC_UTF8`** ระดับ database *(แนะนำ)* | พฤติกรรมเหมือน PostgreSQL ทุกประการ | ต้องให้ IT ยอมรับ collation ที่ไม่ใช่ default ขององค์กร |
| CI collation ทั้ง database | ตรงมาตรฐานองค์กร | เปลี่ยนพฤติกรรมระบบ และเสี่ยงย้ายข้อมูลไม่ขึ้น |
| CI ที่ database + `COLLATE ... CS_AS` เฉพาะคอลัมน์ unique | ประนีประนอม | ต้องไล่ทุกคอลัมน์ไม่ให้ตกหล่น และ join ข้าม collation จะ error |

### ❓ คำถามที่ต้องให้ IT ยืนยัน
1. องค์กรบังคับ collation มาตรฐานหรือไม่ ถ้าบังคับ — ชื่ออะไร
2. อนุญาตให้ database นี้ใช้ **case-sensitive collation** ได้หรือไม่
3. ถ้าไม่ได้ ยอมรับแนวทาง `COLLATE` ระดับคอลัมน์หรือไม่

---

## 2. 🔴 Row-level Locking — หัวใจที่กันของถูกจ่ายซ้ำ

### ปัญหาปัจจุบัน
โค้ดล็อกแถวด้วย `SELECT … FOR UPDATE` **18 จุดใน SQL จริง** กระจายใน 14 ไฟล์ ซึ่งเป็นเส้นทาง
ที่กันของชนกันทั้งหมด (จ่ายของซ้ำ, รับของซ้ำ, นับสต็อกซ้ำ):

| รูปแบบที่ใช้จริง | จำนวน | ความหมาย |
|---|---:|---|
| `FOR UPDATE` | 11 | ล็อกทุกแถวที่ query คืน |
| `FOR UPDATE OF s SKIP LOCKED` | 3 | ล็อกเฉพาะตาราง alias `s` และ **ข้าม**แถวที่คนอื่นล็อกอยู่ |
| `FOR UPDATE OF s` | 2 | ล็อกเฉพาะตาราง `s` ใน join |
| `FOR UPDATE SKIP LOCKED` | 1 | ข้ามแถวที่ถูกล็อก |
| `FOR UPDATE OF s NOWAIT` | 1 | ถ้าล็อกไม่ได้ให้ error ทันที ไม่รอ |

ไฟล์ที่มี logic นี้ ได้แก่ `fulfillment/services/allocation.service.ts`,
`inventory/inventory-orchestration.service.ts`, `cycle-count/`, `receiving/`, `relocation/`,
`requests/`, `rtv/`, `scrap/`, `containers/`, `warehouse-master/`

### ผลกระทบหากไม่รองรับ
ถ้าแปลงผิดระดับ (เช่น ล็อกทั้งตารางแทนแถว หรือไม่ล็อกเลย) ผลคือ **ของชิ้นเดียวถูกจองให้สองคำสั่งเบิก**
โดยระบบไม่แจ้ง error ใดๆ — คลังจะรู้ตอนหยิบของแล้วไม่มีของ นี่คือความเสี่ยงที่ร้ายแรงที่สุด
ของโครงการนี้ และ **ไม่สามารถตรวจเจอด้วยการ compile หรือ unit test**

ที่สำคัญ: `FOR UPDATE OF s` ล็อกเฉพาะตารางที่ระบุใน join — ถ้าแปลงเป็น table hint
ผิดตำแหน่งจะกลายเป็นล็อกตารางอื่นหรือล็อกเกินจำเป็น

### ทางเลือกทางเทคนิค
| PostgreSQL | T-SQL ที่เทียบเท่า |
|---|---|
| `FOR UPDATE` | `WITH (UPDLOCK, ROWLOCK, HOLDLOCK)` |
| `FOR UPDATE … SKIP LOCKED` | `WITH (UPDLOCK, READPAST, ROWLOCK)` |
| `FOR UPDATE … NOWAIT` | `WITH (UPDLOCK, ROWLOCK, NOWAIT)` |
| `FOR UPDATE OF s` | วาง hint ไว้ที่ตาราง `s` ใน `FROM` โดยตรง |

ทุกจุดต้องมี **concurrency test คู่กัน** (ยิงพร้อมกันแล้วพิสูจน์ว่าไม่เกิด double-allocate)
ไม่ใช่แค่แปลงให้ compile ผ่าน

### ❓ คำถามที่ต้องให้ IT ยืนยัน
1. มี DBA หรือผู้เชี่ยวชาญ T-SQL ที่ช่วย **review การแปลง lock hint 18 จุดนี้** ได้หรือไม่
2. องค์กรมีข้อห้ามเรื่องการใช้ table hint (`UPDLOCK`, `READPAST`) หรือไม่
3. มี environment ที่ยิง load test พร้อมกันหลาย session ได้หรือไม่ (ต้องใช้พิสูจน์)

---

## 3. 🟠 Advisory Lock — ล็อกที่ไม่ผูกกับแถวใดแถวหนึ่ง

### ปัญหาปัจจุบัน
มี **5 จุด** ที่ใช้ `pg_advisory_xact_lock(hashtext(<key>))` เพื่อกันงานซ้ำซ้อนทั้งกระบวนการ
ไม่ใช่กันแถวชนกัน:

| ไฟล์ | key ที่ใช้ | กันอะไร |
|---|---|---|
| `common/serial-guard.ts` | `serial:<serial number>` | สร้าง serial ซ้ำ |
| `containers/containers.service.ts` | `'container_code'` | ออกเลข container ชนกัน |
| `dataio/import.service.ts` | `import:<type>:<fileHash>` | import ไฟล์เดิมซ้ำสองรอบ |
| `receiving/receiving-import.service.ts` | `receiving-import:<fileHash>` | รับของจากไฟล์เดิมซ้ำ |
| `warehouse-master/warehouse-master.service.ts` | `warehouse_…` | ออกรหัส warehouse ชนกัน |

### ผลกระทบหากไม่รองรับ
ถ้าไม่มีล็อกนี้ การกดปุ่ม import สองครั้งพร้อมกัน (หรือ user สองคนทำพร้อมกัน) จะ**รับของเข้าคลังซ้ำ**
หรือออกเลขรหัสชนกัน

### ทางเลือกทางเทคนิค
SQL Server มี `sp_getapplock @Resource=<string>, @LockMode='Exclusive', @LockOwner='Transaction'`
ซึ่งตรงแนวคิดกันพอดี และ **ดีกว่าเดิมด้วย** เพราะรับ string key ตรงๆ (ยาวได้ 255 ตัวอักษร)
จึงไม่ต้องใช้ `hashtext()` → หมดความเสี่ยงเรื่อง hash ชนกัน

ข้อควรระวัง: ต้องใช้ `@LockOwner='Transaction'` ให้ปลดล็อกอัตโนมัติเมื่อจบ transaction
ถ้าใช้ `'Session'` แล้วลืมปลด จะค้างทั้ง connection pool

### ❓ คำถามที่ต้องให้ IT ยืนยัน
1. service account ที่ใช้มีสิทธิ์เรียก `sp_getapplock` หรือไม่ (ต้องการสิทธิ์ `public` ก็พอ แต่บางองค์กรจำกัด)
2. มีนโยบายห้ามใช้ system stored procedure หรือไม่

---

## 4. 🟠 Transaction & Concurrency Model — ต่างกันที่รากฐาน

### ปัญหาปัจจุบัน
โค้ดมี `$transaction` **123 จุด** หลายจุดครอบงานยาว (เช่น allocate ของทั้งใบเบิก)

PostgreSQL ใช้ **MVCC**: คนอ่านไม่เคยบล็อกคนเขียน และคนเขียนไม่บล็อกคนอ่าน
SQL Server ค่า default เป็น `READ COMMITTED` แบบ **ใช้ lock**: คนอ่านรอคนเขียน

### ผลกระทบหากไม่รองรับ
transaction ยาวๆ 123 จุดที่ทุกวันนี้ไม่เคยบล็อกใคร **จะเริ่มบล็อกกันเอง** อาการที่ผู้ใช้เห็นคือ
หน้าจอค้างเป็นวินาที หรือ deadlock ตอนคนใช้เยอะ — ซึ่งจะโผล่เฉพาะตอน production ที่มีคนใช้จริง
ไม่ใช่ตอนทดสอบคนเดียว

### ทางเลือกทางเทคนิค
| ทางเลือก | ผล |
|---|---|
| **`ALTER DATABASE … SET READ_COMMITTED_SNAPSHOT ON`** *(แนะนำ)* | พฤติกรรมใกล้ MVCC มากที่สุด ไม่ต้องแก้โค้ดเลย |
| ปล่อย default | ต้องรื้อ transaction ให้สั้นลงทั้ง 123 จุด |
| `SNAPSHOT` isolation | ต้องแก้โค้ดจัดการ update conflict เอง |

`READ_COMMITTED_SNAPSHOT` ต้องใช้พื้นที่ `tempdb` เพิ่มสำหรับเก็บ row version —
เป็นข้อแลกเปลี่ยนหลักที่ IT ต้องรับทราบ และต้องมี **retry policy เมื่อเจอ deadlock** ในโค้ดด้วย

### ❓ คำถามที่ต้องให้ IT ยืนยัน
1. เปิด `READ_COMMITTED_SNAPSHOT ON` ได้หรือไม่
2. `tempdb` ตั้งค่าไว้อย่างไร (ขนาด, จำนวนไฟล์, disk ที่วาง) — รองรับ row versioning ไหวหรือไม่
3. มีระบบ monitor deadlock / blocking ที่ทีมพัฒนาดูได้หรือไม่

---

## 5. 🟠 Raw SQL — 68 จุดที่ต้องเขียนใหม่เป็น T-SQL

### ปัญหาปัจจุบัน
มี `$queryRaw` / `$executeRaw` **68 จุด ใน 29 ไฟล์** ซึ่งใช้ไวยากรณ์เฉพาะของ PostgreSQL:

| ไวยากรณ์ | ใช้ทำอะไร | T-SQL |
|---|---|---|
| `= ANY(${ids}::text[])` | ส่ง array ของ id เข้า query | Table-Valued Parameter หรือ `STRING_SPLIT` |
| `DISTINCT ON (…)` | เอาแถวแรกของแต่ละกลุ่ม | `ROW_NUMBER() OVER (PARTITION BY …)` |
| `date_trunc()` | ตัดวันที่เป็นเดือน/วัน | `DATETRUNC()` *(SQL 2022+)* หรือ `DATEADD/DATEDIFF` |
| `generate_series()` | สร้างช่วงวันที่ | recursive CTE หรือ numbers table |
| `ON CONFLICT DO …` | upsert | **ไม่แนะนำ `MERGE`** — ใช้ try/catch unique violation |
| `ILIKE` | ค้นหาไม่สนตัวพิมพ์ | `LIKE` + collation (ผูกกับข้อ 1) |
| `to_char()` | จัดรูปแบบวันที่ | `FORMAT()` / `CONVERT()` |

### ผลกระทบหากไม่รองรับ
`date_trunc` → `DATETRUNC` ใช้ได้เฉพาะ **SQL Server 2022 ขึ้นไป** ถ้าองค์กรใช้ 2019
ต้องเขียนด้วย `DATEADD/DATEDIFF` ซึ่งอ่านยากกว่าและพลาดง่ายกว่า — กระทบรายงานและ dashboard

`= ANY(array)` 47 จุดถ้าแปลงเป็น `IN (...)` แบบต่อ string จะเกิดทั้งปัญหา **SQL injection**
และ **query plan cache ระเบิด** (ทุกจำนวน parameter สร้าง plan ใหม่)

### ❓ คำถามที่ต้องให้ IT ยืนยัน
1. **SQL Server เวอร์ชันและ edition ที่จะใช้จริง** (2019 / 2022 / 2025, Standard / Enterprise)
   — เป็นคำถามที่กระทบมากที่สุดในข้อนี้
2. อนุญาตให้สร้าง **User-Defined Table Type** สำหรับ Table-Valued Parameter หรือไม่
3. Compatibility level ที่จะตั้งให้ database นี้

---

## 6. 📋 คำขอที่ต้องได้ก่อนตอบข้อ 1 ได้จริง

ข้อ 1 ตอบแบบมั่นใจไม่ได้จนกว่าจะได้สำรวจข้อมูลจริง จึงขอ:

1. **สิทธิ์อ่าน schema และ row count ของ production** (read-only ก็พอ)
2. เพื่อรัน query สำรวจว่า **มีค่าที่ชนกันแบบ case-insensitive อยู่จริงหรือไม่** ในทุกคอลัมน์ unique
   เช่น:
   ```sql
   SELECT lower(code), count(*), array_agg(code)
   FROM "Location" GROUP BY lower(code) HAVING count(*) > 1;
   ```
3. ยืนยันว่า **ไม่มี trigger / function / view ตกค้าง** ใน production
   (audit สรุปจากไฟล์ในโค้ดเท่านั้น ยังไม่ได้เทียบกับ DB จริง)

---

## สรุปสิ่งที่ต้องการจาก IT

| # | คำถาม | จำเป็นก่อน |
|---|---|---|
| 1 | Collation — อนุญาต case-sensitive หรือไม่ | 🔴 สร้าง DB |
| 2 | มี DBA ช่วย review lock hint 18 จุดไหม | 🔴 เขียนโค้ด inventory |
| 3 | `sp_getapplock` ใช้ได้ไหม | 🟠 เขียนโค้ด import |
| 4 | `READ_COMMITTED_SNAPSHOT ON` ได้ไหม + tempdb | 🔴 สร้าง DB |
| 5 | SQL Server เวอร์ชัน/edition | 🔴 สร้าง DB |
| 6 | สิทธิ์อ่าน schema + row count ของ prod | 🔴 ก่อนทุกอย่าง |

อีก 7 ข้อที่ยังไม่เร่ง (HTTPS certificate, IIS WebSocket, .NET Hosting Bundle, URL Rewrite,
AD/SSO, license ของ library, downtime window) อยู่ในตาราง §8 ของ audit report
