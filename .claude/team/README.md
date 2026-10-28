# ทีม AI Agent สำหรับ HSNT WMS — คู่มือการใช้งาน

ทีมนี้มี **Lead 1 ตัว** ที่วางแผนและแบ่งงาน กับ **Subagent 7 ตัว** แต่ละตัวมีหน้าที่และขอบเขตไฟล์ของตัวเอง
ไม่มีสองตัวไหนเขียนไฟล์เดียวกันได้ และไม่มีตัวไหนแตะฐานข้อมูลจริงได้ (มี hook คอยบล็อก)
แผนที่ระบบและผลการ audit อยู่ใน [`AUDIT.md`](AUDIT.md)

## 1. สมาชิกในทีม

| Agent | หน้าที่ | เขียนไฟล์ได้ที่ |
|---|---|---|
| **wms-lead** | วางแผน แบ่งงาน สั่ง agent อื่น ตรวจผล และสรุปรายงาน (ไม่แก้โค้ดเอง) | — |
| **wms-analyst** | วิเคราะห์ผลกระทบ หาว่า business rule อยู่ตรงไหน หาสาเหตุ bug และ review diff | อ่านอย่างเดียว |
| **wms-backend** | NestJS ฝั่ง platform/master data: auth, RBAC, users, roles, products, warehouse, settings, reports, dashboard, documents, labels, Excel I/O, approval engine | `backend/src/{auth,rbac,users,products,warehouse*,...}` และ `app.module.ts` |
| **wms-stock** | งานที่ขยับสต็อก: รับของ, putaway, inventory, เบิก/จอง, pick/pack/ship, scan, โอนย้าย, ปรับยอด, นับสต็อก, RMA/RTV/DOA/unused/scrap | `backend/src/{inventory,requests,fulfillment,...}` และ `common/stock-state.ts` |
| **wms-database** | Prisma schema และไฟล์ SQL migration แบบเพิ่มอย่างเดียว (เขียนไฟล์อย่างเดียว ไม่รันกับ DB) | `schema.prisma`, ไฟล์ SQL ใหม่ใน `database/schema/` |
| **wms-frontend** | เว็บ Next.js 16: หน้าจอ, component, `lib/api.ts` | `frontend/src/**` |
| **wms-mobile** | แอปมือถือ Expo 56 สำหรับ handheld | `mobile/app/**`, `mobile/src/**` |
| **wms-qa** | ถือไฟล์เทสต์ทั้งหมด เก็บ baseline รันเทสต์และ typecheck แล้วตรวจงานของ agent อื่น | `*.spec.ts`, `backend/test/**`, `.claude/team/reports/` |

ขอบเขตแบบละเอียดอยู่ใน [`ownership.json`](ownership.json) ซึ่งเป็นไฟล์เดียวกับที่ hook ใช้ตรวจจริง

## 2. วิธีเรียกใช้

**ก. ใน Claude Desktop (แท็บ Code)** พิมพ์
```
/wms-team <งานที่ต้องการ>
```
session นั้นจะทำหน้าที่ Lead ตามโปรโตคอลใน `.claude/agents/wms-lead.md` แล้วสั่ง subagent ต่อ

**ข. ใน Terminal (CLI)** ให้ทั้ง session เป็น Lead
```bash
claude --agent wms-lead
```

**ค. เรียก Agent ตัวเดียวตรงๆ** (งานเล็กที่อยู่ในขอบเขตของตัวเดียว) เช่น
> ใช้ wms-analyst วิเคราะห์ว่าถ้าเพิ่มสถานะ ON_HOLD ให้ StockItem จะกระทบอะไรบ้าง

> ⚠️ Desktop app โหลด agent ตอนเปิด session และอ่านจากโฟลเดอร์ `.claude/` ของ checkout ที่เปิดอยู่
> ตอนนี้ไฟล์ทีมอยู่ใน worktree นี้เท่านั้น ถ้าจะใช้ใน session อื่นต้อง merge branch นี้เข้า `master` ก่อน
> แล้วเปิด session ใหม่

