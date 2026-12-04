# Scanning

## The scanner is a keyboard

Every warehouse handheld this WMS will meet — Zebra TC/MC, Honeywell CT/EDA,
Datalogic Memor, and the cheap Android guns — ships in **keyboard wedge** mode:
pull the trigger, and the decoded barcode is typed into whatever field has
focus, followed by Enter. Nothing is installed on the app side and no vendor SDK
is linked.

So the app's whole hardware-scanner story is three rules, all in
`src/components/scanner/ScanInput.tsx`:

1. **Keep a field focused.** `useFocusEffect` claims focus when the screen comes
   forward, and focus is taken back after each scan. A field on a screen the
   worker has navigated away from must never swallow a scan, which is why this
   is tied to screen focus and not to mount.
2. **Enter is the scan.** `onSubmitEditing` fires the scan; `blurOnSubmit={false}`
   and `submitBehavior="submit"` keep the field ready for the next unit without
   anyone touching the glass.
3. **Drop the second copy.** The same code again inside `cooldownMs` is ignored
   and *said to be ignored* — a held trigger and a wedge that sends both a
   newline and a submit both produce one scan, not two. The default is 1200 ms;
   0 turns it off for counting identical units.

### What was NOT done, and why

- **No vendor DataWedge / intent API.** DataWedge can broadcast an Android
  intent instead of typing, which survives a field losing focus. It needs a
  native module and a per-vendor profile pushed to each device. Wedge mode
  covers every gun with no setup; the intent path is worth it only if a
  particular site turns wedge mode off.
- **No audible beep.** A beep needs an audio package (`expo-audio`) and a sound
  asset. Neither is in this project, and this work does not add a dependency
  and a binary file to make a noise. The scanner's own beeper is usually on
  anyway, and it is louder than a phone. Haptics cover the app side:
  `src/lib/scan-feedback.ts` — one buzz for a good scan, a warning pattern for a
  refusal, a double heavy buzz for a failure.

## The server decides what a code means

`POST /scan/validate` (and `GET /barcode/resolve/:raw`) parse and resolve, with
no write and no ScanEvent. The device must not guess from prefixes — the old
scan screen routed on `LOC-`, `PICK-` and `ASN-`, none of which this WMS issues.

What the parser understands (`backend/src/scan/barcode-parser.service.ts`):

| Input | Read as |
| --- | --- |
| `SKU\|DEMO-P0001` | product |
| `ITM\|<id>` | stock row |
| `SN\|<serial>` | serial |
| `LOC\|WH\|RACK\|SLOT` | location |
| `BOX\|BOX-000123` | container |
| `REQ\|DEMO-WR-0001` | request |
| `SHP\|…`, `AST\|…` | shipment, asset |
| `(01)…(21)…(10)…` | GS1 — GTIN, serial, batch, expiry |
| a request QR URL | request |
| anything else | product code, then serial, then batch |

## A scan that changes something

`POST /scan` takes a `workflow` and the raw value, and answers **200 with a
result code** even when it refuses:

`SUCCESS` · `NOT_FOUND` · `DUPLICATE` · `FORBIDDEN` · `OUT_OF_SCOPE` ·
`RETIRED` · `ERROR`

A caller that only checks for an HTTP error will report a refusal as a success,
so `useWorkflowScan` reads `result` and `describeScan()` turns it into something
a person can act on.

Where the app uses it:

| Screen | Workflow | Context | What it does |
| --- | --- | --- | --- |
| Picking | `PICK` | `taskId` | confirms the line holding the scanned unit, through the same PickingService the web board uses |
| Receiving | `RECEIVE` | `grId` | checks a unit belongs to this receipt — no state change |
| Scan tab | *(validate)* | — | look-up only |

`TRANSFER`, `COUNT` and `ADJUST` answer `RETIRED`, so no screen offers them.
Put-away scanning goes through `PATCH /putaway/:id/confirm` rather than
`POST /scan`, because the put-away screen already holds the stock row and the
server validates the slot either way.

### Idempotency, and why retry is off

Every scan carries a `clientScanId`; `ScanEvent.clientScanId` is unique, so a
replay returns the first outcome with `duplicate: true` instead of applying the
work twice. That is what makes `POST /scan/batch` safe for an offline queue to
replay.

`useWorkflowScan` sets `retry: false` deliberately. An automatic retry would
reuse the id, so a scan that genuinely failed in transit would come back
"already scanned". A retry is the worker pulling the trigger again, with a new
id. The offline queue (next phase) keeps one id per queued scan for exactly the
opposite reason: there, the same id *must* be reused.

`deviceId` is generated once and kept in the secure store
(`src/lib/device.ts`). It is random — not the IMEI, not the MAC, nothing read
off the hardware or the person.

## Hardware not yet verified

No handheld scanner and no Android device were available for this work. What
has been exercised: the server contracts (see `qa/integration-scan.mjs`), and
the wedge path as a keyboard — typing a code and pressing Enter is the same
event a wedge produces, which is what the field listens for. What has **not**
been verified on hardware:

- a real Zebra / Honeywell trigger pull, including its own beep and timing
- whether a given gun sends `\r`, `\n`, or a tab (a tab would need
  `onKeyPress` handling; Enter is the default on every device checked in docs)
- the camera path on a physical camera, including torch and low light
- focus behaviour when the gun's wedge keyboard replaces the soft keyboard

These need a device in hand. They are not claimed as passing.

## One quirk worth knowing

`doPick` reports `DUPLICATE` from `FulfillmentTaskItem.pickedAt`. The demo seed
leaves `pickedAt` null on lines whose stock row is already `PICKED`, so there a
second scan comes back as `ERROR` — *"Stock item … is PICKED; expected RESERVED
or PICKING"* — rather than "already picked". Real data sets both together
(`confirmPick` writes `pickedAt` and transitions the stock in one transaction),
so this only shows on inconsistent seed data. The unit is not picked twice
either way, which is what matters; `describeScan` renders both as a refusal the
worker can act on.
