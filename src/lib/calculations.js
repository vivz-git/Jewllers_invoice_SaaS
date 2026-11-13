/**
 * InvoiceDesk Core Calculations & Monetary Engine
 *
 * All monetary amounts are stored as integer minor units (e.g. cents).
 * Standard commercial half-up rounding is applied at each step to match PostgreSQL ROUND().
 */

/**
 * Standard commercial round-half-up (rounds half away from zero).
 * Matches PostgreSQL's numeric ROUND(val, 0) behavior.
 * @param {number} val
 * @returns {number} Integer rounded half-up
 */
export function roundHalfUp(val) {
  if (val >= 0) {
    return Math.floor(val + 0.5);
  }
  return Math.ceil(val - 0.5);
}

/**
 * Currency minor unit decimal places (ISO 4217 standard).
 * Default is 2 for most world currencies (USD, EUR, GBP, INR, etc.).
 */
export const CURRENCY_DECIMALS = {
  USD: 2,
  EUR: 2,
  GBP: 2,
  INR: 2,
  CAD: 2,
  AUD: 2,
  JPY: 0,
  KRW: 0,
  VND: 0,
  BHD: 3,
  KWD: 3,
  OMR: 3,
};

/**
 * Gets the number of decimal places for a given currency code.
 * @param {string} currencyCode - ISO 4217 currency code
 * @returns {number}
 */
export function getCurrencyDecimals(currencyCode = 'INR') {
  const code = (currencyCode || 'INR').toUpperCase();
  return CURRENCY_DECIMALS[code] ?? 2;
}

/**
 * Converts a major unit decimal number (e.g. 10.50) to minor units (e.g. 1050).
 * @param {number|string} amount
 * @param {string} currencyCode
 * @returns {number}
 */
export function toMinorUnits(amount, currencyCode = 'INR') {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (isNaN(num) || num === null || num === undefined) return 0;
  const decimals = getCurrencyDecimals(currencyCode);
  const factor = Math.pow(10, decimals);
  return roundHalfUp(num * factor);
}

/**
 * Converts minor units (e.g. 1050) to major units (e.g. 10.50).
 * @param {number} minorUnits
 * @param {string} currencyCode
 * @returns {number}
 */
export function toMajorUnits(minorUnits, currencyCode = 'INR') {
  if (!minorUnits) return 0;
  const decimals = getCurrencyDecimals(currencyCode);
  const factor = Math.pow(10, decimals);
  return minorUnits / factor;
}

/**
 * Formats minor units for display using Intl.NumberFormat.
 * @param {number} minorUnits
 * @param {string} currencyCode
 * @returns {string}
 */
export function formatCurrency(minorUnits, currencyCode = 'INR') {
  const code = (currencyCode || 'INR').toUpperCase();
  const major = toMajorUnits(minorUnits, code);
  const decimals = getCurrencyDecimals(code);
  const locale = code === 'INR' ? 'en-IN' : 'en-US';

  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(major);
  } catch {
    // Fallback if currency code is not recognized by browser
    return `${code} ${major.toFixed(decimals)}`;
  }
}

/**
 * Calculates a single line item total in minor units.
 * @param {number|string} quantity - Line item quantity (e.g. 2 or 1.5)
 * @param {number} unitPriceInMinorUnits - Unit price in minor units (e.g. 5000 = $50.00)
 * @returns {number} Line total in integer minor units
 */
export function calculateLineTotal(quantity, unitPriceInMinorUnits) {
  const qty = typeof quantity === 'string' ? parseFloat(quantity) : quantity;
  const price = typeof unitPriceInMinorUnits === 'string' ? parseInt(unitPriceInMinorUnits, 10) : unitPriceInMinorUnits;

  if (isNaN(qty) || qty <= 0 || isNaN(price) || price < 0) {
    return 0;
  }
  return roundHalfUp(qty * price);
}

/**
 * Calculates complete authoritative or live preview invoice totals.
 *
 * @param {Object} params
 * @param {Array<{quantity: number|string, unit_price: number}>} params.lineItems
 * @param {'percentage'|'fixed'|null} [params.discountType=null]
 * @param {number} [params.discountValue=0] - Basis points if percentage (1000 = 10%), or minor units if fixed
 * @param {number} [params.taxRate=0] - Percentage (e.g. 18 for 18%)
 * @returns {{
 *   subtotal: number,
 *   discountAmount: number,
 *   taxableAmount: number,
 *   taxAmount: number,
 *   total: number,
 *   lineTotals: number[]
 * }}
 */
export function calculateInvoiceTotals({
  lineItems = [],
  discountType = null,
  discountValue = 0,
  taxRate = 0,
}) {
  const lineTotals = lineItems.map((item) =>
    calculateLineTotal(item.quantity, item.unit_price)
  );

  const subtotal = lineTotals.reduce((sum, itemTotal) => sum + itemTotal, 0);

  let discountAmount = 0;
  const parsedDiscountVal = typeof discountValue === 'string' ? parseInt(discountValue, 10) : (discountValue || 0);

  if (discountType === 'percentage' && parsedDiscountVal > 0) {
    // discountValue is basis points: 1000 = 10.00%
    discountAmount = roundHalfUp((subtotal * parsedDiscountVal) / 10000);
  } else if (discountType === 'fixed' && parsedDiscountVal > 0) {
    discountAmount = Math.min(parsedDiscountVal, subtotal);
  }

  const taxableAmount = Math.max(0, subtotal - discountAmount);

  const parsedTaxRate = typeof taxRate === 'string' ? parseFloat(taxRate) : (taxRate || 0);
  const taxAmount = parsedTaxRate > 0 ? roundHalfUp((taxableAmount * parsedTaxRate) / 100) : 0;

  const total = taxableAmount + taxAmount;

  return {
    subtotal,
    discountAmount,
    taxableAmount,
    taxAmount,
    total,
    lineTotals,
  };
}

