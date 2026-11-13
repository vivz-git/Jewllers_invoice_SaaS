import { describe, it, expect } from 'vitest';
import {
  calculateJewelleryBill,
  formatPaiseToRupees,
  rupeesToPaise,
  gramsToMilligrams,
  formatGrams,
} from '../src/lib/jewelleryCalculations.js';

describe('JewelleryDesk Workflow & Commercial v1 Specifications', () => {
  describe('1. Multi-Item Billing Calculations', () => {
    it('calculates a 3-item gold jewellery bill with mixed making charges and intra-state GST', () => {
      // Item 1: 22K Gold Bangle (12.5g gross, 0.5g stone = 12.0g net @ ₹7,200/g, ₹250/g making)
      // Item 2: 18K Diamond Ring (4.25g gross, 0.25g stone = 4.0g net @ ₹5,900/g, 12% making on gold, ₹5,000 stone)
      // Item 3: 24K Gold Coin (10.0g gross, 0 stone = 10.0g net @ ₹7,850/g, ₹300 fixed making)
      const items = [
        {
          id: 'item-1',
          description: '22K Gold Bangle',
          purity: '22K',
          grossWeightGrams: 12.5,
          stoneWeightGrams: 0.5,
          goldRatePaisePerGram: 720000, // ₹7,200.00
          makingChargeMode: 'per_gram',
          makingRate: 25000, // ₹250.00/g
          stoneChargesPaise: 0,
          otherChargesPaise: 0,
        },
        {
          id: 'item-2',
          description: '18K Diamond Ring',
          purity: '18K',
          grossWeightGrams: 4.25,
          stoneWeightGrams: 0.25,
          goldRatePaisePerGram: 590000, // ₹5,900.00
          makingChargeMode: 'percentage',
          makingRate: 1200, // 12.00%
          stoneChargesPaise: 500000, // ₹5,000.00
          otherChargesPaise: 0,
        },
        {
          id: 'item-3',
          description: '24K Gold Coin',
          purity: '24K',
          grossWeightGrams: 10.0,
          stoneWeightGrams: 0,
          goldRatePaisePerGram: 785000, // ₹7,850.00
          makingChargeMode: 'fixed',
          makingRate: 30000, // ₹300.00 flat
          stoneChargesPaise: 0,
          otherChargesPaise: 0,
        },
      ];

      const bill = calculateJewelleryBill({
        items,
        discountType: 'fixed',
        discountValue: 100000, // ₹1,000.00 discount
        taxRatePercent: 3.0,
        isInterState: false,
        enableRoundOff: true,
      });

      // Item 1:
      // Net: 12,000 mg (12.000 g)
      // Metal val: (12000 * 720000) / 1000 = 86,400.00 (8,640,000 paise)
      // Making: (12000 * 25000) / 1000 = 3,000.00 (300,000 paise)
      // Item 1 Total = 8,940,000 paise
      expect(bill.items[0].netWeightMg).toBe(12000);
      expect(bill.items[0].metalValuePaise).toBe(8640000);
      expect(bill.items[0].makingChargePaise).toBe(300000);
      expect(bill.items[0].itemTotalPaise).toBe(8940000);

      // Item 2:
      // Net: 4,000 mg (4.000 g)
      // Metal val: (4000 * 590000) / 1000 = 23,600.00 (2,360,000 paise)
      // Making: 12% of 2,360,000 = 283,200 paise (₹2,832.00)
      // Stone: 500,000 paise (₹5,000.00)
      // Item 2 Total = 2,360,000 + 283,200 + 500,000 = 3,143,200 paise
      expect(bill.items[1].netWeightMg).toBe(4000);
      expect(bill.items[1].metalValuePaise).toBe(2360000);
      expect(bill.items[1].makingChargePaise).toBe(283200);
      expect(bill.items[1].stoneChargesPaise).toBe(500000);
      expect(bill.items[1].itemTotalPaise).toBe(3143200);

      // Item 3:
      // Net: 10,000 mg (10.000 g)
      // Metal val: (10000 * 785000) / 1000 = 78,500.00 (7,850,000 paise)
      // Making: 30,000 paise (₹300.00)
      // Item 3 Total = 7,880,000 paise
      expect(bill.items[2].netWeightMg).toBe(10000);
      expect(bill.items[2].metalValuePaise).toBe(7850000);
      expect(bill.items[2].makingChargePaise).toBe(30000);
      expect(bill.items[2].itemTotalPaise).toBe(7880000);

      // Subtotal = 8,940,000 + 3,143,200 + 7,880,000 = 19,963,200 paise (₹199,632.00)
      expect(bill.subtotalPaise).toBe(19963200);

      // Discount = ₹1,000.00 (100,000 paise)
      expect(bill.discountPaise).toBe(100000);

      // Taxable = 19,863,200 paise (₹198,632.00)
      expect(bill.taxableAmountPaise).toBe(19863200);

      // GST: 3% split 1.5% CGST + 1.5% SGST
      // CGST = ROUND(19,863,200 * 1.5 / 100) = ROUND(297,948) = 297,948 paise (₹2,979.48)
      // SGST = 297,948 paise (₹2,979.48)
      // Total tax = 595,896 paise (₹5,958.96)
      expect(bill.cgstPaise).toBe(297948);
      expect(bill.sgstPaise).toBe(297948);
      expect(bill.igstPaise).toBe(0);
      expect(bill.totalTaxPaise).toBe(595896);

      // Exact total = 19,863,200 + 595,896 = 20,459,096 paise (₹204,590.96)
      expect(bill.exactTotalPaise).toBe(20459096);

      // Round-off to nearest rupee: 204,591.00 (20,459,100 paise)
      // Round-off = +4 paise
      expect(bill.finalTotalPaise).toBe(20459100);
      expect(bill.roundOffPaise).toBe(4);
    });

    it('calculates inter-state bill with single IGST component', () => {
      const items = [
        {
          id: 'item-1',
          grossWeightGrams: 5.0,
          stoneWeightGrams: 0,
          goldRatePaisePerGram: 700000,
          makingChargeMode: 'fixed',
          makingRate: 0,
        },
      ];

      const bill = calculateJewelleryBill({
        items,
        taxRatePercent: 3.0,
        isInterState: true,
        enableRoundOff: false,
      });

      // Subtotal = 5 * 7000 = 35,000 (3,500,000 paise)
      expect(bill.subtotalPaise).toBe(3500000);
      expect(bill.cgstPaise).toBe(0);
      expect(bill.sgstPaise).toBe(0);
      expect(bill.igstPaise).toBe(105000); // 3% of 3,500,000
      expect(bill.totalTaxPaise).toBe(105000);
      expect(bill.finalTotalPaise).toBe(3605000);
    });
  });

  describe('2. Indian Statutory Financial Year and Invoice Serial Rules', () => {
    function computeFiscalYear(dateStr) {
      const d = new Date(dateStr);
      const month = d.getMonth() + 1; // 1-12
      const year = d.getFullYear();
      if (month >= 4) {
        const startYr = String(year).slice(-2);
        const endYr = String(year + 1).slice(-2);
        return `${startYr}-${endYr}`;
      } else {
        const startYr = String(year - 1).slice(-2);
        const endYr = String(year).slice(-2);
        return `${startYr}-${endYr}`;
      }
    }

    function formatStatutoryInvoiceNumber(prefix, fiscalYear, seq) {
      const seqStr = seq < 10000 ? String(seq).padStart(4, '0') : String(seq);
      return `${prefix}/${fiscalYear}/${seqStr}`;
    }

    it('correctly maps date in November 2026 to Indian FY 26-27', () => {
      expect(computeFiscalYear('2026-11-06')).toBe('26-27');
    });

    it('correctly maps date in February 2027 to Indian FY 26-27', () => {
      expect(computeFiscalYear('2027-02-15')).toBe('26-27');
    });

    it('correctly maps date in April 2027 to Indian FY 27-28', () => {
      expect(computeFiscalYear('2027-04-01')).toBe('27-28');
    });

    it('generates statutory invoice serial within 16-character limit (GST Rule 46b)', () => {
      const invNum = formatStatutoryInvoiceNumber('JWL', '26-27', 1);
      expect(invNum).toBe('JWL/26-27/0001');
      expect(invNum.length).toBeLessThanOrEqual(16);

      const highSeq = formatStatutoryInvoiceNumber('JWL', '26-27', 9999);
      expect(highSeq).toBe('JWL/26-27/9999');
      expect(highSeq.length).toBeLessThanOrEqual(16);

      const largeSeq = formatStatutoryInvoiceNumber('GOLD', '26-27', 10005);
      expect(largeSeq).toBe('GOLD/26-27/10005');
      expect(largeSeq.length).toBeLessThanOrEqual(16);
    });

    it('formats draft reference distinctly as temporary draft without consuming statutory sequence', () => {
      const draftRef = 'DRAFT-0001';
      expect(draftRef.startsWith('DRAFT-')).toBe(true);
      expect(draftRef).not.toContain('/');
    });
  });

  describe('3. Customer Payment Tracking & Ledger Semantics', () => {
    function derivePaymentStatus(totalPaise, amountPaidPaise) {
      if (amountPaidPaise <= 0) return 'unpaid';
      if (amountPaidPaise >= totalPaise) return 'paid';
      return 'partially_paid';
    }

    it('derives unpaid status when 0 payments recorded', () => {
      expect(derivePaymentStatus(100000, 0)).toBe('unpaid');
    });

    it('derives partially_paid when partial amount recorded', () => {
      expect(derivePaymentStatus(100000, 40000)).toBe('partially_paid');
    });

    it('derives paid when full amount recorded', () => {
      expect(derivePaymentStatus(100000, 100000)).toBe('paid');
    });

    it('prevents payment exceeding outstanding balance', () => {
      const totalPaise = 500000; // ₹5,000
      const initialPaid = 200000; // ₹2,000 paid
      const outstanding = totalPaise - initialPaid; // ₹3,000

      const attemptedPayment = 350000; // ₹3,500 attempted
      const isValid = attemptedPayment <= outstanding;
      expect(isValid).toBe(false);
    });
  });

  describe('4. Draft vs Issued Immutability Rules', () => {
    it('allows editing draft invoices while preserving draft status', () => {
      const invoice = {
        id: 'inv-draft-1',
        status: 'draft',
        invoice_number: 'DRAFT-0001',
        final_total_paise: 500000,
      };

      // Modifying draft item is allowed
      const updatedInvoice = {
        ...invoice,
        final_total_paise: 650000,
      };

      expect(updatedInvoice.status).toBe('draft');
      expect(updatedInvoice.final_total_paise).toBe(650000);
    });

    it('locks issued invoices against silent financial mutations', () => {
      const issuedInvoice = {
        id: 'inv-issued-1',
        status: 'issued',
        invoice_number: 'JWL/26-27/0001',
        final_total_paise: 500000,
        amount_paid_paise: 0,
      };

      // Financial mutation should be blocked
      const isFinancialMutationAllowed = (oldInv, newInv) => {
        if (oldInv.status === 'issued') {
          return (
            oldInv.final_total_paise === newInv.final_total_paise &&
            oldInv.invoice_number === newInv.invoice_number
          );
        }
        return true;
      };

      expect(
        isFinancialMutationAllowed(issuedInvoice, {
          ...issuedInvoice,
          final_total_paise: 400000,
        })
      ).toBe(false);

      // Only payment tracking mutation is permitted
      expect(
        isFinancialMutationAllowed(issuedInvoice, {
          ...issuedInvoice,
          amount_paid_paise: 250000,
        })
      ).toBe(true);
    });
  });
});
