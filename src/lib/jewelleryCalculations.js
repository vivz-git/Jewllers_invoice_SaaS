/**
 * JewelleryDesk Core Calculation Engine
 *
 * Implements authoritative mathematical and monetary rules for gold jewellery billing in India.
 * Defined in docs/jewellery-calculation-spec.md.
 *
 * Design Principles:
 * - Weight Precision: Internally managed as integer milligrams (1 g = 1,000 mg).
 *   Prevents IEEE-754 decimal floating-point inaccuracy. Enforces max 3 decimal places.
 * - Monetary Precision: Stored as integer paise (₹1.00 = 100 paise).
 * - Rate Separation: Gold rate (paise/gram) is strictly separated from Making Charge rate.
 * - Rounding: Standard commercial half-up rounding (away from zero for ties), matching PostgreSQL ROUND().
 * - Tax Order: Subtotal -> Discount -> Taxable Amount -> GST (CGST/SGST/IGST) -> Final Total.
 */

/**
 * Standard commercial round-half-up (away from zero).
 * Matches PostgreSQL's numeric ROUND(val, 0) behavior.
 *
 * @param {number} val
 * @returns {number}
 */
export function roundHalfUp(val) {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw new Error('Input must be a finite number');
  }
  if (val === 0) return 0;
  if (val > 0) {
    return Math.floor(val + 0.5);
  }
  return Math.ceil(val - 0.5);
}

/**
 * Validates and converts decimal grams to integer milligrams.
 * Maximum precision allowed is 3 decimal places (1 mg = 0.001 g).
 *
 * @param {number|string} grams - Weight in grams (e.g. 18.5, "18.500")
 * @returns {number} Weight in integer milligrams (e.g. 18500)
 */
export function gramsToMilligrams(grams) {
  if (grams === null || grams === undefined || grams === '') {
    throw new Error('Invalid numeric weight');
  }

  const str = String(grams).trim();

  // Validate format: optional sign, digits, optional decimal point and digits
  if (!/^-?\d+(\.\d+)?$/.test(str)) {
    throw new Error('Invalid numeric weight');
  }

  const parts = str.split('.');
  if (parts[1] && parts[1].length > 3) {
    throw new Error('Weight precision cannot exceed 3 decimal places');
  }

  const num = Number(str);
  if (!Number.isFinite(num)) {
    throw new Error('Invalid numeric weight');
  }

  return roundHalfUp(num * 1000);
}

/**
 * Converts integer milligrams back to decimal grams.
 *
 * @param {number} mg
 * @returns {number}
 */
export function milligramsToGrams(mg) {
  return mg / 1000;
}

/**
 * Formats integer milligrams as a standard 3-decimal gram string.
 *
 * @param {number} mg
 * @returns {string} e.g. "17.650"
 */
export function formatGrams(mg) {
  return (mg / 1000).toFixed(3);
}

/**
 * Calculates net metal weight from gross and stone weights with full validation.
 *
 * @param {Object} params
 * @param {number|string} params.grossWeightGrams - Must be > 0
 * @param {number|string} [params.stoneWeightGrams=0] - Must be >= 0 and < grossWeightGrams
 * @returns {{
 *   grossWeightMg: number,
 *   stoneWeightMg: number,
 *   netWeightMg: number,
 *   netWeightGrams: number
 * }}
 */
export function calculateNetWeightMg({ grossWeightGrams, stoneWeightGrams = 0 }) {
  const grossWeightMg = gramsToMilligrams(grossWeightGrams);
  const stoneWeightMg =
    stoneWeightGrams !== undefined && stoneWeightGrams !== null && stoneWeightGrams !== ''
      ? gramsToMilligrams(stoneWeightGrams)
      : 0;

  if (grossWeightMg <= 0) {
    throw new Error('Gross weight must be greater than zero');
  }

  if (stoneWeightMg < 0) {
    throw new Error('Stone weight cannot be negative');
  }

  if (stoneWeightMg > grossWeightMg) {
    throw new Error('Stone weight cannot exceed gross weight');
  }

  if (stoneWeightMg === grossWeightMg) {
    throw new Error('Stone weight cannot be equal to or greater than gross weight');
  }

  const netWeightMg = grossWeightMg - stoneWeightMg;

  return {
    grossWeightMg,
    stoneWeightMg,
    netWeightMg,
    netWeightGrams: milligramsToGrams(netWeightMg),
  };
}

/**
 * Helper to validate positive safe integer weight in milligrams.
 *
 * @param {*} val
 * @param {string} fieldName
 * @returns {number}
 */
