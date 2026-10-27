/**
 * Timezone-Safe Date Utilities
 *
 * Avoids the classic JS bug where `new Date("YYYY-MM-DD")` parses as UTC midnight,
 * shifting back one day in Western timezones (e.g. UTC-5).
 */

/**
 * Returns today's date formatted strictly as 'YYYY-MM-DD' in the user's local timezone.
 * @returns {string} e.g. "2026-10-27"
 */
export function getLocalTodayString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Validates whether a string matches ISO YYYY-MM-DD format.
 * @param {string} str
 * @returns {boolean}
 */
export function isValidIsoDate(str) {
  if (typeof str !== 'string') return false;
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const date = new Date(y, m - 1, d);
  return (
    date.getFullYear() === y &&
    date.getMonth() === m - 1 &&
    date.getDate() === d
  );
}

/**
 * Safely formats a 'YYYY-MM-DD' date string for display (e.g. 'Oct 27, 2026')
 * without parsing as UTC midnight.
 * @param {string} dateStr - 'YYYY-MM-DD'
 * @returns {string}
 */
export function formatDateDisplay(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;

  const [year, month, day] = parts.map(Number);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return dateStr;

  // Construct local date directly with year, monthIndex, day
  const localDate = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(localDate);
}

/**
 * Checks whether an invoice is overdue based on local date comparison.
 * Overdue rule: status === 'sent' AND due_date < local_today.
 * @param {{status: string, due_date: string}} invoice
 * @param {string} [todayString=getLocalTodayString()]
 * @returns {boolean}
 */
export function isInvoiceOverdue(invoice, todayString = getLocalTodayString()) {
  if (!invoice || invoice.status !== 'sent' || !invoice.due_date) {
    return false;
  }
  // Pure string comparison (ISO YYYY-MM-DD is lexicographically sortable)
  return invoice.due_date < todayString;
}