## 3. Lead ทำงานอย่างไร

1. ทวนเป้าหมาย ถ้า business rule ไม่ชัดเจนจะถามคุณก่อน
2. ให้ **wms-analyst** วิเคราะห์ผลกระทบ (ข้ามได้ถ้างานเล็กและมีเจ้าของคนเดียว)
3. แตกงานออกเป็นชิ้น ชิ้นละ 1 เจ้าของ ระบุรายชื่อไฟล์ และเขียน **API contract** (endpoint, field, enum) ไว้ก่อนเริ่มเขียนโค้ด
4. เรียงลำดับ: `database → backend/stock → frontend/mobile → qa`
   - งานที่ไฟล์ไม่ทับกันและไม่ต้องรอผลกัน รันขนานได้ (เช่น frontend กับ mobile เมื่อ contract ตกลงกันแล้ว)
   - งานที่ใช้ไฟล์หรือ contract ร่วมกันต้องรันตามลำดับ
5. ทุก agent ปิดงานด้วยรายงานรูปแบบเดียวกัน (Result / Files changed / Contract / Needs / Verification / Risks)
6. ปิดท้ายด้วย **wms-qa** ทุกครั้งที่มีการแก้โค้ด แล้วสรุปให้คุณว่าแก้อะไร ผ่านอะไร ยังไม่ได้ตรวจอะไร

## 4. กลไกป้องกันการแก้ไฟล์ชนกันและความเสียหาย

| ชั้น | ทำอะไร |
|---|---|
| `hooks/wms-scope-guard.cjs` | ตรวจทุกครั้งที่ agent จะ Edit/Write ถ้าไฟล์อยู่นอกขอบเขต จะบล็อกและบอกว่าใครเป็นเจ้าของ ไฟล์ SQL ที่มีอยู่แล้วแก้ไม่ได้ (สร้างใหม่ได้อย่างเดียว) ถ้าตัวตรวจเองพังจะบล็อกไว้ก่อน (fail closed) |
| `hooks/wms-bash-guard.cjs` | บล็อกคำสั่ง shell อันตราย: `prisma db push/migrate/execute`, seed/reset, `backend/*-test.js` (ซึ่งเขียนลง DB จริง), การเปิด backend, HTTP แบบ POST/PUT/DELETE, การเรียก host production, git commit/push/stash/checkout, deploy, `npm install`, และการเขียนไฟล์ผ่าน shell ที่จะหลบตัวตรวจขอบเขต |
| ไฟล์ที่ป้องกันไว้ (protected) | `.env*`, `package.json`/lock, `feature-flags.ts`, config ของ build/deploy, ไฟล์ guardrail ใน `.claude/`, `app/` (legacy), `Requirement/`, `print/`, `raw data/` — agent เขียนไม่ได้เลย ต้องให้คุณอนุมัติแล้วทำเอง |
| กติกาใน prompt | แต่ละไฟล์มีเจ้าของคนเดียว, ห้ามเปลี่ยน business rule ที่ไม่ได้สั่ง, อ่านก่อนแก้, ถูกบล็อกแล้วห้ามหาทางเลี่ยง ให้ส่งงานกลับให้ Lead |

ทดสอบตัวกันทั้งหมดได้ด้วย:
```bash
node .claude/hooks/test-guards.cjs
```

## 5. Agent Teams กับ Subagents — ทำไมใช้ Subagents