function validatePositiveSafeIntegerWeight(val, fieldName = 'Net weight') {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw new Error(`${fieldName} must be a valid finite number`);
  }
  if (val <= 0) {
    throw new Error(`${fieldName} must be greater than zero`);
  }
  if (!Number.isInteger(val)) {
    throw new Error(`${fieldName} must be an integer in milligrams`);
  }
  if (!Number.isSafeInteger(val)) {
    throw new Error(`${fieldName} must be a safe integer`);
  }
  return val;
}

/**
 * Helper to validate integer paise monetary fields.
 *
 * @param {*} val
 * @param {string} fieldName
 * @returns {number}
 */
function validatePaiseAmount(val, fieldName) {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw new Error(`${fieldName} must be a valid finite number`);
  }
  if (val < 0) {
    throw new Error(`${fieldName} cannot be negative`);
  }
  if (!Number.isInteger(val)) {
    throw new Error(`${fieldName} must be an integer in paise`);
  }
  if (!Number.isSafeInteger(val)) {
    throw new Error(`${fieldName} must be a safe integer in paise`);
  }
  return val;
}

/**
 * Calculates gold metal value in integer paise.
 *
 * Formula:
 * metalValuePaise = roundHalfUp((netWeightMg * goldRatePaisePerGram) / 1000)
 *
 * @param {Object} params
 * @param {number} params.netWeightMg - Net metal weight in milligrams
 * @param {number} params.goldRatePaisePerGram - Shop gold rate in paise per gram (e.g. 715000 for ₹7,150/g)
 * @returns {number} Metal value in paise
 */
export function calculateMetalValuePaise({ netWeightMg, goldRatePaisePerGram }) {
  if (typeof goldRatePaisePerGram !== 'number' || !Number.isFinite(goldRatePaisePerGram)) {
    throw new Error('Gold rate must be a valid finite number');
  }
  if (goldRatePaisePerGram <= 0) {
    throw new Error('Gold rate must be greater than zero');
  }
  if (!Number.isInteger(goldRatePaisePerGram)) {
    throw new Error('Gold rate must be an integer in paise');
  }
  if (!Number.isSafeInteger(goldRatePaisePerGram)) {
    throw new Error('Gold rate must be a safe integer');
  }
  validatePositiveSafeIntegerWeight(netWeightMg, 'Net weight');

  const product = netWeightMg * goldRatePaisePerGram;
  if (!Number.isSafeInteger(product)) {
    throw new Error('Metal value calculation exceeds safe integer limit');
  }

  const metalValuePaise = roundHalfUp(product / 1000);
  if (!Number.isSafeInteger(metalValuePaise)) {
    throw new Error('Metal value calculation exceeds safe integer limit');
  }

  return metalValuePaise;
}

/**
 * Calculates making charges under one of three supported modes:
 * - per_gram: netWeightMg * makingRate / 1000 (makingRate in integer paise per gram)
 * - percentage: metalValuePaise * makingRate / 10000 (makingRate in integer basis points, where 100 bps = 1.00%)
 * - fixed: flat making charge in integer paise (validated via validatePaiseAmount)
 *
 * Note on percentage mode:
 * Rates must be supplied in integer basis points (e.g. 1400 for 14.00%, 250 for 2.50%).
 * Callers and UI layers must convert percentage display values to basis points before calling.
 *
 * @param {Object} params
 * @param {'per_gram'|'percentage'|'fixed'} params.mode
 * @param {number} params.netWeightMg - Net metal weight in milligrams
 * @param {number} params.metalValuePaise - Calculated metal value in paise
 * @param {number} params.makingRate - Rate in paise/g (mode per_gram), basis points (mode percentage), or flat paise (mode fixed)
 * @returns {number} Making charge in integer paise
 */
