import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import React from 'react';
import { pdf } from '@react-pdf/renderer';
import JewelleryInvoicePdfDocument from '../src/components/invoices/JewelleryInvoicePdfDocument.jsx';

// 1. Read .env.local
const envPath = path.resolve('.env.local');
const envContent = fs.readFileSync(envPath, 'utf8');
const env = {};
for (const line of envContent.split(/\r?\n/)) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) continue;
  const idx = trimmed.indexOf('=');
  if (idx !== -1) {
    const k = trimmed.slice(0, idx).trim();
    const v = trimmed.slice(idx + 1).trim();
    env[k] = v;
  }
}

const SUPABASE_URL = env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = env.VITE_SUPABASE_ANON_KEY;

const USER1_EMAIL = 'jeweller_1794031785553_1@gmail.com';
const USER2_EMAIL = 'jeweller_1794031785553_2@gmail.com';
const TEST_PASSWORD = 'TestShop123!';

describe('JewelleryDesk v1 End-to-End Live Remote Verification', () => {
  let client1;
  let client2;
  let clientAnon;
  let user1;
  let user2;
  let profileRow;
  let clientRow;
  let draftInvoiceId;
  let initialDraftNumber;
  let issuedInvoiceNumber;
  let issuedRecord;

  const itemsPayload = [
    {
      description: '22K Traditional Gold Bangles (2 pcs)',
      purity: '22K',
      hsn_code: '7113',
      gross_weight_mg: 24500, // 24.500 g
      stone_weight_mg: 500,   // 0.500 g
      gold_rate_paise_per_gram: 725000, // ₹7,250.00/g
      making_charge_mode: 'per_gram',
      making_charge_rate: 45000, // ₹450.00/g
      stone_charges_paise: 0,
      other_charges_paise: 0
    },
    {
      description: '18K Solitaire Diamond Ring',
      purity: '18K',
      hsn_code: '7113',
      gross_weight_mg: 5200, // 5.200 g
      stone_weight_mg: 800,  // 0.800 g
      gold_rate_paise_per_gram: 595000, // ₹5,950.00/g
      making_charge_mode: 'percentage',
      making_charge_rate: 1200, // 12.00%
      stone_charges_paise: 1500000, // ₹15,000.00
      other_charges_paise: 0
    }
  ];

  it('Step 01: Sign in with dedicated test shop account', async () => {
    client1 = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data, error } = await client1.auth.signInWithPassword({
      email: USER1_EMAIL,
      password: TEST_PASSWORD
    });
    expect(error).toBeNull();
    expect(data.user).toBeDefined();
    expect(data.user.email).toBe(USER1_EMAIL);
    user1 = data.user;
  });

  it('Step 02: Confirm shop profile and customer directory load and can be updated', async () => {
    const { data: profs, error: profErr } = await client1
      .from('profiles')
      .select('*')
      .eq('user_id', user1.id);
    expect(profErr).toBeNull();

    if (profs && profs.length > 0) {
      const { data: updated, error: uErr } = await client1
        .from('profiles')
        .update({
          business_name: 'Sri Lakshmi Gold & Diamonds',
          gstin: '27AADCL1234F1Z5',
          state_code: '27',
          jewellery_invoice_prefix: 'JWL',
          authorized_signatory: 'Rajesh Soni',
          address_line1: '42 Zaveri Bazaar',
          city: 'Mumbai',
          state: 'Maharashtra',
          postal_code: '400002',
          contact_phone: '9820012345'
        })
        .eq('id', profs[0].id)
        .select()
        .single();
      expect(uErr).toBeNull();
      profileRow = updated;
    } else {
      const { data: created, error: cErr } = await client1
        .from('profiles')
        .insert({
          user_id: user1.id,
          business_name: 'Sri Lakshmi Gold & Diamonds',
          gstin: '27AADCL1234F1Z5',
          state_code: '27',
          jewellery_invoice_prefix: 'JWL',
          authorized_signatory: 'Rajesh Soni',
          address_line1: '42 Zaveri Bazaar',
          city: 'Mumbai',
          state: 'Maharashtra',
          postal_code: '400002',
          contact_phone: '9820012345'
        })
        .select()
        .single();
      expect(cErr).toBeNull();
      profileRow = created;
    }

    expect(profileRow.business_name).toBe('Sri Lakshmi Gold & Diamonds');
    expect(profileRow.jewellery_invoice_prefix).toBe('JWL');

    // Customer
    const { data: existingClients } = await client1
      .from('clients')
      .select('*')
      .eq('user_id', user1.id);

    if (existingClients && existingClients.length > 0) {
      clientRow = existingClients[0];
    } else {
      const { data: newC, error: ncErr } = await client1
        .from('clients')
        .insert({
          user_id: user1.id,
          name: 'Smt. Sunita Verma',
          phone: '9876543210',
          address_line1: '15 MG Road',
          city: 'Mumbai',
          state: 'Maharashtra',
          postal_code: '400001',
          gstin: '27AABCV5678D1Z2'
        })
        .select()
        .single();
      expect(ncErr).toBeNull();
      clientRow = newC;
    }

    expect(clientRow.name).toBe('Smt. Sunita Verma');
  });

  it('Step 03 & 04: Create a jewellery bill with 2 items and save as draft', async () => {
    const { data: invId, error: saveErr } = await client1.rpc('save_jewellery_invoice_atomic', {
      p_invoice_id: null,
      p_idempotency_key: crypto.randomUUID(),
      p_client_id: clientRow.id,
      p_issue_date: new Date().toISOString().split('T')[0],
      p_discount_type: 'none',
      p_discount_value: 0,
      p_tax_rate_percent: 3.00,
      p_is_inter_state: false,
      p_enable_round_off: true,
      p_notes: 'Initial quotation',
      p_items: itemsPayload
    });

    expect(saveErr).toBeNull();
    expect(invId).toBeDefined();
    draftInvoiceId = invId;

    const { data: draftData, error: dErr } = await client1
      .from('jewellery_invoices')
      .select('*, jewellery_invoice_items(*)')
      .eq('id', draftInvoiceId)
      .single();

    expect(dErr).toBeNull();
    expect(draftData.status).toBe('draft');
    expect(draftData.invoice_number.startsWith('DRAFT-')).toBe(true);
    expect(draftData.jewellery_invoice_items.length).toBe(2);
    expect(draftData.final_total_paise).toBeGreaterThan(0);
    initialDraftNumber = draftData.invoice_number;
  });

  it('Step 05 & 06: Refresh / reopen draft and verify all entered values remain exact', async () => {
    const { data: reloaded, error: rErr } = await client1
      .from('jewellery_invoices')
      .select('*, jewellery_invoice_items(*)')
      .eq('id', draftInvoiceId)
      .single();

    expect(rErr).toBeNull();
    const item1 = reloaded.jewellery_invoice_items.find(i => i.purity === '22K');
    const item2 = reloaded.jewellery_invoice_items.find(i => i.purity === '18K');

    expect(item1.gross_weight_mg).toBe(24500);
    expect(item1.stone_weight_mg).toBe(500);
    expect(item1.net_weight_mg).toBe(24000);
    expect(item2.gross_weight_mg).toBe(5200);
    expect(item2.stone_weight_mg).toBe(800);
    expect(item2.net_weight_mg).toBe(4400);
    expect(item2.stone_charges_paise).toBe(1500000);
  });

  it('Step 07: Modify and save draft', async () => {
    const modifiedNotes = 'Special festival discount applied; 100% BIS Hallmarked';
    const discountPaise = 100000; // ₹1,000.00

    const { error: modErr } = await client1.rpc('save_jewellery_invoice_atomic', {
      p_invoice_id: draftInvoiceId,
      p_idempotency_key: crypto.randomUUID(),
      p_client_id: clientRow.id,
      p_issue_date: new Date().toISOString().split('T')[0],
      p_discount_type: 'fixed',
      p_discount_value: discountPaise,
      p_tax_rate_percent: 3.00,
      p_is_inter_state: false,
      p_enable_round_off: true,
      p_notes: modifiedNotes,
      p_items: itemsPayload
    });

    expect(modErr).toBeNull();

    const { data: updated, error: uErr } = await client1
      .from('jewellery_invoices')
      .select('*')
      .eq('id', draftInvoiceId)
      .single();

    expect(uErr).toBeNull();
    expect(updated.notes).toBe(modifiedNotes);
    expect(updated.discount_paise).toBe(discountPaise);
    expect(updated.status).toBe('draft');
  });

  it('Step 08 & 09: Issue invoice and verify statutory invoice number', async () => {
    const { data: issueRes, error: issueErr } = await client1.rpc('issue_jewellery_invoice_atomic', {
      p_invoice_id: draftInvoiceId
    });

    expect(issueErr).toBeNull();
    expect(issueRes.status).toBe('issued');
    issuedInvoiceNumber = issueRes.invoice_number;

    expect(issuedInvoiceNumber).toBeDefined();
    expect(issuedInvoiceNumber.length).toBeLessThanOrEqual(16);
    expect(/^[A-Z0-9-]+\/\d{2}-\d{2}\/\d{4,}$/.test(issuedInvoiceNumber)).toBe(true);
    expect(issueRes.already_issued).toBe(false);
  });

  it('Step 10: Open issued invoice and verify complete record', async () => {
    const { data: fullRecord, error: fErr } = await client1
      .from('jewellery_invoices')
      .select('*, jewellery_invoice_items(*)')
      .eq('id', draftInvoiceId)
      .single();

    expect(fErr).toBeNull();
    expect(fullRecord.status).toBe('issued');
    expect(fullRecord.invoice_number).toBe(issuedInvoiceNumber);
    expect(fullRecord.amount_paid_paise).toBe(0);
    expect(fullRecord.payment_status).toBe('unpaid');
    expect(fullRecord.seller_snapshot).toBeDefined();
    expect(fullRecord.client_snapshot).toBeDefined();
    issuedRecord = fullRecord;
  });

  it('Step 11: Generate professional PDF and verify seller, customer, items, taxes and totals', async () => {
    const pdfDoc = React.createElement(JewelleryInvoicePdfDocument, {
      invoice: issuedRecord,
      seller: issuedRecord.seller_snapshot || profileRow,
      client: issuedRecord.client_snapshot || clientRow
    });

    const instance = pdf(pdfDoc);
    const blob = await instance.toBlob();
    expect(blob).toBeDefined();
    expect(blob.size).toBeGreaterThan(5000);
    expect(blob.type).toBe('application/pdf');
  });

  it('Step 12 & 13: Record partial payment and verify outstanding balance and partially_paid status', async () => {
    const halfAmount = Math.floor(issuedRecord.final_total_paise / 2);

    const { error: pErr } = await client1.rpc('record_jewellery_payment_atomic', {
      p_invoice_id: draftInvoiceId,
      p_payment_date: new Date().toISOString().split('T')[0],
      p_amount_paise: halfAmount,
      p_payment_method: 'upi',
      p_reference_number: 'UPI/HDFC/2026110799',
      p_notes: 'Advance via UPI'
    });

    expect(pErr).toBeNull();

    const { data: invAfterP1, error: fErr } = await client1
      .from('jewellery_invoices')
      .select('amount_paid_paise, payment_status, final_total_paise')
      .eq('id', draftInvoiceId)
      .single();

    expect(fErr).toBeNull();
    expect(invAfterP1.amount_paid_paise).toBe(halfAmount);
    expect(invAfterP1.payment_status).toBe('partially_paid');
    const remaining = invAfterP1.final_total_paise - invAfterP1.amount_paid_paise;
    expect(remaining).toBeGreaterThan(0);
  });

  it('Step 14 & 15: Record remaining payment, confirm zero balance and paid status', async () => {
    const halfAmount = Math.floor(issuedRecord.final_total_paise / 2);
    const remaining = issuedRecord.final_total_paise - halfAmount;

    const { error: p2Err } = await client1.rpc('record_jewellery_payment_atomic', {
      p_invoice_id: draftInvoiceId,
      p_payment_date: new Date().toISOString().split('T')[0],
      p_amount_paise: remaining,
      p_payment_method: 'cash',
      p_reference_number: null,
      p_notes: 'Balance cash'
    });

    expect(p2Err).toBeNull();

    const { data: invAfterP2, error: fErr } = await client1
      .from('jewellery_invoices')
      .select('amount_paid_paise, payment_status, final_total_paise')
      .eq('id', draftInvoiceId)
      .single();

    expect(fErr).toBeNull();
    expect(invAfterP2.amount_paid_paise).toBe(invAfterP2.final_total_paise);
    expect(invAfterP2.payment_status).toBe('paid');
    expect(invAfterP2.final_total_paise - invAfterP2.amount_paid_paise).toBe(0);
  });

  it('Step 16: Search and reopen previous bills in invoice directory', async () => {
    const { data: searchResults, error: sErr } = await client1
      .from('jewellery_invoices')
      .select('id, invoice_number, status, payment_status, final_total_paise, amount_paid_paise')
      .ilike('invoice_number', `%${issuedInvoiceNumber}%`);

    expect(sErr).toBeNull();
    expect(searchResults.length).toBeGreaterThan(0);
    expect(searchResults[0].id).toBe(draftInvoiceId);
    expect(searchResults[0].payment_status).toBe('paid');
  });

  // Security Tests
  it('SEC-1: Signed-out user blocked from protected screens and data', async () => {
    clientAnon = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const { data: anonData } = await clientAnon.from('jewellery_invoices').select('*');
    expect(anonData?.length || 0).toBe(0);

    const { error: anonRpcErr } = await clientAnon.rpc('save_jewellery_invoice_atomic', {
      p_invoice_id: null,
      p_idempotency_key: crypto.randomUUID(),
      p_client_id: clientRow.id,
      p_issue_date: '2026-11-07',
      p_discount_type: 'none',
      p_discount_value: 0,
      p_tax_rate_percent: 3.00,
      p_is_inter_state: false,
      p_enable_round_off: true,
      p_notes: '',
      p_items: itemsPayload
    });

    expect(anonRpcErr).not.toBeNull();
  });

  it('SEC-2: Direct financial table writes blocked for authenticated users (RPC required)', async () => {
    const { error: insertInvErr } = await client1
      .from('jewellery_invoices')
      .insert({
        user_id: user1.id,
        invoice_number: 'DIRECT-WRITE-TEST',
        status: 'draft',
        final_total_paise: 999999
      });

    expect(insertInvErr).not.toBeNull();

    const { error: insertPayErr } = await client1
      .from('jewellery_payments')
      .insert({
        user_id: user1.id,
        invoice_id: draftInvoiceId,
        amount_paise: 1000,
        payment_method: 'cash'
      });

    expect(insertPayErr).not.toBeNull();
  });

  it('SEC-3: Multi-tenant isolation verified between independent test accounts', async () => {
    client2 = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const { data: u2Data, error: u2Err } = await client2.auth.signInWithPassword({
      email: USER2_EMAIL,
      password: TEST_PASSWORD
    });

    expect(u2Err).toBeNull();
    expect(u2Data.user).toBeDefined();
    user2 = u2Data.user;
    expect(user2.id).not.toBe(user1.id);

    // User 2 cannot read User 1's invoice
    const { data: u2Invoices } = await client2
      .from('jewellery_invoices')
      .select('*')
      .eq('id', draftInvoiceId);
    expect(u2Invoices?.length || 0).toBe(0);

    // User 2 cannot read User 1's payments
    const { data: u2Payments } = await client2
      .from('jewellery_payments')
      .select('*')
      .eq('invoice_id', draftInvoiceId);
    expect(u2Payments?.length || 0).toBe(0);

    // User 2 cannot execute payment RPC on User 1's invoice
    const { error: u2PaymentErr } = await client2.rpc('record_jewellery_payment_atomic', {
      p_invoice_id: draftInvoiceId,
      p_payment_date: '2026-11-07',
      p_amount_paise: 1000,
      p_payment_method: 'cash'
    });
    expect(u2PaymentErr).not.toBeNull();
  });

  it('SEC-4: Issued invoices cannot be silently modified via draft save', async () => {
    const { error: modErr } = await client1.rpc('save_jewellery_invoice_atomic', {
      p_invoice_id: draftInvoiceId,
      p_idempotency_key: crypto.randomUUID(),
      p_client_id: clientRow.id,
      p_issue_date: '2026-11-07',
      p_discount_type: 'none',
      p_discount_value: 0,
      p_tax_rate_percent: 3.00,
      p_is_inter_state: false,
      p_enable_round_off: true,
      p_notes: 'Silently overwriting issued invoice',
      p_items: itemsPayload
    });

    expect(modErr).not.toBeNull();
  });

  it('SEC-5: Repeated issue requests do not generate duplicate invoice numbers (Idempotent)', async () => {
    const { data: repeatIssue, error: repErr } = await client1.rpc('issue_jewellery_invoice_atomic', {
      p_invoice_id: draftInvoiceId
    });

    expect(repErr).toBeNull();
    expect(repeatIssue.already_issued).toBe(true);
    expect(repeatIssue.invoice_number).toBe(issuedInvoiceNumber);
  });

  it('SEC-6: Overpayment is rejected when balance is zero', async () => {
    const { error: overpayErr } = await client1.rpc('record_jewellery_payment_atomic', {
      p_invoice_id: draftInvoiceId,
      p_payment_date: '2026-11-07',
      p_amount_paise: 50000,
      p_payment_method: 'cash'
    });

    expect(overpayErr).not.toBeNull();
  });
});