Claude Code มีฟีเจอร์ **Agent Teams** (ให้ agent หลายตัวคุยกันเองและแชร์ task list) แต่ยังเป็น **experimental**
และต้องเปิดด้วย `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` ซึ่งตอนนี้ยังไม่ได้เปิด ทีมนี้จึงใช้ **Subagents** เป็นค่าเริ่มต้น เพราะ:
- ทำงานได้ทั้งใน Desktop app และ CLI บน Windows
- Lead คุมลำดับงานได้ชัด และสอดคล้องกับกติกาที่ว่าไฟล์หนึ่งต้องมีเจ้าของคนเดียว
- งาน WMS ส่วนใหญ่ต้องทำตามลำดับ (schema → API → UI → test) จึงไม่ค่อยได้ประโยชน์จากการให้ agent คุยกันเองแบบขนาน

ถ้าอยากลอง Agent Teams ใน CLI สำหรับงานใหญ่ที่แยกส่วนชัด (เช่น frontend + mobile + qa พร้อมกันบน contract ที่ตกลงแล้ว):
เพิ่ม `"env": { "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1" }` ใน settings (คุณต้องแก้เอง) แล้วสั่ง Lead ให้สร้าง teammate
โดยระบุชื่อ agent เป็น wms-* ข้อควรระวังคือฟีเจอร์นี้ยัง experimental ควรทดสอบก่อนว่า teammate ใช้ hook ของ agent จริง
ก่อนจะไว้ใจขอบเขตไฟล์

## 6. ตัวอย่างคำสั่งแบ่งงาน

```
/wms-team เพิ่มช่อง "เหตุผลการยกเลิก" ตอนยกเลิกใบเบิก ต้องบันทึกลง audit log และแสดงในหน้า Requests
```
→ analyst วิเคราะห์ → database เพิ่ม column + SQL ไฟล์ใหม่ → stock แก้ cancel service/DTO → frontend เพิ่มช่องใน dialog → qa เพิ่ม integration test ว่ายกเลิกแล้วคืน stock ที่จองไว้และเก็บเหตุผล

```
/wms-team หน้า Inventory โหลดช้ามากเมื่อมีสินค้าเยอะ หาสาเหตุและเสนอวิธีแก้ ยังไม่ต้องแก้โค้ด
```
→ analyst อย่างเดียว ได้รายงานพร้อมอ้างอิง file:line

```
/wms-team ทำหน้า Cycle Count บนแอปมือถือให้สแกน location แล้วนับได้ ใช้ API เดิม
```
→ analyst ตรวจ API ที่มีอยู่ → mobile สร้างหน้าจอ → qa รัน typecheck

```
/wms-team ตรวจ git diff ปัจจุบันว่ามีจุดไหนเปลี่ยนสถานะสต็อกโดยไม่ผ่าน transitionStock หรือข้ามการตรวจสิทธิ์
```
→ analyst review แล้วจัดลำดับความรุนแรง

```
/wms-team เก็บ baseline เทสต์ทั้งหมดตอนนี้ แล้วบันทึกรายงาน
```
→ qa รัน tsc + jest + integration (PGlite) แล้วบันทึกลง `.claude/team/reports/`

## 7. สิ่งที่ทีมไม่ทำ (คุณต้องทำเอง)

- git commit / push / merge / สร้าง PR และการ deploy
- `npm install` หรือเพิ่ม package
- รันไฟล์ SQL กับฐานข้อมูล (database agent เขียนไฟล์ให้ แล้วคุณเป็นคนรัน)
- เปิด backend หรือทดสอบผ่านเบราว์เซอร์ (เพราะ `backend/.env` ชี้ไปที่ฐานข้อมูล Production)
- แก้ไฟล์ protected และ `ownership.json`

## 8. ไฟล์ของทีม

```
.claude/
  agents/      wms-lead, wms-analyst, wms-backend, wms-stock, wms-database, wms-frontend, wms-mobile, wms-qa
  skills/wms-team/SKILL.md      คำสั่ง /wms-team สำหรับ Desktop app
  hooks/       wms-scope-guard.cjs, wms-bash-guard.cjs, test-guards.cjs
  team/        README.md (ไฟล์นี้), AUDIT.md, ownership.json, reports/ (รายงานจาก QA)
```