export function calculateMakingChargePaise({ mode, netWeightMg, metalValuePaise, makingRate }) {
  if (typeof makingRate !== 'number' || !Number.isFinite(makingRate)) {
    throw new Error('Making charge rate must be a valid finite number');
  }
  if (makingRate < 0) {
    throw new Error('Making charge rate cannot be negative');
  }

  switch (mode) {
    case 'per_gram': {
      validatePositiveSafeIntegerWeight(netWeightMg, 'Net weight');
      if (!Number.isInteger(makingRate)) {
        throw new Error('Making charge rate per gram must be an integer in paise');
      }
      if (!Number.isSafeInteger(makingRate)) {
        throw new Error('Making charge rate must be a safe integer');
      }
      const product = netWeightMg * makingRate;
      if (!Number.isSafeInteger(product)) {
        throw new Error('Making charge calculation exceeds safe integer limit');
      }
      const chargePaise = roundHalfUp(product / 1000);
      if (!Number.isSafeInteger(chargePaise)) {
        throw new Error('Making charge calculation exceeds safe integer limit');
      }
      return chargePaise;
    }
    case 'percentage': {
      validatePaiseAmount(metalValuePaise, 'Metal value');
      if (!Number.isInteger(makingRate)) {
        throw new Error('Making charge percentage rate must be an integer in basis points');
      }
      if (!Number.isSafeInteger(makingRate)) {
        throw new Error('Making charge rate must be a safe integer');
      }
      const product = metalValuePaise * makingRate;
      if (!Number.isSafeInteger(product)) {
        throw new Error('Making charge calculation exceeds safe integer limit');
      }
      const chargePaise = roundHalfUp(product / 10000);
      if (!Number.isSafeInteger(chargePaise)) {
        throw new Error('Making charge calculation exceeds safe integer limit');
      }
      return chargePaise;
    }
    case 'fixed': {
      return validatePaiseAmount(makingRate, 'Fixed making charge');
    }
    default:
      throw new Error(`Unsupported making charge mode: ${mode}`);
  }
}

/**
 * Calculates the complete line item total in paise.
 * Sums: metal value + making charges + stone charges + other charges.
 *
 * @param {Object} params
 * @param {number} params.netWeightMg
 * @param {number} params.goldRatePaisePerGram
 * @param {'per_gram'|'percentage'|'fixed'} params.makingChargeMode
 * @param {number} [params.makingRate=0]
 * @param {number} [params.stoneChargesPaise=0]
 * @param {number} [params.otherChargesPaise=0]
 * @returns {{
 *   metalValuePaise: number,
 *   makingChargePaise: number,
 *   stoneChargesPaise: number,
 *   otherChargesPaise: number,
 *   itemTotalPaise: number
 * }}
 */
export function calculateLineItemTotalPaise({
  netWeightMg,
  goldRatePaisePerGram,
  makingChargeMode,
  makingRate = 0,
  stoneChargesPaise = 0,
  otherChargesPaise = 0,
}) {
  validatePaiseAmount(stoneChargesPaise, 'Stone charges');
  validatePaiseAmount(otherChargesPaise, 'Other charges');

  const metalValuePaise = calculateMetalValuePaise({
    netWeightMg,
    goldRatePaisePerGram,
  });

  const makingChargePaise = calculateMakingChargePaise({
    mode: makingChargeMode,
    netWeightMg,
    metalValuePaise,
    makingRate,
  });

  const itemTotalPaise = metalValuePaise + makingChargePaise + stoneChargesPaise + otherChargesPaise;
  if (!Number.isSafeInteger(itemTotalPaise)) {
    throw new Error('Item total exceeds safe integer limit');
  }

  return {
    metalValuePaise,
    makingChargePaise,
    stoneChargesPaise,
    otherChargesPaise,
    itemTotalPaise,
  };
}

/**
 * Calculates bill-level discount in paise.
 * Supports fixed paise or percentage basis points.
 * Clamps discount so that taxable amount is never negative.
 *
 * @param {Object} params
 * @param {number} params.subtotalPaise
 * @param {'fixed'|'percentage'|null} [params.discountType]
 * @param {number} [params.discountValue=0] - In paise (fixed) or basis points (percentage: 200 = 2.00%)
 * @returns {number} Discount in paise
 */
export function calculateDiscountPaise({ subtotalPaise, discountType, discountValue }) {
  validatePaiseAmount(subtotalPaise, 'Subtotal');

  if (discountValue === undefined || discountValue === null || discountValue === '') {
    return 0;
  }

  const numValue = Number(discountValue);
  if (!Number.isFinite(numValue) || numValue < 0) {
    throw new Error('Discount value cannot be negative');
  }

  if (numValue === 0 || !discountType || discountType === 'none') {
    return 0;
  }

  if (discountType === 'fixed') {
    const fixedPaise = roundHalfUp(numValue);
    if (!Number.isSafeInteger(fixedPaise)) {
      throw new Error('Discount calculation exceeds safe integer limit');
    }
    return Math.min(fixedPaise, subtotalPaise);
  }

  if (discountType === 'percentage') {
    if (numValue > 10000) {
      throw new Error('Discount percentage cannot exceed 100%');
    }
    const product = subtotalPaise * numValue;
    if (!Number.isSafeInteger(product)) {
      throw new Error('Discount calculation exceeds safe integer limit');
    }
    // discountValue is in basis points: 200 = 2.00%
    const discountPaise = roundHalfUp(product / 10000);
    if (!Number.isSafeInteger(discountPaise)) {
      throw new Error('Discount calculation exceeds safe integer limit');
    }
    return Math.min(discountPaise, subtotalPaise);
  }

  throw new Error(`Unsupported discount type: ${discountType}`);
}

