import React from 'react';
import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';
import { formatGrams } from '../../lib/jewelleryCalculations.js';

// Format paise to Indian Rupees display in PDF (using Rs. prefix for 100% font compatibility in Helvetica)
function formatPdfRupees(paise) {
  if (paise === null || paise === undefined) return 'Rs. 0.00';
  const rupees = paise / 100;
  const parts = Math.abs(rupees).toFixed(2).split('.');
  let intPart = parts[0];
  const decPart = parts[1];

  // Indian number formatting: last 3 digits, then groups of 2 digits
  let lastThree = intPart.substring(intPart.length - 3);
  const otherNumbers = intPart.substring(0, intPart.length - 3);
  if (otherNumbers !== '') {
    lastThree = ',' + lastThree;
  }
  const formattedInt = otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + lastThree;

  const sign = rupees < 0 ? '-' : '';
  return `${sign}Rs. ${formattedInt}.${decPart}`;
}

function formatDateStr(dateStr) {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 28,
    paddingBottom: 36,
    paddingHorizontal: 32,
    fontSize: 8.5,
    fontFamily: 'Helvetica',
    color: '#0f172a',
    backgroundColor: '#ffffff',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1.5,
    borderBottomColor: '#d97706',
    paddingBottom: 12,
    marginBottom: 14,
  },
  shopName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#78350f',
    marginBottom: 3,
  },
  shopMeta: {
    fontSize: 8,
    color: '#475569',
    lineHeight: 1.3,
  },
  shopGstinBadge: {
    marginTop: 3,
    fontSize: 8,
    fontWeight: 'bold',
    color: '#b45309',
  },
  docTitleBox: {
    alignItems: 'flex-end',
  },
  docTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#b45309',
  },
  draftBadge: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#dc2626',
    backgroundColor: '#fef2f2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 2,
    borderRadius: 3,
  },
  invoiceMetaText: {
    fontSize: 8,
    color: '#475569',
    marginTop: 2,
  },
  partiesGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
    backgroundColor: '#fffbeb',
    borderRadius: 4,
    padding: 8,
    borderWidth: 0.5,
    borderColor: '#fde68a',
  },
  partyBox: {
    width: '48%',
  },
  partySectionLabel: {
    fontSize: 7.5,
    fontWeight: 'bold',
    color: '#92400e',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  partyName: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 2,
  },
  partyLine: {
    fontSize: 8,
    color: '#334155',
    lineHeight: 1.3,
  },
  table: {
    width: '100%',
    marginBottom: 10,
    borderWidth: 0.5,
    borderColor: '#e2e8f0',
    borderRadius: 3,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#cbd5e1',
    paddingVertical: 5,
    paddingHorizontal: 4,
  },
  th: {
    fontSize: 7,
    fontWeight: 'bold',
    color: '#334155',
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: '#f1f5f9',
    paddingVertical: 4.5,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  colNum: { width: '4%', textAlign: 'center' },
  colDesc: { width: '22%' },
  colPurity: { width: '7%', textAlign: 'center' },
  colHsn: { width: '7%', textAlign: 'center' },
  colGross: { width: '9%', textAlign: 'right' },
  colStone: { width: '8%', textAlign: 'right' },
  colNet: { width: '9%', textAlign: 'right' },
  colRate: { width: '10%', textAlign: 'right' },
  colMaking: { width: '11%', textAlign: 'right' },
  colTotal: { width: '13%', textAlign: 'right' },

  summaryContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginTop: 4,
  },
  leftNoteBox: {
    width: '46%',
  },
  noteLabel: {
    fontSize: 7.5,
    fontWeight: 'bold',
    color: '#475569',
    marginBottom: 2,
  },
  noteText: {
    fontSize: 7.5,
    color: '#64748b',
    lineHeight: 1.3,
  },
  termsBox: {
    marginTop: 8,
    padding: 6,
    backgroundColor: '#f8fafc',
    borderRadius: 3,
    borderWidth: 0.5,
    borderColor: '#e2e8f0',
  },
  termsTitle: {
    fontSize: 7,
    fontWeight: 'bold',
    color: '#475569',
    marginBottom: 2,
  },
  termsItem: {
    fontSize: 6.5,
    color: '#64748b',
    lineHeight: 1.25,
  },

  summaryBox: {
    width: '50%',
    borderWidth: 0.5,
    borderColor: '#e2e8f0',
    borderRadius: 3,
    padding: 6,
    backgroundColor: '#ffffff',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  summaryLabel: {
    fontSize: 8,
    color: '#475569',
  },
  summaryValue: {
    fontSize: 8,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  divider: {
    borderBottomWidth: 0.5,
    borderBottomColor: '#e2e8f0',
    marginVertical: 2,
  },
  grandTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
    backgroundColor: '#fffbeb',
    paddingHorizontal: 4,
    borderRadius: 2,
    marginTop: 2,
  },
  grandTotalLabel: {
    fontSize: 9.5,
    fontWeight: 'bold',
    color: '#78350f',
  },
  grandTotalValue: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#b45309',
  },

  paymentBox: {
    marginTop: 4,
    paddingTop: 4,
    borderTopWidth: 0.5,
    borderTopColor: '#e2e8f0',
  },
  paidLabel: {
    fontSize: 8,
    color: '#15803d',
    fontWeight: 'bold',
  },
  paidValue: {
    fontSize: 8,
    color: '#15803d',
    fontWeight: 'bold',
  },
  balLabel: {
    fontSize: 8.5,
    color: '#b91c1c',
    fontWeight: 'bold',
  },
  balValue: {
    fontSize: 8.5,
    color: '#b91c1c',
    fontWeight: 'bold',
  },

  signArea: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 24,
    paddingTop: 12,
  },
  signBlock: {
    width: '40%',
    textAlign: 'center',
    alignItems: 'center',
  },
  signLine: {
    width: '100%',
    borderTopWidth: 1,
    borderTopColor: '#94a3b8',
    marginBottom: 4,
  },
  signText: {
    fontSize: 7.5,
    color: '#475569',
    textAlign: 'center',
  },
  signShop: {
    fontSize: 8,
    fontWeight: 'bold',
    color: '#0f172a',
    textAlign: 'center',
    marginTop: 1,
  },
});

