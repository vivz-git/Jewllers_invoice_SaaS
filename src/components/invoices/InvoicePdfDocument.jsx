import React from 'react';
import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';
import { formatCurrency } from '../../lib/calculations.js';
import { formatDateDisplay } from '../../lib/dates.js';

const styles = StyleSheet.create({
  page: {
    padding: 36,
    fontSize: 10,
    fontFamily: 'Helvetica',
    color: '#1e293b',
    backgroundColor: '#ffffff',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 28,
  },
  brandTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 4,
  },
  invoiceTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#4f46e5',
    textAlign: 'right',
  },
  invoiceMetaText: {
    fontSize: 9,
    color: '#64748b',
    textAlign: 'right',
    marginTop: 2,
  },
  partySection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  partyBox: {
    width: '46%',
  },
  partyHeading: {
    fontSize: 8,
    fontWeight: 'bold',
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  partyName: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 3,
  },
  partyText: {
    fontSize: 9,
    color: '#475569',
    lineHeight: 1.3,
  },
  table: {
    width: '100%',
    marginBottom: 20,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  tableHeaderCell: {
    fontSize: 8,
    fontWeight: 'bold',
    color: '#475569',
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingVertical: 7,
    paddingHorizontal: 8,
  },
  colDesc: { width: '50%' },
  colQty: { width: '15%', textAlign: 'right' },
  colPrice: { width: '17%', textAlign: 'right' },
  colTotal: { width: '18%', textAlign: 'right' },
  summaryContainer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 8,
  },
  summaryBox: {
    width: '45%',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  summaryLabel: {
    fontSize: 9,
    color: '#64748b',
  },
  summaryValue: {
    fontSize: 9,
    fontWeight: 'medium',
    color: '#0f172a',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 6,
    marginTop: 4,
  },
  totalLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  totalValue: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#4f46e5',
  },
  notesSection: {
    marginTop: 24,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  notesTitle: {
    fontSize: 8,
    fontWeight: 'bold',
    color: '#94a3b8',
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  notesText: {
    fontSize: 8,
    color: '#64748b',
    lineHeight: 1.4,
  },
  footerText: {
    position: 'absolute',
    bottom: 24,
    left: 36,
    right: 36,
    textAlign: 'center',
    fontSize: 8,
    color: '#94a3b8',
  },
});

export default function InvoicePdfDocument({ invoice }) {
  const seller = invoice.seller_snapshot || {};
  const client = invoice.client_snapshot || {};
  const items = invoice.line_items || [];
  const currency = invoice.currency || 'USD';

  return (
    <Document title={`Invoice ${invoice.invoice_number}`}>
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.brandTitle}>{seller.business_name || 'Business Name'}</Text>
            {seller.contact_email && <Text style={styles.partyText}>{seller.contact_email}</Text>}
            {seller.contact_phone && <Text style={styles.partyText}>{seller.contact_phone}</Text>}
          </View>
          <View>
            <Text style={styles.invoiceTitle}>INVOICE</Text>
            <Text style={styles.invoiceMetaText}>Invoice #: {invoice.invoice_number}</Text>
            <Text style={styles.invoiceMetaText}>Issue Date: {formatDateDisplay(invoice.issue_date)}</Text>
            <Text style={styles.invoiceMetaText}>Due Date: {formatDateDisplay(invoice.due_date)}</Text>
            <Text style={styles.invoiceMetaText}>Status: {(invoice.status || 'draft').toUpperCase()}</Text>
          </View>
        </View>

        {/* Addresses */}
        <View style={styles.partySection}>
          <View style={styles.partyBox}>
            <Text style={styles.partyHeading}>From</Text>
            <Text style={styles.partyName}>{seller.business_name || 'Business'}</Text>
            {seller.address_line1 && <Text style={styles.partyText}>{seller.address_line1}</Text>}
            {seller.city && (
              <Text style={styles.partyText}>
                {[seller.city, seller.state, seller.postal_code].filter(Boolean).join(', ')}
              </Text>
            )}
            {seller.country && <Text style={styles.partyText}>{seller.country}</Text>}
          </View>

          <View style={styles.partyBox}>
            <Text style={styles.partyHeading}>Billed To</Text>
            <Text style={styles.partyName}>{client.name || 'Client'}</Text>
            {client.email && <Text style={styles.partyText}>{client.email}</Text>}
            {client.phone && <Text style={styles.partyText}>{client.phone}</Text>}
            {client.address_line1 && <Text style={styles.partyText}>{client.address_line1}</Text>}
            {client.city && (
              <Text style={styles.partyText}>
                {[client.city, client.state, client.postal_code].filter(Boolean).join(', ')}
              </Text>
            )}
            {client.country && <Text style={styles.partyText}>{client.country}</Text>}
          </View>
        </View>

        {/* Line Items Table */}
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.tableHeaderCell, styles.colDesc]}>Description</Text>
            <Text style={[styles.tableHeaderCell, styles.colQty]}>Qty</Text>
            <Text style={[styles.tableHeaderCell, styles.colPrice]}>Unit Price</Text>
            <Text style={[styles.tableHeaderCell, styles.colTotal]}>Amount</Text>
          </View>

          {items.map((item, index) => (
            <View key={item.id || index} style={styles.tableRow}>
              <Text style={styles.colDesc}>{item.description}</Text>
              <Text style={styles.colQty}>{item.quantity}</Text>
              <Text style={styles.colPrice}>{formatCurrency(item.unit_price, currency)}</Text>
              <Text style={styles.colTotal}>{formatCurrency(item.line_total, currency)}</Text>
            </View>
          ))}
        </View>

        {/* Totals Summary */}
        <View style={styles.summaryContainer}>
          <View style={styles.summaryBox}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Subtotal</Text>
              <Text style={styles.summaryValue}>{formatCurrency(invoice.subtotal, currency)}</Text>
            </View>

            {invoice.discount_amount > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>
                  Discount {invoice.discount_type === 'percentage' ? `(${invoice.discount_value / 100}%)` : ''}
                </Text>
                <Text style={styles.summaryValue}>-{formatCurrency(invoice.discount_amount, currency)}</Text>
              </View>
            )}

            {invoice.tax_amount > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Tax ({invoice.tax_rate}%)</Text>
                <Text style={styles.summaryValue}>{formatCurrency(invoice.tax_amount, currency)}</Text>
              </View>
            )}

            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total Due</Text>
              <Text style={styles.totalValue}>{formatCurrency(invoice.total, currency)}</Text>
            </View>
          </View>
        </View>

        {/* Notes */}
        {invoice.notes && (
          <View style={styles.notesSection}>
            <Text style={styles.notesTitle}>Notes / Terms</Text>
            <Text style={styles.notesText}>{invoice.notes}</Text>
          </View>
        )}

        {/* Footer */}
        <Text style={styles.footerText}>
          Thank you for your business! &bull; InvoiceDesk
        </Text>
      </Page>
    </Document>
  );
}