/**
 * Calculates Goods and Services Tax (GST) in paise.
 * For intra-state sales: splits into CGST (half) and SGST (half).
 * For inter-state sales: single IGST.
 *
 * @param {Object} params
 * @param {number} params.taxableAmountPaise
 * @param {number} [params.taxRatePercent=3.0] - Standard gold jewellery GST is 3.0%
 * @param {boolean} [params.isInterState=false]
 * @returns {{
 *   cgstRate: number,
 *   sgstRate: number,
 *   igstRate: number,
 *   cgstPaise: number,
 *   sgstPaise: number,
 *   igstPaise: number,
 *   totalTaxPaise: number
 * }}
 */
export function calculateGstPaise({
  taxableAmountPaise,
  taxRatePercent = 3.0,
  isInterState = false,
}) {
  if (!Number.isFinite(taxableAmountPaise) || taxableAmountPaise < 0) {
    throw new Error('Taxable amount must be non-negative');
  }
  if (!Number.isSafeInteger(taxableAmountPaise)) {
    throw new Error('Taxable amount exceeds safe integer limit');
  }
  if (!Number.isFinite(taxRatePercent) || taxRatePercent < 0) {
    throw new Error('Tax rate must be non-negative');
  }

  if (isInterState) {
    const igstRate = taxRatePercent;
    const product = taxableAmountPaise * igstRate;
    if (!Number.isFinite(product) || product > Number.MAX_SAFE_INTEGER) {
      throw new Error('Tax calculation exceeds safe integer limit');
    }
    const igstPaise = roundHalfUp(product / 100);
    if (!Number.isSafeInteger(igstPaise)) {
      throw new Error('Total tax exceeds safe integer limit');
    }
    return {
      cgstRate: 0,
      sgstRate: 0,
      igstRate,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise,
      totalTaxPaise: igstPaise,
    };
  }

  const cgstRate = taxRatePercent / 2;
  const sgstRate = taxRatePercent / 2;
  const productCgst = taxableAmountPaise * cgstRate;
  const productSgst = taxableAmountPaise * sgstRate;
  if (!Number.isFinite(productCgst) || productCgst > Number.MAX_SAFE_INTEGER) {
    throw new Error('Tax calculation exceeds safe integer limit');
  }
  const cgstPaise = roundHalfUp(productCgst / 100);
  const sgstPaise = roundHalfUp(productSgst / 100);
  const totalTaxPaise = cgstPaise + sgstPaise;
  if (!Number.isSafeInteger(totalTaxPaise)) {
    throw new Error('Total tax exceeds safe integer limit');
  }

  return {
    cgstRate,
    sgstRate,
    igstRate: 0,
    cgstPaise,
    sgstPaise,
    igstPaise: 0,
    totalTaxPaise,
  };
}

/**
 * Calculates optional cash round-off to the nearest integer rupee (100 paise).
 *
 * @param {Object} params
 * @param {number} params.exactTotalPaise
 * @param {boolean} [params.enableRoundOff=false]
 * @returns {{
 *   roundedTotalPaise: number,
 *   roundOffPaise: number
 * }}
 */
export function calculateRupeeRoundOffPaise({ exactTotalPaise, enableRoundOff = false }) {
  if (!enableRoundOff) {
    return {
      roundedTotalPaise: exactTotalPaise,
      roundOffPaise: 0,
    };
  }

  const roundedRupees = roundHalfUp(exactTotalPaise / 100);
  const roundedTotalPaise = roundedRupees * 100;
  const roundOffPaise = roundedTotalPaise - exactTotalPaise;

  return {
    roundedTotalPaise,
    roundOffPaise,
  };
}

