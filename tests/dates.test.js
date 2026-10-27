import { describe, it, expect } from 'vitest';
import {
  getLocalTodayString,
  isValidIsoDate,
  formatDateDisplay,
  isInvoiceOverdue,
} from '../src/lib/dates.js';

describe('Timezone-Safe Date Utilities', () => {
  it('returns valid ISO date string for today', () => {
    const today = getLocalTodayString();
    expect(isValidIsoDate(today)).toBe(true);
  });

  it('validates ISO date format correctly', () => {
    expect(isValidIsoDate('2026-10-27')).toBe(true);
    expect(isValidIsoDate('2026-02-28')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false); // 2026 is not leap year
    expect(isValidIsoDate('invalid')).toBe(false);
    expect(isValidIsoDate('10/27/2026')).toBe(false);
  });

  it('formats dates for display without timezone shifting', () => {
    const formatted = formatDateDisplay('2026-10-27');
    expect(formatted).toBe('Oct 27, 2026');
  });

  describe('isInvoiceOverdue (T5.1 and T5.2)', () => {
    const today = '2026-10-27';

    it('marks sent invoice with past due date as overdue (T5.2)', () => {
      const invoice = { status: 'sent', due_date: '2026-10-26' };
      expect(isInvoiceOverdue(invoice, today)).toBe(true);
    });

    it('does NOT mark sent invoice with today due date as overdue (T5.1)', () => {
      const invoice = { status: 'sent', due_date: '2026-10-27' };
      expect(isInvoiceOverdue(invoice, today)).toBe(false);
    });

    it('does NOT mark sent invoice with future due date as overdue', () => {
      const invoice = { status: 'sent', due_date: '2026-10-28' };
      expect(isInvoiceOverdue(invoice, today)).toBe(false);
    });

    it('does NOT mark draft invoice as overdue even if past due date', () => {
      const invoice = { status: 'draft', due_date: '2026-10-20' };
      expect(isInvoiceOverdue(invoice, today)).toBe(false);
    });

    it('does NOT mark paid invoice as overdue even if past due date', () => {
      const invoice = { status: 'paid', due_date: '2026-10-20' };
      expect(isInvoiceOverdue(invoice, today)).toBe(false);
    });
  });
});

