import { describe, it, expect } from 'vitest';
import {
  roundHalfUp,
  toMinorUnits,
  toMajorUnits,
  formatCurrency,
  calculateLineTotal,
  calculateInvoiceTotals,
  getCurrencyDecimals,
} from '../src/lib/calculations.js';

describe('Calculations & Rounding Engine', () => {
  describe('roundHalfUp', () => {
    it('rounds numbers with decimal >= 0.5 away from zero', () => {
      expect(roundHalfUp(1.5)).toBe(2);
      expect(roundHalfUp(2.5)).toBe(3);
      expect(roundHalfUp(3.5)).toBe(4);
      expect(roundHalfUp(10.51)).toBe(11);
      expect(roundHalfUp(705.7875)).toBe(706);
    });

    it('rounds numbers with decimal < 0.5 towards zero', () => {
      expect(roundHalfUp(1.49)).toBe(1);
      expect(roundHalfUp(2.4)).toBe(2);
      expect(roundHalfUp(10.0)).toBe(10);
    });

    it('handles negative numbers correctly', () => {
      expect(roundHalfUp(-1.5)).toBe(-2);
      expect(roundHalfUp(-1.49)).toBe(-1);
    });
  });

  describe('Currency minor units conversions', () => {
    it('returns correct decimals for different currency standards', () => {
      expect(getCurrencyDecimals('USD')).toBe(2);
      expect(getCurrencyDecimals('EUR')).toBe(2);
      expect(getCurrencyDecimals('JPY')).toBe(0);
      expect(getCurrencyDecimals('BHD')).toBe(3);
    });

    it('converts major units to minor units for 2-decimal currencies', () => {
      expect(toMinorUnits(15.25, 'USD')).toBe(1525);
      expect(toMinorUnits('49.99', 'EUR')).toBe(4999);
      expect(toMinorUnits(0.01, 'USD')).toBe(1);
    });

    it('converts major units to minor units for 0-decimal currencies (JPY)', () => {
      expect(toMinorUnits(1500, 'JPY')).toBe(1500);
      expect(toMinorUnits('25000', 'JPY')).toBe(25000);
    });

    it('converts major units to minor units for 3-decimal currencies (BHD)', () => {
      expect(toMinorUnits(1.250, 'BHD')).toBe(1250);
      expect(toMinorUnits('0.005', 'BHD')).toBe(5);
    });

    it('converts minor units back to major units', () => {
      expect(toMajorUnits(1525, 'USD')).toBe(15.25);
      expect(toMajorUnits(1500, 'JPY')).toBe(1500);
      expect(toMajorUnits(1250, 'BHD')).toBe(1.25);
    });
  });

  describe('calculateLineTotal', () => {
    it('calculates standard integer line total (T1.1)', () => {
      // 3 items at $15.25 each (1525 cents) = 4575 cents
      expect(calculateLineTotal(3, 1525)).toBe(4575);
    });

    it('handles fractional quantity with half-up rounding (T1.2)', () => {
      // 1.25 hours at $55.00/hr (5500 cents) = 6875 cents ($68.75)
      expect(calculateLineTotal(1.25, 5500)).toBe(6875);
    });

    it('handles 0-decimal currency amounts (T1.3)', () => {
      // 3 units at ¥1500 = ¥4500
      expect(calculateLineTotal(3, 1500)).toBe(4500);
    });

    it('rejects invalid or non-positive quantities and prices', () => {
      expect(calculateLineTotal(0, 1000)).toBe(0);
      expect(calculateLineTotal(-2, 1000)).toBe(0);
      expect(calculateLineTotal(2, -500)).toBe(0);
      expect(calculateLineTotal('invalid', 1000)).toBe(0);
    });
  });

  describe('calculateInvoiceTotals', () => {
    it('calculates basic subtotal without discount or tax', () => {
      const items = [
        { quantity: 2, unit_price: 1000 }, // 2000
        { quantity: 1, unit_price: 3500 }, // 3500
      ];
      const result = calculateInvoiceTotals({ lineItems: items });

      expect(result.subtotal).toBe(5500);
      expect(result.discountAmount).toBe(0);
      expect(result.taxableAmount).toBe(5500);
      expect(result.taxAmount).toBe(0);
      expect(result.total).toBe(5500);
      expect(result.lineTotals).toEqual([2000, 3500]);
    });

    it('applies percentage discount in basis points (T1.4)', () => {
      // Subtotal $100.00 (10000 cents), 15% discount (1500 basis points)
      const items = [{ quantity: 1, unit_price: 10000 }];
      const result = calculateInvoiceTotals({
        lineItems: items,
        discountType: 'percentage',
        discountValue: 1500, // 15%
      });

      expect(result.subtotal).toBe(10000);
      expect(result.discountAmount).toBe(1500);
      expect(result.taxableAmount).toBe(8500);
      expect(result.total).toBe(8500);
    });

    it('clamps fixed discount if it exceeds subtotal (T1.5)', () => {
      // Subtotal $50.00 (5000 cents), discount $60.00 (6000 cents)
      const items = [{ quantity: 1, unit_price: 5000 }];
      const result = calculateInvoiceTotals({
        lineItems: items,
        discountType: 'fixed',
        discountValue: 6000,
      });

      expect(result.subtotal).toBe(5000);
      expect(result.discountAmount).toBe(5000); // clamped
      expect(result.taxableAmount).toBe(0);
      expect(result.total).toBe(0);
    });

    it('applies tax after discount with exact half-up rounding (T1.6)', () => {
      // Subtotal: 8555 cents ($85.55), Tax Rate: 8.25%
      // Tax: 8555 * 8.25 / 100 = 705.7875 -> rounds to 706 cents ($7.06)
      // Total: 8555 + 706 = 9261 cents ($92.61)
      const items = [{ quantity: 1, unit_price: 8555 }];
      const result = calculateInvoiceTotals({
        lineItems: items,
        taxRate: 8.25,
      });

      expect(result.subtotal).toBe(8555);
      expect(result.discountAmount).toBe(0);
      expect(result.taxableAmount).toBe(8555);
      expect(result.taxAmount).toBe(706);
      expect(result.total).toBe(9261);
    });

    it('computes combined discount and tax correctly', () => {
      // Subtotal: $100.00 (10000 cents)
      // 10% discount (1000 basis points) -> Discount: 1000 cents, Taxable: 9000 cents
      // 18% tax -> 9000 * 18% = 1620 cents
      // Total: 9000 + 1620 = 10620 cents
      const items = [{ quantity: 2, unit_price: 5000 }];
      const result = calculateInvoiceTotals({
        lineItems: items,
        discountType: 'percentage',
        discountValue: 1000,
        taxRate: 18,
      });

      expect(result.subtotal).toBe(10000);
      expect(result.discountAmount).toBe(1000);
      expect(result.taxableAmount).toBe(9000);
      expect(result.taxAmount).toBe(1620);
      expect(result.total).toBe(10620);
    });
  });

  describe('formatCurrency', () => {
    it('formats USD values properly', () => {
      const formatted = formatCurrency(1050, 'USD');
      expect(formatted).toContain('10.50');
      expect(formatted).toContain('$');
    });

    it('formats JPY values with 0 decimals', () => {
      const formatted = formatCurrency(1500, 'JPY');
      expect(formatted).toContain('1,500');
      expect(formatted).not.toContain('.00');
    });
  });
});

