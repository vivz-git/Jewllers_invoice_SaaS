import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useClients } from '../hooks/useClients.js';
import { useProfile } from '../hooks/useProfile.js';
import { useJewelleryInvoices } from '../hooks/useJewelleryInvoices.js';
import {
  calculateJewelleryBill,
  calculateLineItemTotalPaise,
  rupeesToPaise,
  formatPaiseToRupees,
  formatGrams,
  gramsToMilligrams,
} from '../lib/jewelleryCalculations.js';
import {
  Gem,
  User,
  Calendar,
  AlertCircle,
  Loader2,
  Info,
  Sliders,
  Plus,
  Trash2,
  Save,
  Send,
  RefreshCw,
  UserPlus,
  CheckCircle2,
  X,
  Lock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function todayString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function percentToBps(pct) {
  const n = parseFloat(pct);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100);
}

function validateWeightInput(val, fieldName) {
  if (val === null || val === undefined) {
    return { isEmpty: true, mg: null, error: null };
  }
  const str = String(val).trim();
  if (str === '') {
    return { isEmpty: true, mg: null, error: null };
  }

  try {
    const mg = gramsToMilligrams(str);
    return { isEmpty: false, mg, error: null };
  } catch (err) {
    let friendly = `Invalid ${fieldName.toLowerCase()}.`;
    if (err.message?.includes('3 decimal places')) {
      friendly = 'Weight precision cannot exceed 3 decimal places (e.g. 0.001 g).';
    } else if (err.message?.includes('Invalid numeric weight')) {
      friendly = `Please enter a valid numeric ${fieldName.toLowerCase()}.`;
    } else if (err.message) {
      friendly = err.message;
    }
    return { isEmpty: false, mg: null, error: friendly };
  }
}

function validateMonetaryInput(val, fieldName, { allowZero = true } = {}) {
  if (val === null || val === undefined) {
    return { isEmpty: true, paise: allowZero ? 0 : null, error: null };
  }
  const str = String(val).trim();
  if (str === '') {
    return { isEmpty: true, paise: allowZero ? 0 : null, error: null };
  }

  const num = Number(str);
  if (!Number.isFinite(num) || isNaN(num)) {
    return { isEmpty: false, paise: null, error: `Please enter a valid numeric ${fieldName.toLowerCase()}.` };
  }

  if (allowZero ? num < 0 : num <= 0) {
    return {
      isEmpty: false,
      paise: null,
      error: allowZero
        ? `${fieldName} cannot be negative.`
        : `${fieldName} must be greater than zero.`,
    };
  }

  try {
    const paise = rupeesToPaise(str);
    if (allowZero ? paise < 0 : paise <= 0) {
      return {
        isEmpty: false,
        paise: null,
        error: allowZero
          ? `${fieldName} cannot be negative.`
          : `${fieldName} must be greater than zero.`,
      };
    }
    return { isEmpty: false, paise, error: null };
  } catch {
    return { isEmpty: false, paise: null, error: `Please enter a valid ${fieldName.toLowerCase()}.` };
  }
}

function friendlyEngineError(msg) {
  if (!msg) return 'An error occurred while calculating the bill.';
  if (msg.includes('safe integer')) {
    return 'The calculation exceeds the maximum allowable amount.';
  }
  if (msg.includes('Stone weight cannot exceed') || msg.includes('equal to or greater')) {
    return 'Stone weight cannot exceed gross weight.';
  }
  if (msg.includes('Gross weight must be greater than zero')) {
    return 'Gross weight must be greater than zero.';
  }
  if (msg.includes('Gold rate must be greater than zero')) {
    return 'Gold rate must be greater than zero.';
  }
  return msg;
}

const MAKING_MODES = [
  { value: 'per_gram', label: 'Per Gram (₹/g)', unit: '₹/g', placeholder: 'e.g. 450' },
  { value: 'percentage', label: 'Percentage (%)', unit: '%', placeholder: 'e.g. 12' },
  { value: 'fixed', label: 'Fixed Amount (₹)', unit: '₹', placeholder: 'e.g. 1500' },
];

let nextItemId = 1;
function createNewItem() {
  return {
    id: `jewel-item-${Date.now()}-${nextItemId++}`,
    description: '',
    purity: '22K',
    hsn: '7113',
    grossWeight: '',
    stoneWeight: '',
    goldRate: '',
    makingMode: 'per_gram',
    makingRate: '',
    stoneCharges: '',
    otherCharges: '',
  };
}