/**
 * Calculates an entire jewellery bill with line item breakdown, taxes, and totals.
 *
 * @param {Object} params
 * @param {Array<Object>} params.items
 * @param {'fixed'|'percentage'|null} [params.discountType=null]
 * @param {number} [params.discountValue=0]
 * @param {number} [params.taxRatePercent=3.0]
 * @param {boolean} [params.isInterState=false]
 * @param {boolean} [params.enableRoundOff=false]
 * @returns {Object} Full bill breakdown with integer paise amounts
 */
export function calculateJewelleryBill({
  items = [],
  discountType = null,
  discountValue = 0,
  taxRatePercent = 3.0,
  isInterState = false,
  enableRoundOff = false,
}) {
  const calculatedItems = items.map((item) => {
    const weights = calculateNetWeightMg({
      grossWeightGrams: item.grossWeightGrams,
      stoneWeightGrams: item.stoneWeightGrams ?? 0,
    });

    const lineCalculations = calculateLineItemTotalPaise({
      netWeightMg: weights.netWeightMg,
      goldRatePaisePerGram: item.goldRatePaisePerGram,
      makingChargeMode: item.makingChargeMode,
      makingRate: item.makingRate ?? 0,
      stoneChargesPaise: item.stoneChargesPaise ?? 0,
      otherChargesPaise: item.otherChargesPaise ?? 0,
    });

    return {
      ...item,
      grossWeightMg: weights.grossWeightMg,
      stoneWeightMg: weights.stoneWeightMg,
      netWeightMg: weights.netWeightMg,
      netWeightGrams: weights.netWeightGrams,
      metalValuePaise: lineCalculations.metalValuePaise,
      makingChargePaise: lineCalculations.makingChargePaise,
      stoneChargesPaise: lineCalculations.stoneChargesPaise,
      otherChargesPaise: lineCalculations.otherChargesPaise,
      itemTotalPaise: lineCalculations.itemTotalPaise,
    };
  });

  const subtotalPaise = calculatedItems.reduce(
    (sum, item) => {
      const next = sum + item.itemTotalPaise;
      if (!Number.isSafeInteger(next)) {
        throw new Error('Subtotal exceeds safe integer limit');
      }
      return next;
    },
    0
  );

  const discountPaise = calculateDiscountPaise({
    subtotalPaise,
    discountType,
    discountValue,
  });

  const taxableAmountPaise = Math.max(0, subtotalPaise - discountPaise);
  if (!Number.isSafeInteger(taxableAmountPaise)) {
    throw new Error('Taxable amount exceeds safe integer limit');
  }

  const gst = calculateGstPaise({
    taxableAmountPaise,
    taxRatePercent,
    isInterState,
  });

  const exactTotalPaise = taxableAmountPaise + gst.totalTaxPaise;
  if (!Number.isSafeInteger(exactTotalPaise)) {
    throw new Error('Exact total exceeds safe integer limit');
  }

  const roundOff = calculateRupeeRoundOffPaise({
    exactTotalPaise,
    enableRoundOff,
  });

  if (!Number.isSafeInteger(roundOff.roundedTotalPaise)) {
    throw new Error('Final bill total exceeds safe integer limit');
  }

  return {
    items: calculatedItems,
    subtotalPaise,
    discountType,
    discountValue,
    discountPaise,
    taxableAmountPaise,
    taxRatePercent,
    isInterState,
    cgstRate: gst.cgstRate,
    sgstRate: gst.sgstRate,
    igstRate: gst.igstRate,
    cgstPaise: gst.cgstPaise,
    sgstPaise: gst.sgstPaise,
    igstPaise: gst.igstPaise,
    totalTaxPaise: gst.totalTaxPaise,
    exactTotalPaise,
    roundOffPaise: roundOff.roundOffPaise,
    finalTotalPaise: roundOff.roundedTotalPaise,
  };
}

/**
 * Converts rupees (major units) to paise (integer minor units).
 *
 * @param {number|string} rupees
 * @returns {number}
 */
export function rupeesToPaise(rupees) {
  if (rupees === null || rupees === undefined || rupees === '') return 0;
  const num = Number(rupees);
  if (!Number.isFinite(num)) {
    throw new Error('Invalid rupee amount');
  }
  return roundHalfUp(num * 100);
}

/**
 * Formats integer paise into an Indian Rupee currency string (e.g. ₹1,41,110.00).
 *
 * @param {number} paise
 * @returns {string}
 */
export function formatPaiseToRupees(paise) {
  if (paise === null || paise === undefined || isNaN(paise)) return '₹0.00';
  const sign = paise < 0 ? '-' : '';
  const absRupees = Math.abs(paise) / 100;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(absRupees);
  return `${sign}₹${formatted}`;
}
