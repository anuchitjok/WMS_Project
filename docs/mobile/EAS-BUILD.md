# Android APK ผ่าน EAS Build

> **เอกสารที่เกี่ยวข้อง**
> · [BACKEND-URL.md](BACKEND-URL.md) — ตั้งที่อยู่ backend และทางเลือกให้ IP นิ่ง
> · [MEMORY-TEST-PLAN.md](MEMORY-TEST-PLAN.md) — ทดสอบหน่วยความจำเมื่อเปิดทั้งกะ

เอกสารนี้เตรียมไว้สำหรับสร้าง APK ให้พนักงานติดตั้งบนมือถือหรือเครื่องสแกนในคลัง

> **ยังไม่มีการ build เกิดขึ้น** ทุกอย่างในนี้คือการตรวจสอบและตั้งค่าเท่านั้น
> จะยังบอกไม่ได้ว่า APK ใช้งานได้จนกว่าจะ build จริงและติดตั้งลงเครื่องจริง

---

## สถานะปัจจุบัน

| สิ่งที่ตรวจ | ผล |
|---|---|
| Expo SDK | **56.0.8** · React Native **0.85.3** · React **19.2.3** |
| `expo install --check` | ✅ Dependencies are up to date |
| `expo-doctor` | **21/22 ผ่าน** (ดู Blocker ข้อ 1) |
| `android.package` | ✅ `com.hsnt.wms` |
| `ios.bundleIdentifier` | ✅ `com.hsnt.wms` |
| Permission กล้อง | ✅ ประกาศไว้ใน `expo-camera` plugin |
| SQLite / SecureStore | ✅ `expo-sqlite`, `expo-secure-store` |
| Asset (icon/splash) | ✅ ครบ 5 ไฟล์ ขนาดถูกต้อง (icon 1024×1024) |
| `expo prebuild --platform android` | ✅ สำเร็จ `applicationId` ตรงกับ config |
| Bundle สำหรับ standalone | ✅ Hermes 5.3 MB **ไม่ง้อ Expo Go** |
| `tsc --noEmit` | ✅ 0 errors |
| Jest | ✅ 17/17 |
| `eas.json` | ✅ สร้างแล้ว (ไฟล์นี้เพิ่มเข้ามา) |
| เชื่อมบัญชี EAS | ❌ **ยังไม่ได้เชื่อม** (ดู Blocker ข้อ 2) |

---

## เรื่องที่สำคัญที่สุด: APK ต้องรู้ที่อยู่ backend ตอน build

`mobile/src/services/api.ts` หาที่อยู่ backend ตามลำดับนี้:

1. `EXPO_PUBLIC_API_URL`
2. ที่อยู่ LAN ที่ Expo ใช้ส่ง bundle มา (`Constants.expoConfig.hostUri`)
3. `localhost:3001`

**ใน APK ข้อ 2 ใช้ไม่ได้** เพราะไม่มี dev server ให้ถาม จึงตกไปข้อ 3 ซึ่งบนมือถือ
หมายถึง "ตัวเครื่องเอง" → **แอปจะเข้า backend ไม่ได้เลย**

> ทุกครั้งที่ build APK **ต้องตั้ง `EXPO_PUBLIC_API_URL`** และต้องมี `/api` ต่อท้าย
> เพราะ backend mount ทุก route ไว้ใต้ prefix นั้น

ที่อยู่นี้ถูก**ฝังตายตอน build** เปลี่ยนจากหน้า Settings ในแอปไม่ได้ (หน้า Settings
เขียนบอกผู้ใช้ไว้แล้ว) แปลว่า **หนึ่ง APK = หนึ่งปลายทาง** ถ้าต้องการทั้ง staging
และ production ต้อง build สองรอบ

### ⚠️ กับดัก Metro cache — ตรวจพบจริงระหว่างเตรียมงานนี้

ตอนทดสอบ ผมตั้ง `EXPO_PUBLIC_API_URL` แล้ว export ปรากฏว่า Expo ขึ้นว่า
`env: load .env` และ `env: export EXPO_PUBLIC_API_URL` **แต่ค่านั้นไม่ได้เข้า bundle**
และ bundle hash เหมือนเดิมเป๊ะ

สาเหตุคือ Metro cache transform ไว้ พอล้าง cache ด้วย `--clear` แล้ว hash เปลี่ยนทันที
และ URL เข้า bundle จริง

```
ไม่ล้าง cache : entry-90ab697e10f9a565a666065e7a745140.hbc  ← ไม่มี URL
ล้าง cache    : entry-9ace9794d654ae5645646dcc2df3f0c4.hbc  ← มี URL
```

**ผลที่ตามมา:** ถ้า build ในเครื่องตัวเองโดยไม่ล้าง cache อาจได้ APK ที่ชี้ไปผิด
server โดยไม่มีอะไรเตือนเลย — EAS cloud build ไม่เจอปัญหานี้เพราะเริ่มจากเครื่องเปล่า
แต่ถ้า build local **ต้องใส่ `--clear` เสมอ**

---

## Build Profiles ใน `eas.json`

