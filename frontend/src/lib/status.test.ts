import { describe, expect, test } from 'vitest';
import { toneOf, statusClasses, TONE_SUBTLE, TONE_SOLID, TONE_TEXT, TONE_BORDER, type Tone } from './status';
import type { StockStatus, RequestStatus, RequestStage } from '@/types';

/**
 * Before lib/status.ts there were 26 separate status-to-colour maps and the
 * same status rendered differently on different screens (audit F-13). This file
 * is the one table now, so the thing worth protecting is that it stays complete:
 * a status missing from it does not throw, it quietly renders grey, which looks
 * deliberate and is how DAMAGED could end up indistinguishable from DRAFT.
 *
 * The `satisfies` below is what keeps this honest over time. Add a value to
 * StockStatus, RequestStatus or RequestStage and `tsc` fails here until someone
 * says what colour it is — the test cannot silently drift behind the types.
 */
const EXPECTED = {
  // in-progress states are deliberately calm rather than colourful
  PENDING_RECEIVING: 'neutral',
  RESERVED: 'neutral',
  PICKING: 'neutral',
  PICKED: 'neutral',
  PACKED: 'neutral',
  READY_FOR_PICKUP: 'neutral',
  SHIPPED: 'neutral',
  ISSUED_TO_RMA: 'neutral',
  CONSUMED: 'neutral',
  RETURNED_UNUSED: 'neutral',
  CLOSED: 'neutral',
  CANCELLED: 'neutral',
  DRAFT: 'neutral',
  SUBMITTED: 'neutral',
  IN_FULFILLMENT: 'neutral',
  ISSUED: 'neutral',
  // good outcomes
  AVAILABLE: 'success',
  APPROVED: 'success',
  COMPLETED: 'success',
  // waiting on a person
  PENDING_INSPECTION: 'warning',
  PENDING_APPROVAL: 'warning',
  RTV_PENDING: 'warning',
  RTV_SHIPPED: 'warning',
  // something is wrong with the goods
  QUARANTINE: 'danger',
  DAMAGED: 'danger',
  DOA: 'danger',
  REJECTED: 'danger',
} satisfies Record<StockStatus | RequestStatus | RequestStage, Tone>;

describe('the one status table', () => {
  test.each(Object.entries(EXPECTED))('%s is %s', (status, tone) => {
    expect(toneOf(status)).toBe(tone);
  });

  test('a status that means trouble is never the same colour as an idle one', () => {
    for (const bad of ['DAMAGED', 'DOA', 'QUARANTINE', 'REJECTED']) {
      expect(toneOf(bad)).toBe('danger');
      expect(toneOf(bad)).not.toBe(toneOf('DRAFT'));
    }
  });

  test('lower case and mixed case resolve the same', () => {
    expect(toneOf('available')).toBe('success');
    expect(toneOf('Damaged')).toBe('danger');
  });

  test('nothing, or a status nobody has mapped, is grey rather than a crash', () => {
    for (const v of [null, undefined, '', 'NOT_A_REAL_STATUS']) {
      expect(toneOf(v)).toBe('neutral');
    }
  });

  test('an override wins, for a domain that genuinely disagrees', () => {
    expect(toneOf('CLOSED', { CLOSED: 'success' })).toBe('success');
    expect(toneOf('CLOSED')).toBe('neutral');
  });
});

describe('every tone renders to real classes', () => {
  const TONES: Tone[] = ['neutral', 'success', 'warning', 'danger', 'info'];

  test.each(TONES)('%s has a class in all four maps', (tone) => {
    for (const map of [TONE_SUBTLE, TONE_SOLID, TONE_TEXT, TONE_BORDER]) {
      expect(map[tone]).toBeTruthy();
      expect(map[tone].trim()).not.toBe('');
    }
  });

  test('statusClasses always returns something paintable', () => {
    for (const status of [...Object.keys(EXPECTED), 'UNKNOWN', '', null]) {
      const cls = statusClasses(status as string);
      expect(typeof cls).toBe('string');
      expect(cls.trim()).not.toBe('');
    }
  });

  test('a subtle surface always carries both a background and a text colour', () => {
    // half of this pair going missing is how text ends up the same colour as
    // the chip it sits on
    for (const tone of TONES) {
      expect(TONE_SUBTLE[tone]).toMatch(/\bbg-/);
      expect(TONE_SUBTLE[tone]).toMatch(/\btext-/);
    }
  });

  test('the five tones are distinct — no two share a subtle surface', () => {
    const seen = new Set(TONES.map((t) => TONE_SUBTLE[t]));
    expect(seen.size).toBe(TONES.length);
  });
});
