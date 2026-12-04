# Offline-first behaviour

The warehouse floor has dead spots. The app is built so a scan taken in one is not
lost, and — just as important — is **never reported as done before the server says so.**

## What is queued, and what is not

| Action | Offline? | Why |
| --- | --- | --- |
| Scans (`POST /scan`) | **queued** | Each carries a `clientScanId`, and the server replays them idempotently through `POST /scan/batch`. |
| Reads (lists, details, history) | served from cache | React Query holds them with `networkMode: 'offlineFirst'`, so a screen opens with the last known data and says it is stale. |
| Every other write (approve, pack, hand over, declare DOA, relocate) | **refused while offline** | They have no idempotency key on the server. Replaying one could approve a request twice. The mutation defaults are `networkMode: 'online'` and `retry: false`, so the screen reports "no connection" rather than queueing. |

Nothing else is invented client-side. If a workflow needs an offline queue later, it
needs a server-side idempotency key first.

## The outbox

`src/lib/db.ts` opens a WAL-mode SQLite database with one table:

```
outbox(client_scan_id TEXT PRIMARY KEY, workflow, raw_value, context, label,
       created_at, status, attempts, last_attempt_at, result_code, message)
```

`client_scan_id` **is** the primary key, which is what makes the queue safe: enqueuing
the same scan twice replaces the row instead of adding a second one, and the server
recognises the same id as a duplicate however many times it arrives.

Statuses: `PENDING` → (`DONE` | `DUPLICATE` | `FAILED`).

### The id is minted before the request leaves

`src/hooks/use-scan.ts` generates the `clientScanId` first, then sends. If the answer is
lost in flight — the request may well have been applied — the scan is queued under the
**same** id. The replay then comes back `duplicate: true`, and the screen shows
"already recorded", not "recorded again".

A failure is only queued when it is a transport failure (`!err.response`). An HTTP
answer, including a 4xx, is a real answer: it is shown, not queued.

### Classification

`src/services/outbox-rules.ts` holds the decision table as pure functions, so
`qa/unit-outbox.mjs` tests it without a server or a device:

- `duplicate` → `DUPLICATE` (the work was already done; nothing to retry)
- `SUCCESS` → `DONE`
- anything else → `FAILED` (the server's own message is kept and shown)

`matchResult` pairs each batch answer with its row by `event.clientScanId`, falling back
to position only if the server did not echo one.

### Draining

`src/hooks/use-outbox.ts` drains the queue on two events only — coming back online
(`onlineManager`) and the app returning to the foreground (`AppState`) — never on a
timer. One `POST /scan/batch` carries the whole pending set. If the transport itself
fails, every row goes back to `PENDING` with `attempts + 1`; no row is lost and no row
is marked done on a guess.

## What the user sees

- `OfflineBanner` sits above the scan surfaces: offline, or online with a queue still
  draining.
- `ScanResultCard` shows a queued scan in its own tone, worded as *waiting to be sent* —
  it never says the stock moved.
- `app/outbox.tsx` lists the queue with its status and the server's message, and offers
  retry (same id), discard, and clear-settled.

## Connectivity

`src/lib/online.ts` wires NetInfo into React Query: online means
`isConnected && isInternetReachable !== false`. A captive portal — associated but with no
route out — therefore counts as offline, which is the honest answer on a site WiFi.

## Not yet verified

- Behaviour on a real Zebra/Honeywell device, and across a genuine WiFi roam between
  access points. Tested so far against the local QA API by dropping the connection.
- Queue sizes beyond a few hundred rows; `POST /scan/batch` is sent as one request, so a
  very large backlog may need chunking.
