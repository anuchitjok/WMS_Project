import { api } from './api';
import { getT } from '../i18n';
import { deviceId, newClientScanId } from '../lib/device';
import type { Product, StockItem } from '../types/entities';

/**
 * The scan module (backend/src/scan).
 *
 * The server parses and resolves a barcode, so the device never guesses what a
 * code means from its prefix. It understands:
 *
 *   TYPE|value   canonical internal codes — SKU|, ITM|, LOC|wh|rack|slot,
 *                BOX|, REQ|, SHP|, AST|, SN|
 *   (01)…(21)…   GS1 application identifiers
 *   a request QR URL
 *   anything else → tried as a product code, then a serial, then a batch
 *
 * Every state-changing scan is logged as an immutable ScanEvent and is
 * idempotent on `clientScanId`, which is what makes an offline queue safe to
 * replay through POST /scan/batch.
 */
export type ScanWorkflow =
  | 'LOOKUP' | 'RECEIVE' | 'PUTAWAY' | 'PICK' | 'PACK' | 'SHIP'
  | 'TRANSFER' | 'COUNT' | 'ADJUST' | 'RTV';

/** Every outcome the server can report. None of them is an exception. */
export type ScanResultCode =
  | 'SUCCESS'
  | 'NOT_FOUND'
  | 'DUPLICATE'
  | 'FORBIDDEN'
  | 'OUT_OF_SCOPE'
  | 'RETIRED'
  | 'ERROR';

/** The three workflows that answer RETIRED: scanning cannot revive them. */
export const RETIRED_WORKFLOWS: ScanWorkflow[] = ['TRANSFER', 'COUNT', 'ADJUST'];

export type ScanEntityType =
  | 'product' | 'stockItem' | 'location' | 'container' | 'request' | 'shipment' | 'asset' | 'serial' | null;

export interface ParsedBarcode {
  symbology: 'CODE128' | 'QR' | 'GS1' | 'DATAMATRIX' | 'UNKNOWN';
  type: 'product' | 'stockItem' | 'location' | 'container' | 'request' | 'shipment' | 'asset' | 'serial' | 'unknown';
  value: string;
  gs1?: { gtin?: string; serial?: string; batch?: string; expiry?: string };
}

export interface ValidateResult {
  parsed: ParsedBarcode;
  found: boolean;
  entityType: ScanEntityType;
  entity: (StockItem & Record<string, unknown>) | (Product & Record<string, unknown>) | Record<string, unknown> | null;
}

export interface ScanEvent {
  id: string;
  clientScanId?: string | null;
  workflow: ScanWorkflow;
  rawValue: string;
  symbology?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  warehouseId?: string | null;
  result: ScanResultCode;
  message?: string | null;
  createdAt: string;
}

export interface ScanOutcome {
  /** True when this clientScanId was already recorded: nothing was applied. */
  duplicate: boolean;
  result?: ScanResultCode;
  message?: string | null;
  entityType?: ScanEntityType;
  entity?: unknown;
  event: ScanEvent;
}

export interface ScanContext {
  locationKey?: string;
  requestId?: string;
  taskId?: string;
  sessionId?: string;
  lineId?: string;
  countedQty?: number;
  grId?: string;
  transferId?: string;
  rtvCaseId?: string;
}

export const scanService = {
  /** Parse and resolve only — no ScanEvent, no state change. */
  async validate(rawValue: string) {
    const { data } = await api.post('/scan/validate', { rawValue });
    return data as ValidateResult;
  },

  /** The same answer as validate, as a GET, for a code already in hand. */
  async resolve(rawValue: string) {
    const { data } = await api.get(`/barcode/resolve/${encodeURIComponent(rawValue)}`);
    return data as ValidateResult;
  },

  /**
   * Execute a scan. `clientScanId` is generated here unless the caller passes
   * one — an offline queue passes its own, so a replay is recognised as the
   * same scan rather than a second one.
   */
  async scan(args: {
    workflow: ScanWorkflow;
    rawValue: string;
    context?: ScanContext;
    clientScanId?: string;
  }) {
    const { data } = await api.post('/scan', {
      workflow: args.workflow,
      rawValue: args.rawValue,
      ...(args.context ? { context: args.context } : {}),
      clientScanId: args.clientScanId ?? newClientScanId(),
      deviceId: await deviceId(),
    });
    return data as ScanOutcome;
  },

  /** Offline replay. Idempotent per clientScanId; order is preserved. */
  async batch(scans: { workflow: ScanWorkflow; rawValue: string; context?: ScanContext; clientScanId: string }[]) {
    const id = await deviceId();
    const { data } = await api.post('/scan/batch', {
      scans: scans.map((s) => ({ ...s, deviceId: id })),
    });
    return data as { total: number; applied: number; duplicates: number; results: ScanOutcome[] };
  },

  async history(params: { entityId?: string; serial?: string; workflow?: ScanWorkflow; limit?: number } = {}) {
    const { data } = await api.get('/scan/history', { params });
    return data as ScanEvent[];
  },
};

/** What a result code means to the person holding the scanner. */
export function describeScan(result: ScanResultCode | undefined, message?: string | null): {
  tone: 'good' | 'warn' | 'bad';
  title: string;
  detail: string;
} {
  // The server's own message wins where there is one: it names the stock row,
  // the expected status or the retired workflow, and is not translated.
  const { m } = getT();
  const r = m.scan.result;
  switch (result) {
    case 'SUCCESS':
      return { tone: 'good', title: r.scanned.title, detail: message ?? r.scanned.detail };
    case 'DUPLICATE':
      return { tone: 'warn', title: r.duplicate.title, detail: message ?? r.duplicate.detail };
    case 'NOT_FOUND':
      return { tone: 'bad', title: r.notFound.title, detail: message ?? r.notFound.detail };
    case 'FORBIDDEN':
      return { tone: 'bad', title: r.forbidden.title, detail: message ?? r.forbidden.detail };
    case 'OUT_OF_SCOPE':
      return { tone: 'bad', title: r.outOfScope.title, detail: message ?? r.outOfScope.detail };
    case 'RETIRED':
      return { tone: 'bad', title: r.retired.title, detail: message ?? r.retired.detail };
    default:
      return { tone: 'bad', title: r.failed.title, detail: message ?? r.failed.detail };
  }
}