export default function JewelleryBillingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const draftId = searchParams.get('draftId');

  const { clients, loading: clientsLoading, error: clientsError } = useClients();
  const { profile } = useProfile();
  const { saveDraft, issueInvoice, getJewelleryInvoiceById } = useJewelleryInvoices();
  const { createClient } = useClients();

  // ── Customer & bill meta ────────────────────────────────────────────────────
  const [currentInvoiceId, setCurrentInvoiceId] = useState(draftId || null);
  const [currentInvoiceStatus, setCurrentInvoiceStatus] = useState('draft');
  const [currentInvoiceNumber, setCurrentInvoiceNumber] = useState(null);
  const [loadingDraft, setLoadingDraft] = useState(Boolean(draftId));
  const [clientId, setClientId] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(todayString());
  const [notes, setNotes] = useState('');

  // ── Items ───────────────────────────────────────────────────────────────────
  const [items, setItems] = useState([createNewItem()]);

  // ── Bill settings ───────────────────────────────────────────────────────────
  const [discountType, setDiscountType] = useState('none');
  const [discountValue, setDiscountValue] = useState('');
  const [roundOff, setRoundOff] = useState(false);
  const [interStateOverride, setInterStateOverride] = useState(null);
  const [showAdvancedSettings, setShowAdvancedSettings] = useState(false);

  // ── Submission & Message States ─────────────────────────────────────────────
  const [savingDraft, setSavingDraft] = useState(false);
  const [issuingBill, setIssuingBill] = useState(false);
  const [actionMessage, setActionMessage] = useState({ type: '', text: '' });

  // ── Quick Customer Modal ────────────────────────────────────────────────────
  const [quickCustomerModalOpen, setQuickCustomerModalOpen] = useState(false);
  const [quickCustomerData, setQuickCustomerData] = useState({
    name: '',
    phone: '',
    gstin: '',
    address_line1: '',
    city: '',
    state: '',
    postal_code: '',
  });
  const [quickCustomerError, setQuickCustomerError] = useState('');
  const [savingQuickCustomer, setSavingQuickCustomer] = useState(false);

  // Load existing draft if draftId is present in URL
  useEffect(() => {
    if (!draftId) return;

    let mounted = true;
    async function fetchDraft() {
      try {
        setLoadingDraft(true);
        const inv = await getJewelleryInvoiceById(draftId);
        if (!mounted || !inv) return;

        setCurrentInvoiceId(inv.id);
        setCurrentInvoiceStatus(inv.status);
        setCurrentInvoiceNumber(inv.invoice_number);
        setClientId(inv.client_id || '');
        setInvoiceDate(inv.issue_date || todayString());
        setNotes(inv.notes || '');
        setRoundOff(Boolean(inv.enable_round_off));
        setInterStateOverride(inv.is_inter_state);

        if (inv.discount_type === 'percentage') {
          setDiscountType('percentage');
          setDiscountValue((inv.discount_value / 100).toString());
          setShowAdvancedSettings(true);
        } else if (inv.discount_type === 'fixed') {
          setDiscountType('fixed');
          setDiscountValue((inv.discount_value / 100).toString());
          setShowAdvancedSettings(true);
        } else {
          setDiscountType('none');
          setDiscountValue('');
        }

        if (Array.isArray(inv.items) && inv.items.length > 0) {
          const loadedItems = inv.items.map((it, idx) => ({
            id: it.id || `loaded-item-${idx}-${Date.now()}`,
            description: it.description || '',
            purity: it.purity || '22K',
            hsn: it.hsn_code || '7113',
            grossWeight: (it.gross_weight_mg / 1000).toString(),
            stoneWeight: it.stone_weight_mg ? (it.stone_weight_mg / 1000).toString() : '',
            goldRate: (it.gold_rate_paise_per_gram / 100).toString(),
            makingMode: it.making_charge_mode || 'per_gram',
            makingRate: (it.making_charge_rate / 100).toString(),
            stoneCharges: it.stone_charges_paise ? (it.stone_charges_paise / 100).toString() : '',
            otherCharges: it.other_charges_paise ? (it.other_charges_paise / 100).toString() : '',
          }));
          setItems(loadedItems);
        }
      } catch (err) {
        if (mounted) {
          setActionMessage({
            type: 'error',
            text: err.message || 'Failed to load requested draft invoice.',
          });
        }
      } finally {
        if (mounted) setLoadingDraft(false);
      }
    }

    fetchDraft();
    return () => {
      mounted = false;
    };
  }, [draftId]);

  const addItem = () => {
    setItems((prev) => [...prev, createNewItem()]);
  };

  const removeItem = (id) => {
    setItems((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((it) => it.id !== id);
    });
  };

  const updateItem = (id, field, value) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, [field]: value } : it))
    );
  };

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === clientId) ?? null,
    [clients, clientId]
  );

  const businessState = profile?.state ?? null;
  const clientState = selectedClient?.state ?? null;

  const suggestedInterState = useMemo(() => {
    if (businessState && clientState) {
      return businessState.trim().toLowerCase() !== clientState.trim().toLowerCase();
    }
    return false;
  }, [businessState, clientState]);

  const isInterState = interStateOverride !== null ? interStateOverride : suggestedInterState;

  // ── Unified bill derivation & validation ────────────────────────────────────
  const billResult = useMemo(() => {
    const itemValidations = [];
    const engineItems = [];
    const allFieldErrors = [];
    let anyItemIncomplete = false;
    let anyItemInvalid = false;

    items.forEach((item, index) => {
      const itemNum = index + 1;
      const itemErrors = {};

      const grossVal = validateWeightInput(item.grossWeight, 'Gross weight');
      const stoneVal = validateWeightInput(item.stoneWeight, 'Stone weight');

      if (!grossVal.isEmpty) {
        if (grossVal.error) {
          itemErrors.grossWeight = grossVal.error;
        } else if (grossVal.mg <= 0) {
          itemErrors.grossWeight = 'Gross weight must be greater than zero.';
        }
      }

      if (!stoneVal.isEmpty) {
        if (stoneVal.error) {
          itemErrors.stoneWeight = stoneVal.error;
        } else if (stoneVal.mg < 0) {
          itemErrors.stoneWeight = 'Stone weight cannot be negative.';
        }
      }

      if (
        !itemErrors.grossWeight &&
        !itemErrors.stoneWeight &&
        grossVal.mg !== null &&
        stoneVal.mg !== null &&
        !stoneVal.isEmpty
      ) {
        if (stoneVal.mg >= grossVal.mg) {
          itemErrors.stoneWeight = 'Stone weight cannot exceed gross weight.';
        }
      }

      let netWeightGramsDisplay = null;
      let netWeightMg = null;
      if (
        !itemErrors.grossWeight &&
        !itemErrors.stoneWeight &&
        grossVal.mg !== null &&
        grossVal.mg > 0
      ) {
        const stoneMg = stoneVal.mg || 0;
        if (stoneMg < grossVal.mg) {
          netWeightMg = grossVal.mg - stoneMg;
          netWeightGramsDisplay = formatGrams(netWeightMg);
        }
      }

      const goldVal = validateMonetaryInput(item.goldRate, 'Gold rate', { allowZero: false });
      if (!goldVal.isEmpty && goldVal.error) {
        itemErrors.goldRate = goldVal.error;
      }

      let makingRateConverted = 0;
      if (item.makingMode === 'percentage') {
        if (item.makingRate && String(item.makingRate).trim() !== '') {
          const rawStr = String(item.makingRate).trim();
          const num = Number(rawStr);
          const parts = rawStr.split('.');
          if (!Number.isFinite(num) || isNaN(num) || !/^-?\d+(\.\d+)?$/.test(rawStr)) {
            itemErrors.makingRate = 'Please enter a valid making charge percentage.';
          } else if (num < 0) {
            itemErrors.makingRate = 'Making charge rate cannot be negative.';
          } else if (parts[1] && parts[1].length > 2) {
            itemErrors.makingRate = 'Percentage precision cannot exceed 2 decimal places.';
          } else {
            makingRateConverted = Math.round(num * 100);
          }
        }
      } else {
        const modeLabel = item.makingMode === 'fixed' ? 'Fixed making charge' : 'Making charge rate';
        const makingVal = validateMonetaryInput(item.makingRate, modeLabel, { allowZero: true });
        if (!makingVal.isEmpty && makingVal.error) {
          itemErrors.makingRate = makingVal.error;
        } else if (makingVal.paise !== null) {
          makingRateConverted = makingVal.paise;
        }
      }

      const stoneChargesVal = validateMonetaryInput(item.stoneCharges, 'Stone charges', { allowZero: true });
      if (!stoneChargesVal.isEmpty && stoneChargesVal.error) {
        itemErrors.stoneCharges = stoneChargesVal.error;
      }

      const otherChargesVal = validateMonetaryInput(item.otherCharges, 'Other charges', { allowZero: true });
      if (!otherChargesVal.isEmpty && otherChargesVal.error) {
        itemErrors.otherCharges = otherChargesVal.error;
      }

      const hasItemErrors = Object.keys(itemErrors).length > 0;
      const isItemIncomplete = grossVal.isEmpty || goldVal.isEmpty;

      if (hasItemErrors) {
        anyItemInvalid = true;
        Object.values(itemErrors).forEach((msg) => {
          const prefix = items.length > 1 ? `Item ${itemNum}: ` : '';
          allFieldErrors.push(`${prefix}${msg}`);
        });
      }

      if (isItemIncomplete) {
        anyItemIncomplete = true;
      }

      let itemCalc = null;
      if (!hasItemErrors && !isItemIncomplete && netWeightMg !== null && goldVal.paise !== null) {
        try {
          const lineRes = calculateLineItemTotalPaise({
            netWeightMg,
            goldRatePaisePerGram: goldVal.paise,
            makingChargeMode: item.makingMode,
            makingRate: makingRateConverted,
            stoneChargesPaise: stoneChargesVal.paise || 0,
            otherChargesPaise: otherChargesVal.paise || 0,
          });
          itemCalc = {
            netWeightMg,
            netWeightGrams: netWeightMg / 1000,
            ...lineRes,
          };
        } catch {
          itemCalc = null;
        }
      }

      itemValidations.push({
        id: item.id,
        errors: itemErrors,
        netWeightDisplay: netWeightGramsDisplay,
        isIncomplete: isItemIncomplete,
        hasErrors: hasItemErrors,
        itemCalc,
      });

      if (!hasItemErrors && !isItemIncomplete) {
        engineItems.push({
          id: item.id,
          description: item.description,
          purity: item.purity,
          grossWeightGrams: grossVal.mg / 1000,
          stoneWeightGrams: (stoneVal.mg || 0) / 1000,
          goldRatePaisePerGram: goldVal.paise,
          makingChargeMode: item.makingMode,
          makingRate: makingRateConverted,
          stoneChargesPaise: stoneChargesVal.paise || 0,
          otherChargesPaise: otherChargesVal.paise || 0,
        });
      }
    });

    let discountConverted = 0;
    const billErrors = {};
    if (discountType === 'percentage') {
      if (discountValue && String(discountValue).trim() !== '') {
        const num = Number(discountValue);
        if (!Number.isFinite(num) || isNaN(num)) {
          billErrors.discountValue = 'Please enter a valid discount percentage.';
        } else if (num < 0) {
          billErrors.discountValue = 'Discount cannot be negative.';
        } else if (num > 100) {
          billErrors.discountValue = 'Discount percentage cannot exceed 100%.';
        } else {
          discountConverted = percentToBps(num);
        }
      }
    } else if (discountType === 'fixed') {
      const discVal = validateMonetaryInput(discountValue, 'Discount amount', { allowZero: true });
      if (!discVal.isEmpty && discVal.error) {
        billErrors.discountValue = discVal.error;
      } else if (discVal.paise !== null) {
        discountConverted = discVal.paise;
      }
    }

    if (billErrors.discountValue) {
      allFieldErrors.push(billErrors.discountValue);
    }

    const hasAnyErrors = anyItemInvalid || Object.keys(billErrors).length > 0;
    if (hasAnyErrors) {
      return {
        status: 'invalid',
        itemValidations,
        billErrors,
        otherErrors: allFieldErrors,
        bill: null,
        summaryMessage: allFieldErrors[0] || 'Please correct the invalid inputs in the form.',
      };
    }

    if (anyItemIncomplete) {
      return {
        status: 'incomplete',
        itemValidations,
        billErrors: {},
        otherErrors: [],
        bill: null,
        summaryMessage: null,
      };
    }

    try {
      const calculatedBill = calculateJewelleryBill({
        items: engineItems,
        discountType: discountType === 'none' ? null : discountType,
        discountValue: discountConverted,
        taxRatePercent: 3.0,
        isInterState,
        enableRoundOff: roundOff,
      });

      return {
        status: 'valid',
        itemValidations,
        billErrors: {},
        otherErrors: [],
        bill: calculatedBill,
        summaryMessage: null,
      };
    } catch (err) {
      const friendly = friendlyEngineError(err.message);
      return {
        status: 'invalid',
        itemValidations,
        billErrors: { general: friendly },
        otherErrors: [friendly],
        bill: null,
        summaryMessage: friendly,
      };
    }
  }, [items, discountType, discountValue, isInterState, roundOff]);

  const { bill, itemValidations, otherErrors, status, summaryMessage } = billResult;

  const validationMap = useMemo(() => {
    const map = new Map();
    itemValidations.forEach((v) => map.set(v.id, v));
    return map;
  }, [itemValidations]);

  const buildPayload = () => {
    if (!clientId) {
      throw new Error('Please select a customer for this bill.');
    }
    if (billResult.status !== 'valid' || !billResult.bill) {
      throw new Error(billResult.summaryMessage || 'Please fix invalid line item values before proceeding.');
    }

    const payloadItems = items.map((it) => {
      const grossMg = gramsToMilligrams(it.grossWeight);
      const stoneMg = it.stoneWeight ? gramsToMilligrams(it.stoneWeight) : 0;
      const goldRatePaise = rupeesToPaise(it.goldRate);

      let makingRateConverted = 0;
      if (it.makingMode === 'percentage') {
        makingRateConverted = Math.round(parseFloat(it.makingRate || 0) * 100);
      } else {
        makingRateConverted = it.makingRate ? rupeesToPaise(it.makingRate) : 0;
      }

      return {
        description: it.description || '',
        purity: it.purity || '22K',
        hsn_code: it.hsn || '7113',
        gross_weight_mg: grossMg,
        stone_weight_mg: stoneMg,
        gold_rate_paise_per_gram: goldRatePaise,
        making_charge_mode: it.makingMode,
        making_charge_rate: makingRateConverted,
        stone_charges_paise: it.stoneCharges ? rupeesToPaise(it.stoneCharges) : 0,
        other_charges_paise: it.otherCharges ? rupeesToPaise(it.otherCharges) : 0,
      };
    });

    let discountConverted = 0;
    if (discountType === 'percentage') {
      discountConverted = Math.round(parseFloat(discountValue || 0) * 100);
    } else if (discountType === 'fixed') {
      discountConverted = discountValue ? rupeesToPaise(discountValue) : 0;
    }

    return {
      id: currentInvoiceId || null,
      client_id: clientId,
      issue_date: invoiceDate,
      discount_type: discountType === 'none' ? null : discountType,
      discount_value: discountConverted,
      tax_rate_percent: 3.0,
      is_inter_state: isInterState,
      enable_round_off: roundOff,
      notes: notes?.trim() || null,
      items: payloadItems,
    };
  };

  const handleSaveDraft = async () => {
    try {
      setSavingDraft(true);
      setActionMessage({ type: '', text: '' });
      const payload = buildPayload();
      const savedId = await saveDraft(payload);
      setCurrentInvoiceId(savedId);
      setSearchParams({ draftId: savedId }, { replace: true });
      setActionMessage({ type: 'success', text: 'Draft bill saved successfully.' });
    } catch (err) {
      setActionMessage({ type: 'error', text: err.message || 'Failed to save draft bill.' });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleIssueBill = async () => {
    const confirmed = window.confirm(
      'Issue and finalize this jewellery invoice? This allocates a statutory serial number and locks the invoice.'
    );
    if (!confirmed) return;

    try {
      setIssuingBill(true);
      setActionMessage({ type: '', text: '' });
      const payload = buildPayload();
      const savedId = await saveDraft(payload);
      await issueInvoice(savedId, invoiceDate);
      navigate(`/jewellery/invoices/${savedId}`);
    } catch (err) {
      setActionMessage({ type: 'error', text: err.message || 'Failed to issue jewellery bill.' });
    } finally {
      setIssuingBill(false);
    }
  };

  const handleResetBill = () => {
    const confirmed = window.confirm('Reset this billing form to start a clean bill?');
    if (!confirmed) return;

    setCurrentInvoiceId(null);
    setCurrentInvoiceStatus('draft');
    setCurrentInvoiceNumber(null);
    setClientId('');
    setInvoiceDate(todayString());
    setItems([createNewItem()]);
    setDiscountType('none');
    setDiscountValue('');
    setRoundOff(false);
    setInterStateOverride(null);
    setNotes('');
    setSearchParams({}, { replace: true });
    setActionMessage({ type: '', text: '' });
  };

  const handleQuickCustomerSubmit = async (e) => {
    e.preventDefault();
    setQuickCustomerError('');

    if (!quickCustomerData.name?.trim()) {
      setQuickCustomerError('Customer name is required.');
      return;
    }

    try {
      setSavingQuickCustomer(true);
      const newCust = await createClient({
        name: quickCustomerData.name.trim(),
        phone: quickCustomerData.phone?.trim() || null,
        gstin: quickCustomerData.gstin?.trim() || null,
        address_line1: quickCustomerData.address_line1?.trim() || null,
        city: quickCustomerData.city?.trim() || null,
        state: quickCustomerData.state?.trim() || null,
        postal_code: quickCustomerData.postal_code?.trim() || null,
      });

      setClientId(newCust.id);
      setQuickCustomerModalOpen(false);
      setActionMessage({
        type: 'success',
        text: `Customer "${newCust.name}" added and selected for this bill!`,
      });
    } catch (err) {
      setQuickCustomerError(err.message || 'Failed to create customer.');
    } finally {
      setSavingQuickCustomer(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 className="jd-page-heading">New Jewellery Bill</h1>
          <p style={{ fontSize: '12.5px', color: 'var(--jd-text-muted)', marginTop: 3 }}>
            Counter billing, multi-item gold calculations, and statutory GST invoicing.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '11.5px', color: 'var(--jd-text-secondary)', background: 'var(--jd-surface-secondary)', border: '1px solid var(--jd-border)', padding: '5px 10px', borderRadius: 'var(--jd-radius-sm)' }}>
          <Info size={13} style={{ color: 'var(--jd-brass)' }} />
          <span>GST 3% (intra: 1.5% CGST + 1.5% SGST, or 3% IGST)</span>
        </div>
      </div>

      {/* Locked banner */}
      {currentInvoiceStatus === 'issued' && (
        <div className="jd-alert jd-alert-info" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Lock size={15} style={{ flexShrink: 0 }} />
            <div>
              <strong>Invoice {currentInvoiceNumber} is Issued &amp; Locked</strong>
              <div style={{ fontSize: '12px', opacity: 0.85 }}>Statutory tax invoices are immutable.</div>
            </div>
          </div>
          <Link to={`/jewellery/invoices/${currentInvoiceId}`} className="jd-btn jd-btn-secondary jd-btn-sm">
            View Issued Bill →
          </Link>
        </div>
      )}

      {/* Draft banner */}
      {currentInvoiceId && currentInvoiceStatus === 'draft' && (
        <div className="jd-alert jd-alert-warning" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, padding: '8px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--jd-warning)' }} />
            <span>Editing Saved Draft: <strong className="jd-tabular">{currentInvoiceNumber || 'Draft'}</strong></span>
          </div>
          <button type="button" onClick={handleResetBill} className="jd-btn jd-btn-ghost jd-btn-sm">
            Reset to New Bill
          </button>
        </div>
      )}

      {/* Alerts */}
      {actionMessage.text && (
        <div className={`jd-alert jd-alert-${actionMessage.type === 'success' ? 'success' : 'error'}`} style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {actionMessage.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
            <span>{actionMessage.text}</span>
          </div>
          <button type="button" onClick={() => setActionMessage({ type: '', text: '' })} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Main Billing Split Workspace */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 360px', gap: '20px', alignItems: 'start' }} className="billing-split-grid">

        {/* ── Left Column: Bill Inputs ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

          {/* 1. Customer & Date Section */}
          <div className="jd-card" style={{ padding: '16px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <span className="jd-section-heading" style={{ marginBottom: 0, paddingBottom: 0, borderBottom: 'none' }}>
                Customer &amp; Bill Context
              </span>
              <button
                type="button"
                onClick={() => {
                  setQuickCustomerData({
                    name: '',
                    phone: '',
                    gstin: '',
                    address_line1: '',
                    city: '',
                    state: profile?.state || '',
                    postal_code: '',
                  });
                  setQuickCustomerError('');
                  setQuickCustomerModalOpen(true);
                }}
                className="jd-btn jd-btn-ghost jd-btn-sm"
                style={{ color: 'var(--jd-forest)', fontWeight: 600 }}
              >
                <UserPlus size={13} /> + New Customer
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 180px', gap: '12px' }} className="customer-row-grid">
              <div>
                <label className="jd-label">Customer <span style={{ color: 'var(--jd-danger)' }}>*</span></label>
                {clientsLoading ? (
                  <div style={{ fontSize: '12.5px', color: 'var(--jd-text-muted)', padding: '6px 0' }}>Loading customers…</div>
                ) : (
                  <select
                    value={clientId}
                    disabled={currentInvoiceStatus === 'issued'}
                    onChange={(e) => {
                      setClientId(e.target.value);
                      setInterStateOverride(null);
                    }}
                    className="jd-input jd-select"
                  >
                    <option value="">— Select Customer —</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}{c.phone ? ` (${c.phone})` : ''}{c.city ? ` — ${c.city}` : ''}
                      </option>
                    ))}
                  </select>
                )}
                {selectedClient && (
                  <div style={{ display: 'flex', gap: 12, marginTop: 6, fontSize: '11.5px', color: 'var(--jd-text-secondary)' }}>
                    {selectedClient.phone && <span>📞 {selectedClient.phone}</span>}
                    {selectedClient.state && (
                      <span>
                        📍 {selectedClient.state} ({isInterState ? 'IGST' : 'CGST+SGST'})
                      </span>
                    )}
                    {selectedClient.gstin && <span className="jd-tabular">GSTIN: {selectedClient.gstin}</span>}
                  </div>
                )}
              </div>

              <div>
                <label className="jd-label">Date <span style={{ color: 'var(--jd-danger)' }}>*</span></label>
                <input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  className="jd-input jd-tabular"
                />
              </div>
            </div>
          </div>

          {/* 2. Jewellery Line Items */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="jd-section-heading" style={{ marginBottom: 0, paddingBottom: 0, borderBottom: 'none' }}>
                Jewellery Items ({items.length})
              </span>
              <button
                type="button"
                onClick={addItem}
                className="jd-btn jd-btn-secondary jd-btn-sm"
              >
                <Plus size={13} /> Add Item
              </button>
            </div>

            {items.map((item, index) => {
              const itemVal = validationMap.get(item.id) || { errors: {}, netWeightDisplay: null, itemCalc: null };
              const itemErrors = itemVal.errors || {};
              const makingModeConfig = MAKING_MODES.find((m) => m.value === item.makingMode) || MAKING_MODES[0];
              const itemNumber = index + 1;

              return (
                <div key={item.id} className="jd-card" style={{ padding: '16px 20px', position: 'relative' }}>
                  {/* Line Item Top Bar */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        width: 22, height: 22, borderRadius: 'var(--jd-radius-xs)',
                        background: 'var(--jd-surface-secondary)', border: '1px solid var(--jd-border)',
                        fontSize: '11px', fontWeight: 700, color: 'var(--jd-forest)',
                      }}>
                        {itemNumber}
                      </span>
                      <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--jd-text)' }}>
                        {item.description ? item.description : `Jewellery Item ${itemNumber}`}
                      </span>
                      <span className="jd-badge jd-badge-draft">{item.purity || '22K'}</span>
                    </div>

                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="jd-btn jd-btn-ghost jd-btn-sm"
                        style={{ color: 'var(--jd-danger)', padding: '3px 8px' }}
                        title="Remove Item"
                      >
                        <Trash2 size={13} /> Remove
                      </button>
                    )}
                  </div>

                  {/* Primary Row: Description, Purity, HSN */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px 100px', gap: '10px', marginBottom: 10 }} className="item-row-top">
                    <div>
                      <label className="jd-label">Item Description</label>
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) => updateItem(item.id, 'description', e.target.value)}
                        placeholder="e.g. 22K Gold Bangles, Ring, Mangalsutra"
                        className="jd-input"
                      />
                    </div>

                    <div>
                      <label className="jd-label">Purity <span style={{ color: 'var(--jd-danger)' }}>*</span></label>
                      <select
                        value={item.purity}
                        onChange={(e) => updateItem(item.id, 'purity', e.target.value)}
                        className="jd-input jd-select"
                      >
                        <option value="24K">24K (999)</option>
                        <option value="22K">22K (916)</option>
                        <option value="18K">18K (750)</option>
                        <option value="14K">14K (585)</option>
                      </select>
                    </div>

                    <div>
                      <label className="jd-label">HSN</label>
                      <input
                        type="text"
                        value={item.hsn || '7113'}
                        onChange={(e) => updateItem(item.id, 'hsn', e.target.value)}
                        className="jd-input jd-tabular"
                        placeholder="7113"
                      />
                    </div>
                  </div>

                  {/* Weights & Gold Rate Row */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px', marginBottom: 10 }} className="item-row-weights">
                    <div>
                      <label className="jd-label">Gross Wt (g) <span style={{ color: 'var(--jd-danger)' }}>*</span></label>
                      <input
                        type="number"
                        value={item.grossWeight}
                        onChange={(e) => updateItem(item.id, 'grossWeight', e.target.value)}
                        placeholder="0.000"
                        min="0"
                        step="0.001"
                        className="jd-input jd-tabular"
                        style={itemErrors.grossWeight ? { borderColor: 'var(--jd-danger)' } : {}}
                      />
                      {itemErrors.grossWeight && (
                        <div style={{ fontSize: '11px', color: 'var(--jd-danger)', marginTop: 2 }}>{itemErrors.grossWeight}</div>
                      )}
                    </div>

                    <div>
                      <label className="jd-label">Stone Wt (g)</label>
                      <input
                        type="number"
                        value={item.stoneWeight}
                        onChange={(e) => updateItem(item.id, 'stoneWeight', e.target.value)}
                        placeholder="0.000"
                        min="0"
                        step="0.001"
                        className="jd-input jd-tabular"
                        style={itemErrors.stoneWeight ? { borderColor: 'var(--jd-danger)' } : {}}
                      />
                      {itemErrors.stoneWeight && (
                        <div style={{ fontSize: '11px', color: 'var(--jd-danger)', marginTop: 2 }}>{itemErrors.stoneWeight}</div>
                      )}
                    </div>

                    <div>
                      <label className="jd-label">Net Metal Wt</label>
                      <div className="jd-input jd-tabular" style={{ background: 'var(--jd-surface-secondary)', fontWeight: 600 }}>
                        {itemVal.netWeightDisplay !== null ? `${itemVal.netWeightDisplay} g` : '—'}
                      </div>
                    </div>

                    <div>
                      <label className="jd-label">Gold Rate (₹/g) <span style={{ color: 'var(--jd-danger)' }}>*</span></label>
                      <input
                        type="number"
                        value={item.goldRate}
                        onChange={(e) => updateItem(item.id, 'goldRate', e.target.value)}
                        placeholder="e.g. 7450"
                        min="0"
                        step="1"
                        className="jd-input jd-tabular"
                        style={itemErrors.goldRate ? { borderColor: 'var(--jd-danger)' } : {}}
                      />
                      {itemErrors.goldRate && (
                        <div style={{ fontSize: '11px', color: 'var(--jd-danger)', marginTop: 2 }}>{itemErrors.goldRate}</div>
                      )}
                    </div>
                  </div>

                  {/* Making Charges & Extra Charges Row */}
                  <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr 1fr 1fr', gap: '10px' }} className="item-row-charges">
                    <div>
                      <label className="jd-label">Making Mode</label>
                      <select
                        value={item.makingMode}
                        onChange={(e) => updateItem(item.id, 'makingMode', e.target.value)}
                        className="jd-input jd-select"
                      >
                        {MAKING_MODES.map((m) => (
                          <option key={m.value} value={m.value}>{m.label}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="jd-label">Making Charge ({makingModeConfig?.unit})</label>
                      <input
                        type="number"
                        value={item.makingRate}
                        onChange={(e) => updateItem(item.id, 'makingRate', e.target.value)}
                        placeholder={makingModeConfig?.placeholder ?? '0'}
                        min="0"
                        step={item.makingMode === 'percentage' ? '0.01' : '1'}
                        className="jd-input jd-tabular"
                        style={itemErrors.makingRate ? { borderColor: 'var(--jd-danger)' } : {}}
                      />
                      {itemErrors.makingRate && (
                        <div style={{ fontSize: '11px', color: 'var(--jd-danger)', marginTop: 2 }}>{itemErrors.makingRate}</div>
                      )}
                    </div>

                    <div>
                      <label className="jd-label">Stone Charges (₹)</label>
                      <input
                        type="number"
                        value={item.stoneCharges}
                        onChange={(e) => updateItem(item.id, 'stoneCharges', e.target.value)}
                        placeholder="0"
                        min="0"
                        step="1"
                        className="jd-input jd-tabular"
                        style={itemErrors.stoneCharges ? { borderColor: 'var(--jd-danger)' } : {}}
                      />
                    </div>

                    <div>
                      <label className="jd-label">Other Charges (₹)</label>
                      <input
                        type="number"
                        value={item.otherCharges}
                        onChange={(e) => updateItem(item.id, 'otherCharges', e.target.value)}
                        placeholder="0"
                        min="0"
                        step="1"
                        className="jd-input jd-tabular"
                        style={itemErrors.otherCharges ? { borderColor: 'var(--jd-danger)' } : {}}
                      />
                    </div>
                  </div>

                  {/* Line Total Strip */}
                  <div style={{
                    marginTop: 12,
                    paddingTop: 10,
                    borderTop: '1px solid var(--jd-border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                    fontSize: '12px',
                    color: 'var(--jd-text-secondary)',
                  }}>
                    <div style={{ display: 'flex', gap: 14 }}>
                      <span>Metal: <strong className="jd-tabular" style={{ color: 'var(--jd-text)' }}>{itemVal.itemCalc ? formatPaiseToRupees(itemVal.itemCalc.metalValuePaise) : '—'}</strong></span>
                      <span>Making: <strong className="jd-tabular" style={{ color: 'var(--jd-text)' }}>{itemVal.itemCalc ? formatPaiseToRupees(itemVal.itemCalc.makingChargePaise) : '—'}</strong></span>
                      {(Number(item.stoneCharges) > 0 || Number(item.otherCharges) > 0) && (
                        <span>Addl: <strong className="jd-tabular" style={{ color: 'var(--jd-text)' }}>{itemVal.itemCalc ? formatPaiseToRupees((itemVal.itemCalc.stoneChargesPaise || 0) + (itemVal.itemCalc.otherChargesPaise || 0)) : '—'}</strong></span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>Item Total:</span>
                      <span className="jd-tabular" style={{ fontSize: '14px', fontWeight: 700, color: 'var(--jd-forest)' }}>
                        {itemVal.itemCalc ? formatPaiseToRupees(itemVal.itemCalc.itemTotalPaise) : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={addItem}
              className="jd-btn jd-btn-secondary"
              style={{ width: '100%', padding: '12px', borderStyle: 'dashed' }}
            >
              <Plus size={14} /> Add Another Jewellery Item
            </button>
          </div>

          {/* 3. Discount, Tax & Bill Settings (Expandable / Clean) */}
          <div className="jd-card" style={{ padding: '16px 20px' }}>
            <div
              onClick={() => setShowAdvancedSettings((v) => !v)}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sliders size={14} style={{ color: 'var(--jd-brass)' }} />
                <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--jd-text)' }}>
                  Discount, Taxes &amp; Notes
                </span>
                {(discountType !== 'none' || roundOff || interStateOverride !== null) && (
                  <span className="jd-badge jd-badge-issued">Active Settings</span>
                )}
              </div>
              <button type="button" className="jd-btn jd-btn-ghost jd-btn-icon jd-btn-sm">
                {showAdvancedSettings ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>

            {showAdvancedSettings && (
              <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--jd-border)', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }} className="settings-row-grid">
                  <div>
                    <label className="jd-label">Discount Type</label>
                    <select
                      value={discountType}
                      onChange={(e) => { setDiscountType(e.target.value); setDiscountValue(''); }}
                      className="jd-input jd-select"
                    >
                      <option value="none">No Discount</option>
                      <option value="fixed">Fixed Amount (₹)</option>
                      <option value="percentage">Percentage (%)</option>
                    </select>
                  </div>

                  {discountType !== 'none' && (
                    <div>
                      <label className="jd-label">Discount Value ({discountType === 'fixed' ? '₹' : '%'})</label>
                      <input
                        type="number"
                        value={discountValue}
                        onChange={(e) => setDiscountValue(e.target.value)}
                        placeholder={discountType === 'fixed' ? 'e.g. 500' : 'e.g. 5'}
                        min="0"
                        step={discountType === 'percentage' ? '0.01' : '1'}
                        className="jd-input jd-tabular"
                      />
                    </div>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }} className="settings-toggle-grid">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', background: 'var(--jd-surface-secondary)', borderRadius: 'var(--jd-radius-md)' }}>
                    <div>
                      <div style={{ fontSize: '12.5px', fontWeight: 600 }}>Cash Round-off</div>
                      <div style={{ fontSize: '11px', color: 'var(--jd-text-muted)' }}>Nearest ₹1.00</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRoundOff((v) => !v)}
                      className={`jd-btn jd-btn-sm ${roundOff ? 'jd-btn-primary' : 'jd-btn-secondary'}`}
                    >
                      {roundOff ? 'Enabled' : 'Off'}
                    </button>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', background: 'var(--jd-surface-secondary)', borderRadius: 'var(--jd-radius-md)' }}>
                    <div>
                      <div style={{ fontSize: '12.5px', fontWeight: 600 }}>Tax Type</div>
                      <div style={{ fontSize: '11px', color: 'var(--jd-text-muted)' }}>{isInterState ? 'IGST (3%)' : 'CGST + SGST (3%)'}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInterStateOverride((prev) => (prev === null ? !suggestedInterState : null))}
                      className="jd-btn jd-btn-secondary jd-btn-sm"
                    >
                      {interStateOverride !== null ? 'Custom' : 'Auto'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="jd-label">Bill Notes &amp; Terms</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. 100% BIS Hallmarked 916 gold. Sold under shop warranty."
                    className="jd-input"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Right Column: Sticky Financial Summary ── */}
        <div style={{ position: 'sticky', top: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="jd-card" style={{ padding: '20px', borderTop: '3px solid var(--jd-brass)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <span className="jd-section-heading" style={{ marginBottom: 0, paddingBottom: 0, borderBottom: 'none' }}>
                Financial Summary
              </span>
              <span className="jd-badge jd-badge-draft">3% GST</span>
            </div>

            {status === 'incomplete' ? (
              <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--jd-text-muted)' }}>
                <Gem size={28} style={{ color: 'var(--jd-border)', margin: '0 auto 8px' }} />
                <div style={{ fontSize: '13px', fontWeight: 500 }}>Enter weights and gold rate</div>
                <div style={{ fontSize: '11.5px', marginTop: 2 }}>Real-time statutory totals will appear here</div>
              </div>
            ) : status === 'invalid' ? (
              <div style={{ textAlign: 'center', padding: '24px 16px' }}>
                <AlertCircle size={24} style={{ color: 'var(--jd-warning)', margin: '0 auto 8px' }} />
                <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--jd-text)' }}>Cannot Calculate Bill</div>
                <div style={{ fontSize: '11.5px', color: 'var(--jd-danger)', marginTop: 4 }}>{summaryMessage}</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--jd-text-secondary)' }}>
                  <span>Gross Subtotal</span>
                  <span className="jd-tabular" style={{ fontWeight: 600, color: 'var(--jd-text)' }}>
                    {formatPaiseToRupees(bill.subtotalPaise)}
                  </span>
                </div>

                {bill.discountPaise > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--jd-danger)' }}>
                    <span>Discount</span>
                    <span className="jd-tabular" style={{ fontWeight: 600 }}>
                      −{formatPaiseToRupees(bill.discountPaise)}
                    </span>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--jd-text-secondary)' }}>
                  <span>Taxable Value</span>
                  <span className="jd-tabular" style={{ fontWeight: 600, color: 'var(--jd-text)' }}>
                    {formatPaiseToRupees(bill.taxableAmountPaise)}
                  </span>
                </div>

                <div className="jd-divider" style={{ margin: '4px 0' }} />

                {isInterState ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: 'var(--jd-text-secondary)' }}>
                    <span>IGST @ 3%</span>
                    <span className="jd-tabular">{formatPaiseToRupees(bill.igstPaise)}</span>
                  </div>
                ) : (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: 'var(--jd-text-secondary)' }}>
                      <span>CGST @ 1.5%</span>
                      <span className="jd-tabular">{formatPaiseToRupees(bill.cgstPaise)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: 'var(--jd-text-secondary)' }}>
                      <span>SGST @ 1.5%</span>
                      <span className="jd-tabular">{formatPaiseToRupees(bill.sgstPaise)}</span>
                    </div>
                  </>
                )}

                {roundOff && bill.roundOffPaise !== 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--jd-text-muted)' }}>
                    <span>Round-off</span>
                    <span className="jd-tabular">
                      {bill.roundOffPaise > 0 ? '+' : ''}{formatPaiseToRupees(bill.roundOffPaise)}
                    </span>
                  </div>
                )}

                <div className="jd-divider" style={{ margin: '8px 0' }} />

                {/* Grand Total */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--jd-text)' }}>Final Total</span>
                  <span className="jd-tabular" style={{ fontSize: '24px', fontWeight: 800, color: 'var(--jd-forest)' }}>
                    {formatPaiseToRupees(bill.finalTotalPaise)}
                  </span>
                </div>

                {/* Action Buttons */}
                {currentInvoiceStatus !== 'issued' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '16px' }}>
                    <button
                      type="button"
                      onClick={handleIssueBill}
                      disabled={issuingBill || savingDraft || status !== 'valid' || !clientId}
                      className="jd-btn jd-btn-primary jd-btn-lg"
                      style={{ width: '100%', justifyContent: 'center' }}
                    >
                      {issuingBill ? <Loader2 size={16} className="jd-spinner" /> : <Send size={15} />}
                      <span>Issue Final Invoice</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSaveDraft}
                      disabled={savingDraft || issuingBill || status !== 'valid' || !clientId}
                      className="jd-btn jd-btn-secondary"
                      style={{ width: '100%', justifyContent: 'center' }}
                    >
                      {savingDraft ? <Loader2 size={14} className="jd-spinner" /> : <Save size={14} />}
                      <span>{currentInvoiceId ? 'Update Draft' : 'Save as Draft'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleResetBill}
                      className="jd-btn jd-btn-ghost jd-btn-sm"
                      style={{ width: '100%', justifyContent: 'center', color: 'var(--jd-text-muted)' }}
                    >
                      <RefreshCw size={12} /> Reset Form
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Customer info card preview */}
          {selectedClient && (
            <div className="jd-card" style={{ padding: '14px 16px', fontSize: '12px' }}>
              <div style={{ fontWeight: 600, color: 'var(--jd-text)' }}>{selectedClient.name}</div>
              {selectedClient.phone && <div style={{ color: 'var(--jd-text-muted)', marginTop: 2 }}>📞 {selectedClient.phone}</div>}
              {selectedClient.gstin && <div className="jd-tabular" style={{ color: 'var(--jd-forest)', marginTop: 2, fontWeight: 600 }}>GSTIN: {selectedClient.gstin}</div>}
              {(selectedClient.city || selectedClient.state) && (
                <div style={{ color: 'var(--jd-text-muted)', marginTop: 2 }}>
                  {[selectedClient.city, selectedClient.state].filter(Boolean).join(', ')}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Quick Add Customer Modal */}
      {quickCustomerModalOpen && (
        <div className="jd-modal-backdrop">
          <div className="jd-modal" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <UserPlus size={16} style={{ color: 'var(--jd-forest)' }} />
                <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--jd-text)' }}>Add New Customer</span>
              </div>
              <button
                type="button"
                onClick={() => setQuickCustomerModalOpen(false)}
                className="jd-btn jd-btn-ghost jd-btn-icon jd-btn-sm"
              >
                <X size={16} />
              </button>
            </div>

            {quickCustomerError && (
              <div className="jd-alert jd-alert-error" style={{ marginBottom: 14 }}>
                <AlertCircle size={14} />
                <span>{quickCustomerError}</span>
              </div>
            )}

            <form onSubmit={handleQuickCustomerSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label className="jd-label">Customer Name <span style={{ color: 'var(--jd-danger)' }}>*</span></label>
                <input
                  type="text"
                  required
                  value={quickCustomerData.name}
                  onChange={(e) => setQuickCustomerData({ ...quickCustomerData, name: e.target.value })}
                  placeholder="e.g. Ramesh S. Patel"
                  className="jd-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label className="jd-label">Phone</label>
                  <input
                    type="tel"
                    value={quickCustomerData.phone}
                    onChange={(e) => setQuickCustomerData({ ...quickCustomerData, phone: e.target.value })}
                    placeholder="9876543210"
                    className="jd-input jd-tabular"
                  />
                </div>

                <div>
                  <label className="jd-label">GSTIN (Optional)</label>
                  <input
                    type="text"
                    maxLength={15}
                    value={quickCustomerData.gstin}
                    onChange={(e) => setQuickCustomerData({ ...quickCustomerData, gstin: e.target.value.toUpperCase() })}
                    placeholder="27ABCDE1234F1Z5"
                    className="jd-input jd-tabular"
                    style={{ textTransform: 'uppercase' }}
                  />
                </div>
              </div>

              <div>
                <label className="jd-label">Billing Address</label>
                <input
                  type="text"
                  value={quickCustomerData.address_line1}
                  onChange={(e) => setQuickCustomerData({ ...quickCustomerData, address_line1: e.target.value })}
                  placeholder="Street / Shop / Area"
                  className="jd-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label className="jd-label">City</label>
                  <input
                    type="text"
                    value={quickCustomerData.city}
                    onChange={(e) => setQuickCustomerData({ ...quickCustomerData, city: e.target.value })}
                    placeholder="Mumbai"
                    className="jd-input"
                  />
                </div>

                <div>
                  <label className="jd-label">State</label>
                  <input
                    type="text"
                    value={quickCustomerData.state}
                    onChange={(e) => setQuickCustomerData({ ...quickCustomerData, state: e.target.value })}
                    placeholder="Maharashtra"
                    className="jd-input"
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                <button
                  type="button"
                  onClick={() => setQuickCustomerModalOpen(false)}
                  className="jd-btn jd-btn-secondary jd-btn-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingQuickCustomer}
                  className="jd-btn jd-btn-primary jd-btn-sm"
                >
                  {savingQuickCustomer && <Loader2 size={13} className="jd-spinner" />}
                  <span>Save &amp; Select Customer</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
