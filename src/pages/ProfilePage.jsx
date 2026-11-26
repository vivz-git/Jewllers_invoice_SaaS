import React, { useState, useEffect } from 'react';
import { useProfile } from '../hooks/useProfile.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { CURRENCY_DECIMALS } from '../lib/calculations.js';
import { Building2, Save, Loader2, CheckCircle2, AlertCircle, Info } from 'lucide-react';

const COMMON_CURRENCIES = [
  { code: 'INR', name: 'Indian Rupee (₹)' },
  { code: 'USD', name: 'US Dollar ($)' },
  { code: 'EUR', name: 'Euro (€)' },
  { code: 'GBP', name: 'British Pound (£)' },
  { code: 'CAD', name: 'Canadian Dollar ($)' },
  { code: 'AUD', name: 'Australian Dollar ($)' },
  { code: 'JPY', name: 'Japanese Yen (¥)' },
  { code: 'BHD', name: 'Bahraini Dinar' },
];

export default function ProfilePage() {
  const { profile, loading, saving, error, saveProfile } = useProfile();
  const { user } = useAuth();

  const [formData, setFormData] = useState({
    business_name: '',
    contact_email: '',
    contact_phone: '',
    address_line1: '',
    address_line2: '',
    city: '',
    state: '',
    postal_code: '',
    country: '',
    default_currency: 'INR',
    default_tax_rate: '0.00',
    invoice_prefix: 'INV',
    jewellery_invoice_prefix: 'JWL',
    gstin: '',
    state_code: '',
    is_gst_registered: true,
    pan: '',
    authorized_signatory: '',
  });

  const [statusMessage, setStatusMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    if (profile) {
      setFormData({
        business_name: profile.business_name || '',
        contact_email: profile.contact_email || user?.email || '',
        contact_phone: profile.contact_phone || '',
        address_line1: profile.address_line1 || '',
        address_line2: profile.address_line2 || '',
        city: profile.city || '',
        state: profile.state || '',
        postal_code: profile.postal_code || '',
        country: profile.country || '',
        default_currency: profile.default_currency || 'INR',
        default_tax_rate: profile.default_tax_rate !== undefined ? String(profile.default_tax_rate) : '0.00',
        invoice_prefix: profile.invoice_prefix || 'INV',
        jewellery_invoice_prefix: profile.jewellery_invoice_prefix || 'JWL',
        gstin: profile.gstin || '',
        state_code: profile.state_code || '',
        is_gst_registered: profile.is_gst_registered !== undefined ? Boolean(profile.is_gst_registered) : true,
        pan: profile.pan || '',
        authorized_signatory: profile.authorized_signatory || '',
      });
    } else if (user?.email) {
      setFormData((prev) => ({
        ...prev,
        contact_email: prev.contact_email || user.email,
      }));
    }
  }, [profile, user]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatusMessage({ type: '', text: '' });

    if (!formData.business_name.trim()) {
      setStatusMessage({ type: 'error', text: 'Business Name is required.' });
      return;
    }

    try {
      await saveProfile(formData);
      setStatusMessage({ type: 'success', text: 'Business profile saved successfully!' });
    } catch (err) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to save business profile.' });
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '64px 16px' }}>
        <Loader2 size={28} style={{ color: 'var(--jd-brass)', animation: 'jd-spin 0.7s linear infinite', marginBottom: 10 }} />
        <p style={{ fontSize: '13px', color: 'var(--jd-text-secondary)' }}>Loading business profile…</p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '840px', margin: '0 auto' }}>

      {/* Header */}
      <div>
        <h1 className="jd-page-heading">Business Profile</h1>
        <p style={{ fontSize: '12.5px', color: 'var(--jd-text-muted)', marginTop: 3 }}>
          Configure showroom branding, GSTIN, invoice prefixes, and statutory signatory.
        </p>
      </div>

      {/* Snapshot Note Banner */}
      <div className="jd-alert jd-alert-info">
        <Info size={15} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong style={{ fontWeight: 600 }}>Historical Integrity Protection:</strong> Updates saved here apply to new bills. Issued statutory tax invoices freeze and retain their original historical business snapshots.
        </div>
      </div>

      {/* Status Messages */}
      {statusMessage.text && (
        <div className={`jd-alert jd-alert-${statusMessage.type === 'success' ? 'success' : 'error'}`} style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {statusMessage.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
            <span>{statusMessage.text}</span>
          </div>
          <button type="button" onClick={() => setStatusMessage({ type: '', text: '' })} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Profile Form */}
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

        {/* 1. Business Identity & Contact */}
        <div className="jd-card" style={{ padding: '24px' }}>
          <span className="jd-section-heading">Business Identity &amp; Contact</span>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: 14 }}>
            <div style={{ gridColumn: 'span 2' }}>
              <label className="jd-label">Showroom / Business Name <span style={{ color: 'var(--jd-danger)' }}>*</span></label>
              <input
                type="text"
                name="business_name"
                required
                value={formData.business_name}
                onChange={handleChange}
                placeholder="e.g. Tanishq Jewellers / Verma Sons Jewellers"
                className="jd-input"
              />
            </div>

            <div>
              <label className="jd-label">Contact Email</label>
              <input
                type="email"
                name="contact_email"
                value={formData.contact_email}
                onChange={handleChange}
                placeholder="billing@jewellers.com"
                className="jd-input"
              />
            </div>

            <div>
              <label className="jd-label">Contact Phone</label>
              <input
                type="tel"
                name="contact_phone"
                value={formData.contact_phone}
                onChange={handleChange}
                placeholder="+91 98765 43210"
                className="jd-input jd-tabular"
              />
            </div>
          </div>
        </div>

        {/* 2. Showroom Address & Location */}
        <div className="jd-card" style={{ padding: '24px' }}>
          <span className="jd-section-heading">Showroom Address &amp; State</span>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label className="jd-label">Street / Shop Address</label>
              <input
                type="text"
                name="address_line1"
                value={formData.address_line1}
                onChange={handleChange}
                placeholder="Shop 12, Zaveri Bazaar / Gold Souk"
                className="jd-input"
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px' }} className="address-quad-grid">
              <div>
                <label className="jd-label">City</label>
                <input
                  type="text"
                  name="city"
                  value={formData.city}
                  onChange={handleChange}
                  placeholder="Mumbai"
                  className="jd-input"
                />
              </div>

              <div>
                <label className="jd-label">State</label>
                <input
                  type="text"
                  name="state"
                  value={formData.state}
                  onChange={handleChange}
                  placeholder="Maharashtra"
                  className="jd-input"
                />
              </div>

              <div>
                <label className="jd-label">Postal PIN</label>
                <input
                  type="text"
                  name="postal_code"
                  value={formData.postal_code}
                  onChange={handleChange}
                  placeholder="400002"
                  className="jd-input jd-tabular"
                />
              </div>

              <div>
                <label className="jd-label">Country</label>
                <input
                  type="text"
                  name="country"
                  value={formData.country}
                  onChange={handleChange}
                  placeholder="India"
                  className="jd-input"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 3. GST, Statutory & Jewellery Compliance */}
        <div className="jd-card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <span className="jd-section-heading" style={{ marginBottom: 0, paddingBottom: 0, borderBottom: 'none' }}>
              GST &amp; Statutory Jewellery Compliance
            </span>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '12px', fontWeight: 600, color: 'var(--jd-text)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                name="is_gst_registered"
                checked={formData.is_gst_registered}
                onChange={(e) => setFormData((prev) => ({ ...prev, is_gst_registered: e.target.checked }))}
              />
              <span>GST Registered</span>
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '14px', marginBottom: 14 }}>
            <div>
              <label className="jd-label">GSTIN {formData.is_gst_registered && <span style={{ color: 'var(--jd-danger)' }}>*</span>}</label>
              <input
                type="text"
                name="gstin"
                maxLength={15}
                value={formData.gstin}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setFormData((prev) => {
                    const stCode = val.length >= 2 && /^\d{2}/.test(val) ? val.substring(0, 2) : prev.state_code;
                    return { ...prev, gstin: val, state_code: stCode };
                  });
                }}
                placeholder="27ABCDE1234F1Z5"
                className="jd-input jd-tabular"
                style={{ textTransform: 'uppercase' }}
              />
              <div style={{ fontSize: '11px', color: 'var(--jd-text-muted)', marginTop: 2 }}>15-character statutory GSTIN</div>
            </div>

            <div>
              <label className="jd-label">State Code (2 Digits)</label>
              <input
                type="text"
                name="state_code"
                maxLength={2}
                value={formData.state_code}
                onChange={handleChange}
                placeholder="27"
                className="jd-input jd-tabular"
              />
              <div style={{ fontSize: '11px', color: 'var(--jd-text-muted)', marginTop: 2 }}>e.g. 27 (MH), 07 (DL), 29 (KA)</div>
            </div>

            <div>
              <label className="jd-label">PAN</label>
              <input
                type="text"
                name="pan"
                maxLength={10}
                value={formData.pan}
                onChange={(e) => setFormData((prev) => ({ ...prev, pan: e.target.value.toUpperCase() }))}
                placeholder="ABCDE1234F"
                className="jd-input jd-tabular"
                style={{ textTransform: 'uppercase' }}
              />
              <div style={{ fontSize: '11px', color: 'var(--jd-text-muted)', marginTop: 2 }}>Permanent Account Number</div>
            </div>

            <div style={{ gridColumn: 'span 2' }}>
              <label className="jd-label">Authorized Signatory / Proprietor Name</label>
              <input
                type="text"
                name="authorized_signatory"
                value={formData.authorized_signatory}
                onChange={handleChange}
                placeholder="e.g. Rajesh S. Verma (Proprietor)"
                className="jd-input"
              />
              <div style={{ fontSize: '11px', color: 'var(--jd-text-muted)', marginTop: 2 }}>Appears on bill printouts and PDF statutory signatures</div>
            </div>

            <div>
              <label className="jd-label">Jewellery Bill Prefix</label>
              <input
                type="text"
                name="jewellery_invoice_prefix"
                maxLength={5}
                value={formData.jewellery_invoice_prefix}
                onChange={(e) => setFormData((prev) => ({ ...prev, jewellery_invoice_prefix: e.target.value.toUpperCase() }))}
                placeholder="JWL"
                className="jd-input jd-tabular"
                style={{ textTransform: 'uppercase' }}
              />
              <div style={{ fontSize: '11px', color: 'var(--jd-text-muted)', marginTop: 2 }}>
                e.g. {formData.jewellery_invoice_prefix || 'JWL'}/26-27/0001
              </div>
            </div>
          </div>
        </div>

        {/* 4. Generic Defaults */}
        <div className="jd-card" style={{ padding: '24px' }}>
          <span className="jd-section-heading">Generic Defaults</span>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '14px' }}>
            <div>
              <label className="jd-label">Default Currency</label>
              <select
                name="default_currency"
                value={formData.default_currency}
                onChange={handleChange}
                className="jd-input jd-select"
              >
                {COMMON_CURRENCIES.map((curr) => (
                  <option key={curr.code} value={curr.code}>
                    {curr.code} - {curr.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="jd-label">Default Generic Tax (%)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                name="default_tax_rate"
                value={formData.default_tax_rate}
                onChange={handleChange}
                placeholder="0.00"
                className="jd-input jd-tabular"
              />
            </div>

            <div>
              <label className="jd-label">Generic Prefix</label>
              <input
                type="text"
                name="invoice_prefix"
                value={formData.invoice_prefix}
                onChange={handleChange}
                placeholder="INV"
                className="jd-input jd-tabular"
                style={{ textTransform: 'uppercase' }}
              />
            </div>
          </div>
        </div>

        {/* Save Button */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
          <button
            type="submit"
            disabled={saving}
            className="jd-btn jd-btn-primary jd-btn-lg"
          >
            {saving ? (
              <>
                <Loader2 size={16} className="jd-spinner" />
                <span>Saving Profile…</span>
              </>
            ) : (
              <>
                <Save size={16} />
                <span>Save Business Profile</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