export default function JewelleryInvoicePdfDocument({ invoice }) {
  const seller = invoice.seller_snapshot || {};
  const client = invoice.client_snapshot || invoice.client || {};
  const items = invoice.items || invoice.jewellery_invoice_items || [];
  const isDraft = invoice.status === 'draft';
  const isInterState = Boolean(invoice.is_inter_state);

  const amountPaidPaise = invoice.amount_paid_paise || 0;
  const balancePaise = Math.max(0, (invoice.final_total_paise || 0) - amountPaidPaise);

  return (
    <Document title={`Invoice ${invoice.invoice_number}`}>
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <View style={styles.header}>
          <View style={{ maxWidth: '60%' }}>
            <Text style={styles.shopName}>{seller.business_name || 'Jewellery Shop'}</Text>
            {seller.address_line1 && <Text style={styles.shopMeta}>{seller.address_line1}</Text>}
            {(seller.city || seller.state || seller.postal_code) && (
              <Text style={styles.shopMeta}>
                {[seller.city, seller.state, seller.postal_code].filter(Boolean).join(', ')}
                {seller.state_code ? ` (State Code: ${seller.state_code})` : ''}
              </Text>
            )}
            {seller.contact_phone && (
              <Text style={styles.shopMeta}>Phone: {seller.contact_phone}</Text>
            )}
            {seller.contact_email && (
              <Text style={styles.shopMeta}>Email: {seller.contact_email}</Text>
            )}
            {seller.gstin && (
              <Text style={styles.shopGstinBadge}>GSTIN: {seller.gstin}</Text>
            )}
            {seller.pan && !seller.gstin && (
              <Text style={styles.shopMeta}>PAN: {seller.pan}</Text>
            )}
          </View>

          <View style={styles.docTitleBox}>
            <Text style={styles.docTitle}>
              {isDraft ? 'DRAFT BILL' : 'TAX INVOICE'}
            </Text>
            {isDraft && (
              <Text style={styles.draftBadge}>PROVISIONAL — NOT A TAX INVOICE</Text>
            )}
            <Text style={[styles.invoiceMetaText, { fontWeight: 'bold', color: '#0f172a' }]}>
              {isDraft ? 'Draft Ref:' : 'Invoice No:'} {invoice.invoice_number}
            </Text>
            <Text style={styles.invoiceMetaText}>
              Date: {formatDateStr(invoice.issue_date)}
            </Text>
            {invoice.payment_status && !isDraft && (
              <Text style={[styles.invoiceMetaText, { textTransform: 'uppercase', fontWeight: 'bold' }]}>
                Payment: {invoice.payment_status.replace('_', ' ')}
              </Text>
            )}
          </View>
        </View>

        {/* Customer & Place of Supply Grid */}
        <View style={styles.partiesGrid}>
          <View style={styles.partyBox}>
            <Text style={styles.partySectionLabel}>Customer Details (Billed To)</Text>
            <Text style={styles.partyName}>{client.name || 'Walk-in Customer'}</Text>
            {client.phone && <Text style={styles.partyLine}>Phone: {client.phone}</Text>}
            {client.gstin && (
              <Text style={[styles.partyLine, { fontWeight: 'bold', color: '#b45309' }]}>
                GSTIN: {client.gstin}
              </Text>
            )}
            {client.address_line1 && <Text style={styles.partyLine}>{client.address_line1}</Text>}
            {(client.city || client.state || client.postal_code) && (
              <Text style={styles.partyLine}>
                {[client.city, client.state, client.postal_code].filter(Boolean).join(', ')}
              </Text>
            )}
          </View>

          <View style={styles.partyBox}>
            <Text style={styles.partySectionLabel}>Supply & Tax Details</Text>
            <Text style={styles.partyLine}>
              Place of Supply: {client.state || seller.state || 'Intra-State'}
            </Text>
            <Text style={styles.partyLine}>
              Tax Type: {isInterState ? 'Inter-State (IGST 3%)' : 'Intra-State (CGST 1.5% + SGST 1.5%)'}
            </Text>
            <Text style={styles.partyLine}>
              Currency: INR (Indian Rupees)
            </Text>
          </View>
        </View>

        {/* Line Items Table */}
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.th, styles.colNum]}>#</Text>
            <Text style={[styles.th, styles.colDesc]}>Description</Text>
            <Text style={[styles.th, styles.colPurity]}>Purity</Text>
            <Text style={[styles.th, styles.colHsn]}>HSN</Text>
            <Text style={[styles.th, styles.colGross]}>Gross (g)</Text>
            <Text style={[styles.th, styles.colStone]}>Stn (g)</Text>
            <Text style={[styles.th, styles.colNet]}>Net (g)</Text>
            <Text style={[styles.th, styles.colRate]}>Rate/g</Text>
            <Text style={[styles.th, styles.colMaking]}>Making</Text>
            <Text style={[styles.th, styles.colTotal]}>Total</Text>
          </View>

          {items.map((it, idx) => {
            const grossG = formatGrams(it.gross_weight_mg);
            const stoneG = formatGrams(it.stone_weight_mg || 0);
            const netG = formatGrams(it.net_weight_mg);
            const rateRupees = (it.gold_rate_paise_per_gram || 0) / 100;
            const makingTotalPaise = it.making_charge_paise || 0;

            return (
              <View key={it.id || idx} style={styles.tableRow}>
                <Text style={styles.colNum}>{idx + 1}</Text>
                <Text style={styles.colDesc}>{it.description || `Gold Jewellery (${it.purity || '22K'})`}</Text>
                <Text style={styles.colPurity}>{it.purity || '22K'}</Text>
                <Text style={styles.colHsn}>{it.hsn_code || '7113'}</Text>
                <Text style={styles.colGross}>{grossG}</Text>
                <Text style={styles.colStone}>{stoneG}</Text>
                <Text style={styles.colNet}>{netG}</Text>
                <Text style={styles.colRate}>{rateRupees.toFixed(0)}</Text>
                <Text style={styles.colMaking}>{formatPdfRupees(makingTotalPaise).replace('Rs. ', '')}</Text>
                <Text style={[styles.colTotal, { fontWeight: 'bold' }]}>
                  {formatPdfRupees(it.item_total_paise).replace('Rs. ', '')}
                </Text>
              </View>
            );
          })}
        </View>

        {/* Totals & Notes Section */}
        <View style={styles.summaryContainer}>
          <View style={styles.leftNoteBox}>
            {invoice.notes ? (
              <View style={{ marginBottom: 6 }}>
                <Text style={styles.noteLabel}>Notes:</Text>
                <Text style={styles.noteText}>{invoice.notes}</Text>
              </View>
            ) : null}

            <View style={styles.termsBox}>
              <Text style={styles.termsTitle}>Declaration & Terms:</Text>
              <Text style={styles.termsItem}>• We declare that this invoice shows the actual price of goods described.</Text>
              <Text style={styles.termsItem}>• Gold purity is certified as stated in accordance with hallmark standards.</Text>
              <Text style={styles.termsItem}>• Subject to local shop jurisdiction.</Text>
            </View>
          </View>

          <View style={styles.summaryBox}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Subtotal</Text>
              <Text style={styles.summaryValue}>{formatPdfRupees(invoice.subtotal_paise)}</Text>
            </View>

            {invoice.discount_paise > 0 && (
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: '#dc2626' }]}>
                  Discount {invoice.discount_type === 'percentage' ? `(${invoice.discount_value / 100}%)` : ''}
                </Text>
                <Text style={[styles.summaryValue, { color: '#dc2626' }]}>
                  -{formatPdfRupees(invoice.discount_paise)}
                </Text>
              </View>
            )}

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Taxable Value</Text>
              <Text style={styles.summaryValue}>{formatPdfRupees(invoice.taxable_amount_paise)}</Text>
            </View>

            <View style={styles.divider} />

            {isInterState ? (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>IGST @ {invoice.igst_rate_percent || 3}%</Text>
                <Text style={styles.summaryValue}>{formatPdfRupees(invoice.igst_paise)}</Text>
              </View>
            ) : (
              <>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>CGST @ {invoice.cgst_rate_percent || 1.5}%</Text>
                  <Text style={styles.summaryValue}>{formatPdfRupees(invoice.cgst_paise)}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>SGST @ {invoice.sgst_rate_percent || 1.5}%</Text>
                  <Text style={styles.summaryValue}>{formatPdfRupees(invoice.sgst_paise)}</Text>
                </View>
              </>
            )}

            {invoice.enable_round_off && invoice.round_off_paise !== 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Round-off</Text>
                <Text style={styles.summaryValue}>
                  {invoice.round_off_paise > 0 ? '+' : ''}{formatPdfRupees(invoice.round_off_paise)}
                </Text>
              </View>
            )}

            <View style={styles.grandTotalRow}>
              <Text style={styles.grandTotalLabel}>Final Amount</Text>
              <Text style={styles.grandTotalValue}>{formatPdfRupees(invoice.final_total_paise)}</Text>
            </View>

            {/* Payments breakdown */}
            {!isDraft && (
              <View style={styles.paymentBox}>
                <View style={styles.summaryRow}>
                  <Text style={styles.paidLabel}>Amount Paid</Text>
                  <Text style={styles.paidValue}>{formatPdfRupees(amountPaidPaise)}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.balLabel}>Balance Due</Text>
                  <Text style={styles.balValue}>{formatPdfRupees(balancePaise)}</Text>
                </View>
              </View>
            )}
          </View>
        </View>

        {/* Signatures */}
        <View style={styles.signArea}>
          <View style={styles.signBlock}>
            <View style={styles.signLine} />
            <Text style={styles.signText}>Customer Signature</Text>
          </View>
          <View style={styles.signBlock}>
            <View style={styles.signLine} />
            <Text style={styles.signText}>Authorized Signatory</Text>
            <Text style={styles.signShop}>
              {seller.authorized_signatory || seller.business_name || 'For Shop'}
            </Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}
