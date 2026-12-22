import { describe, expect, test } from 'vitest';
import {
  roundTo, toCm, fromCm, lengthInputText, isLengthUnit,
  LENGTH_UNITS, UNIT_DECIMALS, type LengthUnit,
} from './length';

/**
 * These numbers are rack and warehouse dimensions. They are typed in metres,
 * centimetres or millimetres, stored as centimetres, and read back in whichever
 * unit the user has chosen. A rounding error here does not look like a bug —
 * it looks like a rack that is 3.99m instead of 4m, which nobody questions
 * until a pallet does not fit.
 */
describe('roundTo: float noise must not reach the stored value', () => {
  test('the cases IEEE 754 gets wrong', () => {
    expect(roundTo(12.3456 * 100, 2)).toBe(1234.56); // not 1234.5600000000002
    expect(roundTo(0.1 * 3, 2)).toBe(0.3);           // not 0.30000000000000004
    expect(roundTo(1.005, 2)).toBe(1.01);
    expect(roundTo(2.675, 2)).toBe(2.68);
  });

  test('negatives round half toward +Infinity, as Math.round does', () => {
    // Not a typo and not round-half-away-from-zero: Math.round(-123.5) is -123.
    // Lengths here are never negative, so this only pins the behaviour down.
    expect(roundTo(-1.235, 2)).toBe(-1.23);
    expect(roundTo(-1.236, 2)).toBe(-1.24);
    expect(roundTo(0, 4)).toBe(0);
    expect(Object.is(roundTo(0, 2), 0)).toBe(true);
  });

  test('a value that is not a number is not silently turned into one', () => {
    expect(roundTo(NaN, 2)).toBeNaN();
    expect(roundTo(Infinity, 2)).toBeNaN();
  });
});

describe('toCm / fromCm', () => {
  test('each unit converts at its real scale', () => {
    expect(toCm(1, 'm')).toBe(100);
    expect(toCm(1, 'cm')).toBe(1);
    expect(toCm(1, 'mm')).toBe(0.1);
    expect(toCm(2.5, 'm')).toBe(250);
    expect(toCm(12.3456, 'm')).toBe(1234.56);
  });

  test('reading back gives the number that was typed', () => {
    expect(fromCm(100, 'm')).toBe(1);
    expect(fromCm(250, 'm')).toBe(2.5);
    expect(fromCm(1, 'mm')).toBe(10);
    expect(fromCm(0.1, 'mm')).toBe(1);
  });

  /**
   * The precision contract, which was not written down anywhere before:
   * storage is centimetres at 2 decimals, so the smallest distinguishable
   * step is 0.01 cm = 0.1 mm. A value round-trips exactly when it fits that
   * step in its own unit — mm to 1 decimal, cm to 2, m to 4. 12.34 mm does
   * not: it is 1.234 cm, stored as 1.23, and reads back 12.3 mm.
   */
  test('a value within the stored precision survives a round trip', () => {
    const typed: Record<LengthUnit, number[]> = {
      m: [0.5, 1, 2.5, 12.3456, 40],
      cm: [0.5, 1, 2.5, 12.34, 1200],
      mm: [0.5, 1, 2.5, 12.3, 1200],
    };
    for (const unit of LENGTH_UNITS) {
      for (const v of typed[unit]) {
        expect(fromCm(toCm(v, unit)!, unit)).toBe(v);
      }
    }
  });

  test('a value finer than the stored step is quantised, not corrupted', () => {
    // 12.34 mm cannot be stored exactly; it must land on the nearest 0.1 mm,
    // never on something wild.
    expect(fromCm(toCm(12.34, 'mm')!, 'mm')).toBe(12.3);
    expect(fromCm(toCm(12.36, 'mm')!, 'mm')).toBe(12.4);
    // and the error is always within half a step
    for (const v of [12.34, 0.07, 99.99, 5.55]) {
      const back = fromCm(toCm(v, 'mm')!, 'mm')!;
      expect(Math.abs(back - v)).toBeLessThanOrEqual(0.05 + 1e-9);
    }
  });

  test('strings from an input field are accepted', () => {
    expect(toCm('2.5', 'm')).toBe(250);
    expect(fromCm('250', 'm')).toBe(2.5);
  });

  test('blank, null and rubbish are undefined, never 0', () => {
    for (const bad of ['', null, undefined, 'abc', NaN, Infinity]) {
      expect(toCm(bad as never, 'm')).toBeUndefined();
      expect(fromCm(bad as never, 'm')).toBeUndefined();
    }
  });

  test('zero is a real value and is kept', () => {
    expect(toCm(0, 'm')).toBe(0);
    expect(fromCm(0, 'm')).toBe(0);
  });

  test('each unit keeps enough decimals to write a 2dp centimetre exactly', () => {
    // 0.01 cm is the smallest stored step; every unit must render it losslessly.
    for (const unit of LENGTH_UNITS) {
      const back = fromCm(0.01, unit)!;
      expect(toCm(back, unit)).toBe(0.01);
      expect(UNIT_DECIMALS[unit]).toBeGreaterThan(0);
    }
  });
});

describe('lengthInputText: what a number field is given', () => {
  test('trailing zeros are dropped', () => {
    expect(lengthInputText(4000, 'm')).toBe('40');
    expect(lengthInputText(100, 'm')).toBe('1');
  });

  test('nothing stored means an empty field, not "0" or "NaN"', () => {
    expect(lengthInputText(null, 'm')).toBe('');
    expect(lengthInputText(undefined, 'm')).toBe('');
    expect(lengthInputText('', 'm')).toBe('');
  });

  test('the text is always something a number input accepts', () => {
    for (const unit of LENGTH_UNITS) {
      for (const cm of [0.01, 1, 250, 1234.56]) {
        const text = lengthInputText(cm, unit);
        expect(text).toMatch(/^-?\d+(\.\d+)?$/);
        expect(Number.isNaN(Number(text))).toBe(false);
      }
    }
  });
});

describe('isLengthUnit', () => {
  test('accepts exactly the three units', () => {
    for (const u of LENGTH_UNITS) expect(isLengthUnit(u)).toBe(true);
    for (const bad of ['M', 'km', 'in', '', null, undefined, 0, {}]) {
      expect(isLengthUnit(bad)).toBe(false);
    }
  });

  test('narrows the type', () => {
    const v: unknown = 'cm';
    if (isLengthUnit(v)) {
      const u: LengthUnit = v;
      expect(u).toBe('cm');
    } else {
      throw new Error('should have narrowed');
    }
  });
});