| Profile | Distribution | Android | ใช้เมื่อไหร่ |
|---|---|---|---|
| `development` | internal | **APK** | ต้องมี dev client รันคู่กับ Metro |
| `preview` | internal | **APK** | **ตัวนี้คือที่ต้องการ** — ติดตั้งลงเครื่องได้เลย ไม่ต้องมี Metro |
| `production` | store | app-bundle (AAB) | สำหรับ Play Store เท่านั้น ยังไม่ใช้ |

`appVersionSource: "remote"` ให้ EAS คุมเลข versionCode เอง จะได้ไม่ชนกันเวลา build ซ้ำ

---

## ขั้นตอน (ยังไม่ได้ทำ — รอการอนุมัติ)

```bash
cd mobile
npm install -g eas-cli
eas login                 # ต้องใช้บัญชี Expo ของเจ้าของระบบ
eas init                  # สร้าง extra.eas.projectId -- ผูกกับบัญชีถาวร
```

จากนั้นตั้งที่อยู่ backend แล้ว build:

```bash
eas build --platform android --profile preview
```

ตั้ง `EXPO_PUBLIC_API_URL` ได้สองทาง — ผ่าน EAS Secrets (แนะนำ) หรือไฟล์ `.env`:

```bash
eas secret:create --scope project --name EXPO_PUBLIC_API_URL --value "https://<host>/api"
```

เสร็จแล้ว EAS จะให้ลิงก์ดาวน์โหลด `.apk` เอาไปติดตั้งบนเครื่องได้เลย
(ต้องเปิด "ติดตั้งจากแหล่งที่ไม่รู้จัก" บน Android)

---

## Blockers ที่ต้องตัดสินใจก่อน build

### 1. Hermes V1 memory regression (SDK 56)

`expo-doctor` รายงานว่า:

> This project uses Hermes V1 with expo@56.0.24, which is affected by a known
> memory regression. Hermes V1 250829098.0.15 and earlier are affected;
> 250829098.0.16 is the first version that contains the fix.

ทางแก้ทางเดียวคืออัปเป็น **SDK 57** ซึ่งเป็นงานคนละเรื่องและใหญ่พอสมควร

**ทำไมเรื่องนี้สำคัญกับงานคลัง:** แอปนี้พนักงานเปิดทิ้งไว้ทั้งกะ ปัญหาหน่วยความจำ
จะสะสมตามเวลา ต่างจากแอปที่เปิดๆ ปิดๆ — และเครื่องสแกนในคลังมักมี RAM น้อย

APK ยัง build ได้และใช้งานได้ นี่ไม่ใช่ปัญหาตอน build แต่ควรรู้ก่อนแจกให้พนักงาน

### 2. ยังไม่ได้เชื่อมบัญชี EAS

ไม่มี `extra.eas.projectId` ใน `app.json` ซึ่ง `eas init` จะเป็นคนใส่ให้
ต้องใช้**บัญชี Expo ของเจ้าของระบบ** และการ build จะใช้โควตาของบัญชีนั้น
(ดูราคาที่ https://expo.dev/pricing) — ผมทำแทนไม่ได้และไม่ควรทำแทน

### 3. ต้องเลือกว่า APK ชี้ไป backend ตัวไหน

ตามข้อกำหนดที่ให้ไว้ว่า *"ห้ามใช้ Production API โดยไม่ได้รับอนุมัติ"* ผมจึง**ไม่ได้
ใส่ค่า production ลงไฟล์ไหนเลย** `.env.example.preview` เขียนไว้เป็นตัวเลือกเฉยๆ

ตัวเลือก:

| ปลายทาง | ข้อดี | ข้อเสีย |
|---|---|---|
| Backend local (LAN) | ไม่แตะ production | ใช้ได้เฉพาะใน office ที่ Wi-Fi เดียวกัน |
| Staging | ปลอดภัย ทดสอบได้จากทุกที่ | **ยังไม่มี staging backend** ต้องตั้งก่อน |
| Production | ทดสอบได้ทันทีจากทุกที่ | **ต้องได้รับอนุมัติ** และพนักงานจะแตะข้อมูลจริง |

### 4. ไม่มี `expo-updates`

แปลว่าแก้อะไรต้อง **build ใหม่และติดตั้งใหม่ทุกเครื่อง** ไม่มี OTA
ถ้าจะแจกให้พนักงานหลายสิบคน ควรพิจารณาเพิ่ม `expo-updates` ก่อน ไม่งั้นการแก้บั๊ก
แต่ละครั้งจะกลายเป็นงานเดินเก็บเครื่อง

---

## สิ่งที่ยังพิสูจน์ไม่ได้จากเครื่องนี้

- APK ติดตั้งแล้วเปิดได้จริงไหม
- กล้องสแกนบาร์โค้ดทำงานบนเครื่องจริงไหม
- Offline queue กับการ sync ทำงานถูกไหม
- แอปกินแรมเท่าไหร่เมื่อเปิดทั้งกะ (เกี่ยวกับ Blocker ข้อ 1 โดยตรง)

ทั้งหมดนี้ต้อง build แล้วติดตั้งทดสอบจริงเท่านั้น
