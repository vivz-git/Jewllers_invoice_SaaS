import { describe, it, expect } from 'vitest';
import {
  roundHalfUp,
  gramsToMilligrams,
  milligramsToGrams,
  formatGrams,
  calculateNetWeightMg,
  calculateMetalValuePaise,
  calculateMakingChargePaise,
  calculateLineItemTotalPaise,
  calculateDiscountPaise,
  calculateGstPaise,
  calculateRupeeRoundOffPaise,
  calculateJewelleryBill,
  formatPaiseToRupees,
  rupeesToPaise,
} from '../src/lib/jewelleryCalculations.js';

describe('JewelleryDesk Calculation Engine', () => {
  describe('Rounding utility (roundHalfUp)', () => {
    it('rounds half-up correctly for positive values', () => {
      expect(roundHalfUp(0.4)).toBe(0);
      expect(roundHalfUp(0.5)).toBe(1);
      expect(roundHalfUp(1.49)).toBe(1);
      expect(roundHalfUp(1.5)).toBe(2);
      expect(roundHalfUp(2.5)).toBe(3);
      expect(roundHalfUp(143252.97)).toBe(143253);
    });

    it('rounds half away from zero for negative values', () => {
      expect(roundHalfUp(-0.5)).toBe(-1);
      expect(roundHalfUp(-1.5)).toBe(-2);
      expect(roundHalfUp(-1.49)).toBe(-1);
    });

    it('rejects non-number and non-finite inputs with a clear error', () => {
      expect(() => roundHalfUp('100')).toThrowError(/Input must be a finite number/i);
      expect(() => roundHalfUp(NaN)).toThrowError(/Input must be a finite number/i);
      expect(() => roundHalfUp(Infinity)).toThrowError(/Input must be a finite number/i);
      expect(() => roundHalfUp(-Infinity)).toThrowError(/Input must be a finite number/i);
      expect(() => roundHalfUp(null)).toThrowError(/Input must be a finite number/i);
      expect(() => roundHalfUp(undefined)).toThrowError(/Input must be a finite number/i);
    });
  });

  describe('A. Weight Rules & Milligram Conversions', () => {
    it('converts decimal grams to integer milligrams accurately', () => {
      expect(gramsToMilligrams(18.5)).toBe(18500);
      expect(gramsToMilligrams('18.500')).toBe(18500);
      expect(gramsToMilligrams(0.85)).toBe(850);
      expect(gramsToMilligrams('0.850')).toBe(850);
      expect(gramsToMilligrams(4.255)).toBe(4255);
      expect(gramsToMilligrams('0.001')).toBe(1);
    });

    it('converts milligrams back to grams and formatted string', () => {
      expect(milligramsToGrams(17650)).toBe(17.65);
      expect(formatGrams(17650)).toBe('17.650');
      expect(formatGrams(4250)).toBe('4.250');
      expect(formatGrams(5)).toBe('0.005');
    });

    it('calculates net weight: Gross 18.500 g - Stones 0.850 g = Net 17.650 g', () => {
      const result = calculateNetWeightMg({
        grossWeightGrams: 18.5,
        stoneWeightGrams: 0.85,
      });
      expect(result.grossWeightMg).toBe(18500);
      expect(result.stoneWeightMg).toBe(850);
      expect(result.netWeightMg).toBe(17650);
      expect(result.netWeightGrams).toBe(17.65);
    });

    it('calculates plain gold net weight: Gross 4.250 g - Stones 0.000 g = Net 4.250 g', () => {
      const result = calculateNetWeightMg({
        grossWeightGrams: 4.25,
        stoneWeightGrams: 0,
      });
      expect(result.grossWeightMg).toBe(4250);
      expect(result.stoneWeightMg).toBe(0);
      expect(result.netWeightMg).toBe(4250);
      expect(result.netWeightGrams).toBe(4.25);
    });

    it('rejects stone weight greater than gross weight', () => {
      expect(() =>
        calculateNetWeightMg({ grossWeightGrams: 5.0, stoneWeightGrams: 6.0 })
      ).toThrowError(/Stone weight cannot exceed gross weight/i);
    });

    it('rejects stone weight equal to gross weight (net weight must be > 0)', () => {
      expect(() =>
        calculateNetWeightMg({ grossWeightGrams: 5.0, stoneWeightGrams: 5.0 })
      ).toThrowError(/Stone weight cannot be equal to or greater than gross weight/i);
    });

    it('rejects zero or negative gross weight', () => {
      expect(() =>
        calculateNetWeightMg({ grossWeightGrams: 0, stoneWeightGrams: 0 })
      ).toThrowError(/Gross weight must be greater than zero/i);

      expect(() =>
        calculateNetWeightMg({ grossWeightGrams: -5.0, stoneWeightGrams: 0 })
      ).toThrowError(/Gross weight must be greater than zero/i);
    });

    it('rejects negative stone weight', () => {
      expect(() =>
        calculateNetWeightMg({ grossWeightGrams: 10.0, stoneWeightGrams: -0.5 })
      ).toThrowError(/Stone weight cannot be negative/i);
    });

    it('rejects non-numeric weight inputs', () => {
      expect(() =>
        calculateNetWeightMg({ grossWeightGrams: 'abc', stoneWeightGrams: 0 })
      ).toThrowError(/Invalid numeric weight/i);

      expect(() =>
        calculateNetWeightMg({ grossWeightGrams: 10, stoneWeightGrams: 'none' })
      ).toThrowError(/Invalid numeric weight/i);
    });

    it('rejects weight inputs with more than 3 decimal places', () => {
      expect(() => gramsToMilligrams('12.3456')).toThrowError(
        /Weight precision cannot exceed 3 decimal places/i
      );
    });

    it('rejects raw floating-point drift expression (0.1 + 0.2) exceeding 3 decimal places', () => {
      // In JavaScript, 0.1 + 0.2 equals 0.30000000000000004 (17 decimal places).
      // Per specification Section 2.3, inputs with >3 decimal places must be rejected
      // rather than silently rounded, ensuring callers explicitly manage precision.
      expect(() => gramsToMilligrams(0.1 + 0.2)).toThrowError(
        /Weight precision cannot exceed 3 decimal places/i
      );

      // Callers supplying weights from computed expressions must format to 3 decimal places:
      expect(gramsToMilligrams((0.1 + 0.2).toFixed(3))).toBe(300);
    });
  });

  describe('B. Metal Value Calculations', () => {
    it('calculates metal value in integer paise: 17.650 g @ ₹7,150.00/g', () => {
      // 17650 mg @ 715000 paise/g = (17650 * 715000) / 1000 = 12619750 paise (₹1,26,197.50)
      const metalValue = calculateMetalValuePaise({
        netWeightMg: 17650,
        goldRatePaisePerGram: 715000,
      });
      expect(metalValue).toBe(12619750);
    });

    it('handles fractional paise rounding under half-up rule', () => {
      // Net: 1.235 g (1235 mg), Rate: ₹7,123.45/g (712345 paise/g)
      // Exact product: (1235 * 712345) / 1000 = 879746.075 -> rounds to 879746 paise
      const metalValue = calculateMetalValuePaise({
        netWeightMg: 1235,
        goldRatePaisePerGram: 712345,
      });
      expect(metalValue).toBe(879746);
    });

    it('rejects zero or negative gold rate', () => {
      expect(() =>
        calculateMetalValuePaise({ netWeightMg: 10000, goldRatePaisePerGram: 0 })
      ).toThrowError(/Gold rate must be greater than zero/i);

      expect(() =>
        calculateMetalValuePaise({ netWeightMg: 10000, goldRatePaisePerGram: -500 })
      ).toThrowError(/Gold rate must be greater than zero/i);
    });

    it('validates that gold rate must be a positive safe integer in paise', () => {
      // A valid integer gold rate works
      expect(
        calculateMetalValuePaise({ netWeightMg: 10000, goldRatePaisePerGram: 715000 })
      ).toBe(7150000);

      // A fractional paise gold rate is rejected
      expect(() =>
        calculateMetalValuePaise({ netWeightMg: 10000, goldRatePaisePerGram: 715000.5 })
      ).toThrowError(/Gold rate must be an integer in paise/i);

      // NaN and Infinity are rejected
      expect(() =>
        calculateMetalValuePaise({ netWeightMg: 10000, goldRatePaisePerGram: NaN })
      ).toThrowError(/Gold rate must be a valid finite number/i);

      expect(() =>
        calculateMetalValuePaise({ netWeightMg: 10000, goldRatePaisePerGram: Infinity })
      ).toThrowError(/Gold rate must be a valid finite number/i);

      expect(() =>
        calculateMetalValuePaise({ netWeightMg: 10000, goldRatePaisePerGram: -Infinity })
      ).toThrowError(/Gold rate must be a valid finite number/i);

      // An unsafe integer is rejected
      expect(() =>
        calculateMetalValuePaise({
          netWeightMg: 10000,
          goldRatePaisePerGram: Number.MAX_SAFE_INTEGER + 10,
        })
      ).toThrowError(/Gold rate must be a safe integer/i);
    });

    it('validates that net weight in calculateMetalValuePaise must be a positive safe integer in milligrams', () => {
      // Rejects zero
      expect(() =>
        calculateMetalValuePaise({ netWeightMg: 0, goldRatePaisePerGram: 715000 })
      ).toThrowError(/Net weight must be greater than zero/i);

      // Rejects negative
      expect(() =>
        calculateMetalValuePaise({ netWeightMg: -1000, goldRatePaisePerGram: 715000 })
      ).toThrowError(/Net weight must be greater than zero/i);

      // Rejects fractional milligrams
      expect(() =>
        calculateMetalValuePaise({ netWeightMg: 17650.5, goldRatePaisePerGram: 715000 })
      ).toThrowError(/Net weight must be an integer in milligrams/i);

      // Rejects non-finite values and non-numbers
      expect(() =>
        calculateMetalValuePaise({ netWeightMg: NaN, goldRatePaisePerGram: 715000 })
      ).toThrowError(/Net weight must be a valid finite number/i);

      expect(() =>
        calculateMetalValuePaise({ netWeightMg: Infinity, goldRatePaisePerGram: 715000 })
      ).toThrowError(/Net weight must be a valid finite number/i);

      expect(() =>
        calculateMetalValuePaise({ netWeightMg: '17650', goldRatePaisePerGram: 715000 })
      ).toThrowError(/Net weight must be a valid finite number/i);

      // Rejects unsafe integers
      expect(() =>
        calculateMetalValuePaise({
          netWeightMg: Number.MAX_SAFE_INTEGER + 10,
          goldRatePaisePerGram: 715000,
        })
      ).toThrowError(/Net weight must be a safe integer/i);
    });
  });

  describe('C. Making Charges (3 Modes & Rate Separation)', () => {
    const netWeightMg = 17650; // 17.650 g
    const metalValuePaise = 12619750; // ₹1,26,197.50

    it('calculates Mode A (per_gram): uses making-charge rate, never gold rate', () => {
      // 17.650 g @ ₹550.00/g making rate (55000 paise/g)
      // Note: 55000 is explicitly making rate, NOT the 715000 gold rate
      const charge = calculateMakingChargePaise({
        mode: 'per_gram',
        netWeightMg,
        metalValuePaise,
        makingRate: 55000, // ₹550.00/g in paise
      });
      // (17650 * 55000) / 1000 = 970750 paise (₹9,707.50)
      expect(charge).toBe(970750);
    });

    it('calculates Mode B (percentage): uses basis points of metal value', () => {
      // 14.00% making charge = 1400 basis points on metal value of 7,965,000 paise
      const charge = calculateMakingChargePaise({
        mode: 'percentage',
        netWeightMg: 13500,
        metalValuePaise: 7965000,
        makingRate: 1400, // 14.00%
      });
      // (7965000 * 1400) / 10000 = 1115100 paise (₹11,151.00)
      expect(charge).toBe(1115100);
    });

    it('calculates Mode C (fixed): returns the supplied flat amount in paise', () => {
      const charge = calculateMakingChargePaise({
        mode: 'fixed',
        netWeightMg,
        metalValuePaise,
        makingRate: 250000, // ₹2,500.00 flat
      });
      expect(charge).toBe(250000);
    });

    it('allows zero making charge (promotional sales)', () => {
      expect(
        calculateMakingChargePaise({
          mode: 'per_gram',
          netWeightMg,
          metalValuePaise,
          makingRate: 0,
        })
      ).toBe(0);
    });

    it('rejects negative making charge rates across all modes', () => {
      expect(() =>
        calculateMakingChargePaise({
          mode: 'per_gram',
          netWeightMg,
          metalValuePaise,
          makingRate: -500,
        })
      ).toThrowError(/Making charge rate cannot be negative/i);

      expect(() =>
        calculateMakingChargePaise({
          mode: 'percentage',
          netWeightMg,
          metalValuePaise,
          makingRate: -100,
        })
      ).toThrowError(/Making charge rate cannot be negative/i);

      expect(() =>
        calculateMakingChargePaise({
          mode: 'fixed',
          netWeightMg,
          metalValuePaise,
          makingRate: -1000,
        })
      ).toThrowError(/Making charge rate cannot be negative/i);
    });

    it('rejects fractional making charge rates across all modes', () => {
      // per_gram must be integer paise per gram
      expect(() =>
        calculateMakingChargePaise({
          mode: 'per_gram',
          netWeightMg,
          metalValuePaise,
          makingRate: 55000.5,
        })
      ).toThrowError(/Making charge rate per gram must be an integer in paise/i);

      // percentage must be integer basis points
      expect(() =>
        calculateMakingChargePaise({
          mode: 'percentage',
          netWeightMg,
          metalValuePaise,
          makingRate: 1400.25,
        })
      ).toThrowError(/Making charge percentage rate must be an integer in basis points/i);

      // fixed must be integer paise via validatePaiseAmount
      expect(() =>
        calculateMakingChargePaise({
          mode: 'fixed',
          netWeightMg,
          metalValuePaise,
          makingRate: 250000.75,
        })
      ).toThrowError(/Fixed making charge must be an integer in paise/i);
    });

    it('rejects non-finite making charge rates across all modes', () => {
      const invalidRates = [NaN, Infinity, -Infinity, 'invalid'];

      for (const invalid of invalidRates) {
        expect(() =>
          calculateMakingChargePaise({
            mode: 'per_gram',
            netWeightMg,
            metalValuePaise,
            makingRate: invalid,
          })
        ).toThrowError(/Making charge rate must be a valid finite number/i);

        expect(() =>
          calculateMakingChargePaise({
            mode: 'percentage',
            netWeightMg,
            metalValuePaise,
            makingRate: invalid,
          })
        ).toThrowError(/Making charge rate must be a valid finite number/i);

        expect(() =>
          calculateMakingChargePaise({
            mode: 'fixed',
            netWeightMg,
            metalValuePaise,
            makingRate: invalid,
          })
        ).toThrowError(/must be a valid finite number/i);
      }
    });

    it('rejects unsafe integer making charge rates across all modes', () => {
      const unsafeRate = Number.MAX_SAFE_INTEGER + 10;

      expect(() =>
        calculateMakingChargePaise({
          mode: 'per_gram',
          netWeightMg,
          metalValuePaise,
          makingRate: unsafeRate,
        })
      ).toThrowError(/Making charge rate must be a safe integer/i);

      expect(() =>
        calculateMakingChargePaise({
          mode: 'percentage',
          netWeightMg,
          metalValuePaise,
          makingRate: unsafeRate,
        })
      ).toThrowError(/Making charge rate must be a safe integer/i);

      expect(() =>
        calculateMakingChargePaise({
          mode: 'fixed',
          netWeightMg,
          metalValuePaise,
          makingRate: unsafeRate,
        })
      ).toThrowError(/Fixed making charge must be a safe integer in paise/i);
    });

    it('interprets percentage making charges strictly in basis points without arbitrary caps', () => {
      // 100 bps = 1.00%
      const baseMetal = 10000000; // ₹1,00,000.00 (10,000,000 paise)

      // 1 bps = 0.01%
      expect(
        calculateMakingChargePaise({
          mode: 'percentage',
          netWeightMg,
          metalValuePaise: baseMetal,
          makingRate: 1,
        })
      ).toBe(1000); // 1,000 paise = ₹10.00

      // 250 bps = 2.50%
      expect(
        calculateMakingChargePaise({
          mode: 'percentage',
          netWeightMg,
          metalValuePaise: baseMetal,
          makingRate: 250,
        })
      ).toBe(250000); // 250,000 paise = ₹2,500.00

      // 1400 bps = 14.00%
      expect(
        calculateMakingChargePaise({
          mode: 'percentage',
          netWeightMg,
          metalValuePaise: baseMetal,
          makingRate: 1400,
        })
      ).toBe(1400000); // 1,400,000 paise = ₹14,000.00

      // 10000 bps = 100.00%
      expect(
        calculateMakingChargePaise({
          mode: 'percentage',
          netWeightMg,
          metalValuePaise: baseMetal,
          makingRate: 10000,
        })
      ).toBe(10000000); // ₹1,00,000.00

      // 25000 bps = 250.00% (high value addition antique/temple jewellery, confirming no arbitrary cap)
      expect(
        calculateMakingChargePaise({
          mode: 'percentage',
          netWeightMg,
          metalValuePaise: baseMetal,
          makingRate: 25000,
        })
      ).toBe(25000000); // ₹2,50,000.00
    });

    it('validates net weight in per_gram mode as a positive safe integer in milligrams', () => {
      // Rejects zero
      expect(() =>
        calculateMakingChargePaise({
          mode: 'per_gram',
          netWeightMg: 0,
          metalValuePaise,
          makingRate: 55000,
        })
      ).toThrowError(/Net weight must be greater than zero/i);

      // Rejects negative
      expect(() =>
        calculateMakingChargePaise({
          mode: 'per_gram',
          netWeightMg: -5000,
          metalValuePaise,
          makingRate: 55000,
        })
      ).toThrowError(/Net weight must be greater than zero/i);

      // Rejects fractional milligrams
      expect(() =>
        calculateMakingChargePaise({
          mode: 'per_gram',
          netWeightMg: 5000.5,
          metalValuePaise,
          makingRate: 55000,
        })
      ).toThrowError(/Net weight must be an integer in milligrams/i);

      // Rejects non-finite and non-number
      expect(() =>
        calculateMakingChargePaise({
          mode: 'per_gram',
          netWeightMg: NaN,
          metalValuePaise,
          makingRate: 55000,
        })
      ).toThrowError(/Net weight must be a valid finite number/i);

      expect(() =>
        calculateMakingChargePaise({
          mode: 'per_gram',
          netWeightMg: '1000',
          metalValuePaise,
          makingRate: 55000,
        })
      ).toThrowError(/Net weight must be a valid finite number/i);

      // Rejects unsafe integer
      expect(() =>
        calculateMakingChargePaise({
          mode: 'per_gram',
          netWeightMg: Number.MAX_SAFE_INTEGER + 10,
          metalValuePaise,
          makingRate: 55000,
        })
      ).toThrowError(/Net weight must be a safe integer/i);
    });

    it('validates metalValuePaise in percentage mode as a non-negative safe integer in paise', () => {
      // Rejects negative
      expect(() =>
        calculateMakingChargePaise({
          mode: 'percentage',
          netWeightMg,
          metalValuePaise: -100,
          makingRate: 1400,
        })
      ).toThrowError(/Metal value cannot be negative/i);

      // Rejects fractional paise
      expect(() =>
        calculateMakingChargePaise({
          mode: 'percentage',
          netWeightMg,
          metalValuePaise: 10000.5,
          makingRate: 1400,
        })
      ).toThrowError(/Metal value must be an integer in paise/i);

      // Rejects non-finite and non-number
      expect(() =>
        calculateMakingChargePaise({
          mode: 'percentage',
          netWeightMg,
          metalValuePaise: NaN,
          makingRate: 1400,
        })
      ).toThrowError(/Metal value must be a valid finite number/i);

      expect(() =>
        calculateMakingChargePaise({
          mode: 'percentage',
          netWeightMg,
          metalValuePaise: 'invalid',
          makingRate: 1400,
        })
      ).toThrowError(/Metal value must be a valid finite number/i);

      // Rejects unsafe integer
      expect(() =>
        calculateMakingChargePaise({
          mode: 'percentage',
          netWeightMg,
          metalValuePaise: Number.MAX_SAFE_INTEGER + 10,
          makingRate: 1400,
        })
      ).toThrowError(/Metal value must be a safe integer in paise/i);
    });

    it('rejects unsupported making charge mode', () => {
      expect(() =>
        calculateMakingChargePaise({
          mode: 'unsupported_mode',
          netWeightMg,
          metalValuePaise,
          makingRate: 100,
        })
      ).toThrowError(/Unsupported making charge mode/i);
    });
  });

  describe('D. Line Item Total', () => {
    it('sums metal value, making charge, stone charges, and other charges', () => {
      const lineItem = calculateLineItemTotalPaise({
        netWeightMg: 17650,
        goldRatePaisePerGram: 715000, // ₹7,150/g
        makingChargeMode: 'per_gram',
        makingRate: 55000, // ₹550/g
        stoneChargesPaise: 250000, // ₹2,500
        otherChargesPaise: 0,
      });

      expect(lineItem.metalValuePaise).toBe(12619750);
      expect(lineItem.makingChargePaise).toBe(970750);
      expect(lineItem.stoneChargesPaise).toBe(250000);
      expect(lineItem.otherChargesPaise).toBe(0);
      // 12619750 + 970750 + 250000 = 13840500 paise (₹1,38,405.00)
      expect(lineItem.itemTotalPaise).toBe(13840500);
    });

    it('rejects negative stone or other charges', () => {
      expect(() =>
        calculateLineItemTotalPaise({
          netWeightMg: 10000,
          goldRatePaisePerGram: 700000,
          makingChargeMode: 'fixed',
          makingRate: 0,
          stoneChargesPaise: -100,
        })
      ).toThrowError(/Stone charges cannot be negative/i);

      expect(() =>
        calculateLineItemTotalPaise({
          netWeightMg: 10000,
          goldRatePaisePerGram: 700000,
          makingChargeMode: 'fixed',
          makingRate: 0,
          otherChargesPaise: -50,
        })
      ).toThrowError(/Other charges cannot be negative/i);
    });

    it('rejects non-numeric, non-finite, and non-integer stone or other charges', () => {
      const baseParams = {
        netWeightMg: 10000,
        goldRatePaisePerGram: 700000,
        makingChargeMode: 'fixed',
        makingRate: 0,
      };

      // Non-number stone charges
      expect(() =>
        calculateLineItemTotalPaise({ ...baseParams, stoneChargesPaise: 'invalid' })
      ).toThrowError(/Stone charges must be a valid finite number/i);

      expect(() =>
        calculateLineItemTotalPaise({ ...baseParams, stoneChargesPaise: NaN })
      ).toThrowError(/Stone charges must be a valid finite number/i);

      // Non-integer stone charges
      expect(() =>
        calculateLineItemTotalPaise({ ...baseParams, stoneChargesPaise: 250000.5 })
      ).toThrowError(/Stone charges must be an integer in paise/i);

      // Non-number other charges
      expect(() =>
        calculateLineItemTotalPaise({ ...baseParams, otherChargesPaise: 'invalid' })
      ).toThrowError(/Other charges must be a valid finite number/i);

      expect(() =>
        calculateLineItemTotalPaise({ ...baseParams, otherChargesPaise: NaN })
      ).toThrowError(/Other charges must be a valid finite number/i);

      // Non-integer other charges
      expect(() =>
        calculateLineItemTotalPaise({ ...baseParams, otherChargesPaise: 150.25 })
      ).toThrowError(/Other charges must be an integer in paise/i);

      // Unsafe integer stone and other charges
      expect(() =>
        calculateLineItemTotalPaise({ ...baseParams, stoneChargesPaise: Number.MAX_SAFE_INTEGER + 10 })
      ).toThrowError(/Stone charges must be a safe integer in paise/i);

      expect(() =>
        calculateLineItemTotalPaise({ ...baseParams, otherChargesPaise: Number.MAX_SAFE_INTEGER + 10 })
      ).toThrowError(/Other charges must be a safe integer in paise/i);
    });
  });

  describe('E. Discounts and Taxes', () => {
    const subtotalPaise = 13840500; // ₹1,38,405.00

    it('calculates fixed discount in paise', () => {
      const discount = calculateDiscountPaise({
        subtotalPaise,
        discountType: 'fixed',
        discountValue: 140500, // ₹1,405.00
      });
      expect(discount).toBe(140500);
    });

    it('calculates percentage discount in basis points', () => {
      // 2.00% of 9,745,100 = 194,902 paise
      const discount = calculateDiscountPaise({
        subtotalPaise: 9745100,
        discountType: 'percentage',
        discountValue: 200, // 2.00%
      });
      expect(discount).toBe(194902);
    });

    it('clamps fixed discount so taxable amount never becomes negative', () => {
      const discount = calculateDiscountPaise({
        subtotalPaise: 50000, // ₹500
        discountType: 'fixed',
        discountValue: 100000, // ₹1000 discount
      });
      expect(discount).toBe(50000); // clamped to subtotal
    });

    it('allows exactly 100% percentage discount (10000 basis points)', () => {
      const discount = calculateDiscountPaise({
        subtotalPaise: 1000000, // ₹10,000.00
        discountType: 'percentage',
        discountValue: 10000, // 100.00%
      });
      expect(discount).toBe(1000000);
    });

    it('rejects percentage discount greater than 100% (over 10000 basis points)', () => {
      expect(() =>
        calculateDiscountPaise({
          subtotalPaise: 1000000,
          discountType: 'percentage',
          discountValue: 10001, // 100.01%
        })
      ).toThrowError(/Discount percentage cannot exceed 100%/i);

      expect(() =>
        calculateDiscountPaise({
          subtotalPaise: 1000000,
          discountType: 'percentage',
          discountValue: 15000, // 150.00%
        })
      ).toThrowError(/Discount percentage cannot exceed 100%/i);
    });

    it('rejects negative discount value for fixed and percentage types', () => {
      expect(() =>
        calculateDiscountPaise({
          subtotalPaise: 100000,
          discountType: 'fixed',
          discountValue: -500,
        })
      ).toThrowError(/Discount value cannot be negative/i);

      expect(() =>
        calculateDiscountPaise({
          subtotalPaise: 100000,
          discountType: 'percentage',
          discountValue: -200,
        })
      ).toThrowError(/Discount value cannot be negative/i);
    });

    it('validates subtotalPaise as a non-negative safe integer in paise', () => {
      // Allows zero subtotal
      expect(
        calculateDiscountPaise({
          subtotalPaise: 0,
          discountType: 'fixed',
          discountValue: 0,
        })
      ).toBe(0);

      // Rejects negative subtotal
      expect(() =>
        calculateDiscountPaise({
          subtotalPaise: -500,
          discountType: 'fixed',
          discountValue: 100,
        })
      ).toThrowError(/Subtotal cannot be negative/i);

      // Rejects fractional paise
      expect(() =>
        calculateDiscountPaise({
          subtotalPaise: 1000.5,
          discountType: 'fixed',
          discountValue: 100,
        })
      ).toThrowError(/Subtotal must be an integer in paise/i);

      // Rejects non-finite and non-numbers
      expect(() =>
        calculateDiscountPaise({
          subtotalPaise: NaN,
          discountType: 'fixed',
          discountValue: 100,
        })
      ).toThrowError(/Subtotal must be a valid finite number/i);

      expect(() =>
        calculateDiscountPaise({
          subtotalPaise: 'invalid',
          discountType: 'fixed',
          discountValue: 100,
        })
      ).toThrowError(/Subtotal must be a valid finite number/i);

      // Rejects unsafe integer
      expect(() =>
        calculateDiscountPaise({
          subtotalPaise: Number.MAX_SAFE_INTEGER + 10,
          discountType: 'fixed',
          discountValue: 100,
        })
      ).toThrowError(/Subtotal must be a safe integer in paise/i);

      // Rejects invalid subtotal even when discount is empty, null, undefined, or zero
      expect(() =>
        calculateDiscountPaise({
          subtotalPaise: -500,
          discountType: 'none',
          discountValue: 0,
        })
      ).toThrowError(/Subtotal cannot be negative/i);

      expect(() =>
        calculateDiscountPaise({
          subtotalPaise: -1,
          discountType: null,
          discountValue: null,
        })
      ).toThrowError(/Subtotal cannot be negative/i);

      expect(() =>
        calculateDiscountPaise({
          subtotalPaise: 1000.5,
          discountType: 'none',
          discountValue: '',
        })
      ).toThrowError(/Subtotal must be an integer in paise/i);

      expect(() =>
        calculateDiscountPaise({
          subtotalPaise: NaN,
          discountType: undefined,
          discountValue: undefined,
        })
      ).toThrowError(/Subtotal must be a valid finite number/i);

      expect(() =>
        calculateDiscountPaise({
          subtotalPaise: Number.MAX_SAFE_INTEGER + 10,
          discountType: 'fixed',
          discountValue: 0,
        })
      ).toThrowError(/Subtotal must be a safe integer in paise/i);
    });

    it('calculates Intra-State GST (1.5% CGST + 1.5% SGST = 3.0% total)', () => {
      const taxable = 13700000; // ₹1,37,000.00
      const gst = calculateGstPaise({
        taxableAmountPaise: taxable,
        taxRatePercent: 3.0,
        isInterState: false,
      });

      expect(gst.cgstRate).toBe(1.5);
      expect(gst.sgstRate).toBe(1.5);
      expect(gst.igstRate).toBe(0);
      expect(gst.cgstPaise).toBe(205500); // ₹2,055.00
      expect(gst.sgstPaise).toBe(205500); // ₹2,055.00
      expect(gst.igstPaise).toBe(0);
      expect(gst.totalTaxPaise).toBe(411000); // ₹4,110.00
    });

    it('calculates Inter-State GST (3.0% IGST)', () => {
      const taxable = 13700000; // ₹1,37,000.00
      const gst = calculateGstPaise({
        taxableAmountPaise: taxable,
        taxRatePercent: 3.0,
        isInterState: true,
      });

      expect(gst.cgstPaise).toBe(0);
      expect(gst.sgstPaise).toBe(0);
      expect(gst.igstPaise).toBe(411000); // ₹4,110.00
      expect(gst.totalTaxPaise).toBe(411000);
    });

    it('rounds fractional paise in GST calculation half-up', () => {
      // Taxable: 9550198 paise (₹95,501.98)
      // CGST (1.5%): 9550198 * 1.5 / 100 = 143252.97 -> rounds to 143253 paise
      const gst = calculateGstPaise({
        taxableAmountPaise: 9550198,
        taxRatePercent: 3.0,
        isInterState: false,
      });

      expect(gst.cgstPaise).toBe(143253);
      expect(gst.sgstPaise).toBe(143253);
      expect(gst.totalTaxPaise).toBe(286506);
    });
  });

  describe('F. Cash Rupee Round-Off', () => {
    it('does not round off when enableRoundOff is false', () => {
      const result = calculateRupeeRoundOffPaise({
        exactTotalPaise: 9836704, // ₹98,367.04
        enableRoundOff: false,
      });
      expect(result.roundedTotalPaise).toBe(9836704);
      expect(result.roundOffPaise).toBe(0);
    });

    it('rounds off to nearest rupee when enabled (negative round-off)', () => {
      // ₹98,367.04 rounds down to ₹98,367.00 (-4 paise)
      const result = calculateRupeeRoundOffPaise({
        exactTotalPaise: 9836704,
        enableRoundOff: true,
      });
      expect(result.roundedTotalPaise).toBe(9836700);
      expect(result.roundOffPaise).toBe(-4);
    });

    it('rounds off to nearest rupee when enabled (positive round-off)', () => {
      // ₹34,144.50 rounds up to ₹34,145.00 (+50 paise)
      const result = calculateRupeeRoundOffPaise({
        exactTotalPaise: 3414450,
        enableRoundOff: true,
      });
      expect(result.roundedTotalPaise).toBe(3414500);
      expect(result.roundOffPaise).toBe(50);
    });
  });

  describe('G. Three Fully Worked Examples from Specification', () => {
    it('Example A: Plain Gold Ring (No Stones)', () => {
      const bill = calculateJewelleryBill({
        items: [
          {
            grossWeightGrams: 4.25,
            stoneWeightGrams: 0,
            goldRatePaisePerGram: 720000, // ₹7,200/g
            makingChargeMode: 'per_gram',
            makingRate: 60000, // ₹600/g
            stoneChargesPaise: 0,
            otherChargesPaise: 0,
          },
        ],
        discountType: null,
        discountValue: 0,
        taxRatePercent: 3.0,
        isInterState: false,
        enableRoundOff: false,
      });

      expect(bill.items[0].netWeightMg).toBe(4250);
      expect(bill.items[0].metalValuePaise).toBe(3060000); // ₹30,600.00
      expect(bill.items[0].makingChargePaise).toBe(255000); // ₹2,550.00
      expect(bill.items[0].itemTotalPaise).toBe(3315000); // ₹33,150.00

      expect(bill.subtotalPaise).toBe(3315000);
      expect(bill.discountPaise).toBe(0);
      expect(bill.taxableAmountPaise).toBe(3315000);
      expect(bill.cgstPaise).toBe(49725); // ₹497.25
      expect(bill.sgstPaise).toBe(49725); // ₹497.25
      expect(bill.totalTaxPaise).toBe(99450); // ₹994.50
      expect(bill.finalTotalPaise).toBe(3414450); // ₹34,144.50
    });

    it('Example B: Stone-Studded Floral Bangle', () => {
      const bill = calculateJewelleryBill({
        items: [
          {
            grossWeightGrams: 15.6,
            stoneWeightGrams: 2.1,
            goldRatePaisePerGram: 590000, // ₹5,900/g (18K)
            makingChargeMode: 'percentage',
            makingRate: 1400, // 14.00%
            stoneChargesPaise: 650000, // ₹6,500.00
            otherChargesPaise: 15000, // ₹150.00 hallmarking
          },
        ],
        discountType: 'percentage',
        discountValue: 200, // 2.00%
        taxRatePercent: 3.0,
        isInterState: false,
        enableRoundOff: false,
      });

      expect(bill.items[0].netWeightMg).toBe(13500); // 13.500 g
      expect(bill.items[0].metalValuePaise).toBe(7965000); // ₹79,650.00
      expect(bill.items[0].makingChargePaise).toBe(1115100); // ₹11,151.00
      expect(bill.items[0].itemTotalPaise).toBe(9745100); // ₹97,451.00

      expect(bill.subtotalPaise).toBe(9745100);
      expect(bill.discountPaise).toBe(194902); // ₹1,949.02
      expect(bill.taxableAmountPaise).toBe(9550198); // ₹95,501.98
      expect(bill.cgstPaise).toBe(143253); // ₹1,432.53
      expect(bill.sgstPaise).toBe(143253); // ₹1,432.53
      expect(bill.totalTaxPaise).toBe(286506); // ₹2,865.06
      expect(bill.finalTotalPaise).toBe(9836704); // ₹98,367.04
    });

    it('Example C: Discounted Traditional Necklace (Planning Benchmark)', () => {
      const bill = calculateJewelleryBill({
        items: [
          {
            grossWeightGrams: 18.5,
            stoneWeightGrams: 0.85,
            goldRatePaisePerGram: 715000, // ₹7,150/g
            makingChargeMode: 'per_gram',
            makingRate: 55000, // ₹550/g
            stoneChargesPaise: 250000, // ₹2,500.00
            otherChargesPaise: 0,
          },
        ],
        discountType: 'fixed',
        discountValue: 140500, // ₹1,405.00
        taxRatePercent: 3.0,
        isInterState: false,
        enableRoundOff: false,
      });

      expect(bill.items[0].netWeightMg).toBe(17650); // 17.650 g
      expect(bill.items[0].metalValuePaise).toBe(12619750); // ₹1,26,197.50
      expect(bill.items[0].makingChargePaise).toBe(970750); // ₹9,707.50
      expect(bill.items[0].itemTotalPaise).toBe(13840500); // ₹1,38,405.00

      expect(bill.subtotalPaise).toBe(13840500);
      expect(bill.discountPaise).toBe(140500); // ₹1,405.00
      expect(bill.taxableAmountPaise).toBe(13700000); // ₹1,37,000.00
      expect(bill.cgstPaise).toBe(205500); // ₹2,055.00
      expect(bill.sgstPaise).toBe(205500); // ₹2,055.00
      expect(bill.totalTaxPaise).toBe(411000); // ₹4,110.00
      expect(bill.finalTotalPaise).toBe(14111000); // ₹1,41,110.00
      expect(formatPaiseToRupees(bill.finalTotalPaise)).toContain('1,41,110.00');
    });
  });

  describe('I. End-to-End Multi-Item & Inter-State Bill Scenarios', () => {
    it('calculates a multi-item bill with combined subtotal, discount, tax, and final total', () => {
      const bill = calculateJewelleryBill({
        items: [
          // Item 1: Plain Gold Ring (4.250 g net @ ₹7,200/g = ₹30,600 metal, per_gram making ₹600/g = ₹2,550) -> ₹33,150.00
          {
            grossWeightGrams: 4.25,
            stoneWeightGrams: 0,
            goldRatePaisePerGram: 720000,
            makingChargeMode: 'per_gram',
            makingRate: 60000,
            stoneChargesPaise: 0,
            otherChargesPaise: 0,
          },
          // Item 2: Gold Pendant (5.500 g gross, 0.500 g stone -> 5.000 g net @ ₹7,200/g = ₹36,000 metal, ₹1,500 fixed making, ₹800 stone, ₹45 hallmark) -> ₹38,345.00
          {
            grossWeightGrams: 5.5,
            stoneWeightGrams: 0.5,
            goldRatePaisePerGram: 720000,
            makingChargeMode: 'fixed',
            makingRate: 150000,
            stoneChargesPaise: 80000,
            otherChargesPaise: 4500,
          },
        ],
        discountType: 'fixed',
        discountValue: 149500, // ₹1,495.00 discount
        taxRatePercent: 3.0,
        isInterState: false,
        enableRoundOff: false,
      });

      expect(bill.items).toHaveLength(2);
      expect(bill.items[0].itemTotalPaise).toBe(3315000); // ₹33,150.00
      expect(bill.items[1].itemTotalPaise).toBe(3834500); // ₹38,345.00

      // Subtotal: 3315000 + 3834500 = 7149500 (₹71,495.00)
      expect(bill.subtotalPaise).toBe(7149500);
      // Discount: 149500 (₹1,495.00)
      expect(bill.discountPaise).toBe(149500);
      // Taxable: 7149500 - 149500 = 7000000 (₹70,000.00)
      expect(bill.taxableAmountPaise).toBe(7000000);

      // Intra-State Tax (1.5% CGST + 1.5% SGST):
      // CGST = 7000000 * 1.5 / 100 = 105000 (₹1,050.00)
      // SGST = 7000000 * 1.5 / 100 = 105000 (₹1,050.00)
      expect(bill.cgstPaise).toBe(105000);
      expect(bill.sgstPaise).toBe(105000);
      expect(bill.igstPaise).toBe(0);
      expect(bill.totalTaxPaise).toBe(210000); // ₹2,100.00

      // Final Total: 7000000 + 210000 = 7210000 (₹72,100.00)
      expect(bill.finalTotalPaise).toBe(7210000);
    });

    it('calculates two-item jewellery bill example (Ring ₹33,150 + Pendant ₹15,700, ₹850 disc -> ₹49,440 final total)', () => {
      const bill = calculateJewelleryBill({
        items: [
          // Item 1 — Gold Ring: 4.250 g net @ ₹7,200/g = ₹30,600, making ₹600/g = ₹2,550 -> ₹33,150
          {
            grossWeightGrams: 4.25,
            stoneWeightGrams: 0,
            goldRatePaisePerGram: 720000,
            makingChargeMode: 'per_gram',
            makingRate: 60000,
            stoneChargesPaise: 0,
            otherChargesPaise: 0,
          },
          // Item 2 — Gold Pendant: 2.000 g net @ ₹7,200/g = ₹14,400, making ₹500/g = ₹1,000, stones ₹300 -> ₹15,700
          {
            grossWeightGrams: 2.0,
            stoneWeightGrams: 0,
            goldRatePaisePerGram: 720000,
            makingChargeMode: 'per_gram',
            makingRate: 50000,
            stoneChargesPaise: 30000,
            otherChargesPaise: 0,
          },
        ],
        discountType: 'fixed',
        discountValue: 85000, // ₹850.00
        taxRatePercent: 3.0,
        isInterState: false,
        enableRoundOff: false,
      });

      expect(bill.items).toHaveLength(2);
      expect(bill.items[0].itemTotalPaise).toBe(3315000); // ₹33,150
      expect(bill.items[1].itemTotalPaise).toBe(1570000); // ₹15,700
      expect(bill.subtotalPaise).toBe(4885000); // ₹48,850
      expect(bill.discountPaise).toBe(85000); // ₹850
      expect(bill.taxableAmountPaise).toBe(4800000); // ₹48,000
      expect(bill.cgstPaise).toBe(72000); // ₹720
      expect(bill.sgstPaise).toBe(72000); // ₹720
      expect(bill.totalTaxPaise).toBe(144000); // ₹1,440
      expect(bill.finalTotalPaise).toBe(4944000); // ₹49,440
    });

    it('calculates an end-to-end inter-state bill (3.0% IGST, CGST and SGST zero)', () => {
      const bill = calculateJewelleryBill({
        items: [
          {
            grossWeightGrams: 10.0,
            stoneWeightGrams: 1.0,
            goldRatePaisePerGram: 600000, // ₹6,000/g -> 9.000 g net = ₹54,000.00 metal
            makingChargeMode: 'per_gram',
            makingRate: 50000, // ₹500/g = ₹4,500.00 making
            stoneChargesPaise: 100000, // ₹1,000.00 stones
            otherChargesPaise: 0,
          },
        ],
        discountType: null,
        discountValue: 0,
        taxRatePercent: 3.0,
        isInterState: true,
        enableRoundOff: false,
      });

      expect(bill.items[0].itemTotalPaise).toBe(5950000); // ₹59,500.00
      expect(bill.subtotalPaise).toBe(5950000);
      expect(bill.discountPaise).toBe(0);
      expect(bill.taxableAmountPaise).toBe(5950000);

      // Inter-State GST (3.0% IGST, 0% CGST/SGST):
      expect(bill.cgstRate).toBe(0);
      expect(bill.sgstRate).toBe(0);
      expect(bill.igstRate).toBe(3.0);
      expect(bill.cgstPaise).toBe(0);
      expect(bill.sgstPaise).toBe(0);
      // IGST = roundHalfUp(5950000 * 3.0 / 100) = 178500 (₹1,785.00)
      expect(bill.igstPaise).toBe(178500);
      expect(bill.totalTaxPaise).toBe(178500);

      // Final Total: 5950000 + 178500 = 6128500 (₹61,285.00)
      expect(bill.finalTotalPaise).toBe(6128500);
    });
  });

  describe('H. Formatting & Helpers', () => {
    it('converts rupees to paise accurately', () => {
      expect(rupeesToPaise(1405)).toBe(140500);
      expect(rupeesToPaise('1405.50')).toBe(140550);
      expect(rupeesToPaise(0)).toBe(0);
    });

    it('formats paise to Indian currency string', () => {
      const formatted = formatPaiseToRupees(14111000);
      expect(formatted).toContain('1,41,110.00');
      expect(formatted).toContain('₹');
    });
  });

  describe('J. Protection of Calculated Money and Accumulated Totals', () => {
    it('rejects intermediate metal value calculation if product exceeds safe integer range', () => {
      // Net weight 10,000 mg (10 g) * MAX_SAFE_INTEGER exceeds MAX_SAFE_INTEGER
      expect(() =>
        calculateMetalValuePaise({
          netWeightMg: 10000,
          goldRatePaisePerGram: Number.MAX_SAFE_INTEGER,
        })
      ).toThrowError(/Metal value calculation exceeds safe integer limit/i);
    });

    it('rejects intermediate making charge calculation if product exceeds safe integer range', () => {
      // Mode per_gram
      expect(() =>
        calculateMakingChargePaise({
          mode: 'per_gram',
          netWeightMg: 10000,
          metalValuePaise: 1000000,
          makingRate: Number.MAX_SAFE_INTEGER,
        })
      ).toThrowError(/Making charge calculation exceeds safe integer limit/i);

      // Mode percentage
      expect(() =>
        calculateMakingChargePaise({
          mode: 'percentage',
          netWeightMg: 10000,
          metalValuePaise: 10000000,
          makingRate: Number.MAX_SAFE_INTEGER,
        })
      ).toThrowError(/Making charge calculation exceeds safe integer limit/i);
    });

    it('rejects line item total if combined charges exceed safe integer range', () => {
      expect(() =>
        calculateLineItemTotalPaise({
          netWeightMg: 1000,
          goldRatePaisePerGram: 1000,
          makingChargeMode: 'fixed',
          makingRate: 0,
          stoneChargesPaise: Number.MAX_SAFE_INTEGER - 10,
          otherChargesPaise: 50,
        })
      ).toThrowError(/Item total exceeds safe integer limit/i);
    });

    it('rejects bill calculation if accumulated subtotal exceeds safe integer range', () => {
      const largePaise = Math.floor(Number.MAX_SAFE_INTEGER / 2) + 100;
      expect(() =>
        calculateJewelleryBill({
          items: [
            {
              grossWeightGrams: 1,
              stoneWeightGrams: 0,
              goldRatePaisePerGram: 100,
              makingChargeMode: 'fixed',
              makingRate: 0,
              stoneChargesPaise: largePaise,
              otherChargesPaise: 0,
            },
            {
              grossWeightGrams: 1,
              stoneWeightGrams: 0,
              goldRatePaisePerGram: 100,
              makingChargeMode: 'fixed',
              makingRate: 0,
              stoneChargesPaise: largePaise,
              otherChargesPaise: 0,
            },
          ],
        })
      ).toThrowError(/Subtotal exceeds safe integer limit/i);
    });
  });
});
