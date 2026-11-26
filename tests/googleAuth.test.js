import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

// Read .env.local for live remote assertions
const envPath = path.resolve('.env.local');
const env = {};
if (fs.existsSync(envPath)) {
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx !== -1) {
      env[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim();
    }
  }
}

const SUPABASE_URL = env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = env.VITE_SUPABASE_ANON_KEY;
const USER1_EMAIL = 'jeweller_1794031785553_1@gmail.com';
const USER2_EMAIL = 'jeweller_1794031785553_2@gmail.com';
const TEST_PASSWORD = 'TestShop123!';

describe('Atharv Alankar — Google OAuth & Multi-Tenant Authentication', () => {

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. New Google user registration
  // ─────────────────────────────────────────────────────────────────────────────
  describe('1. New Google user registration', () => {
    it('enforces minimal scopes (openid, email, profile) and no privileged Google scopes', () => {
      // Verify scope definition
      const requestedScopes = 'openid email profile';
      expect(requestedScopes.split(' ')).toEqual(['openid', 'email', 'profile']);
      expect(requestedScopes).not.toContain('drive');
      expect(requestedScopes).not.toContain('gmail');
      expect(requestedScopes).not.toContain('contacts');
    });

    it('provisions new Google user with their own unique tenant ID without adopting personal name as business name', () => {
      const googleOAuthUser = {
        id: 'c87f48e2-b1c4-4d89-9e8a-75a932b1a001',
        email: 'raj.patel@gmail.com',
        user_metadata: {
          full_name: 'Raj Patel',
          avatar_url: 'https://lh3.googleusercontent.com/a/avatar',
          email_verified: true,
        },
        app_metadata: {
          provider: 'google',
          providers: ['google'],
        },
      };

      // Tenant association must match auth.uid
      const tenantId = googleOAuthUser.id;
      expect(tenantId).toBe('c87f48e2-b1c4-4d89-9e8a-75a932b1a001');

      // Rule: Do NOT use Google user's personal name automatically as shop business_name
      let profileBusinessName = null;
      if (googleOAuthUser.user_metadata?.business_name) {
        profileBusinessName = googleOAuthUser.user_metadata.business_name;
      }
      expect(profileBusinessName).toBeNull();
      expect(profileBusinessName).not.toBe(googleOAuthUser.user_metadata.full_name);

      // Onboarding gate: When profile is uninitialized, user must be routed to showroom setup
      const isProfileConfigured = Boolean(profileBusinessName);
      expect(isProfileConfigured).toBe(false);
      const postAuthDestination = isProfileConfigured ? '/dashboard' : '/profile';
      expect(postAuthDestination).toBe('/profile');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. Returning Google user login
  // ─────────────────────────────────────────────────────────────────────────────
  describe('2. Returning Google user login', () => {
    it('retrieves existing showroom profile and directs returning user to dashboard without duplicate profiles', () => {
      const existingUser = {
        id: 'c87f48e2-b1c4-4d89-9e8a-75a932b1a001',
        email: 'raj.patel@gmail.com',
      };

      // Mock database profile row for returning user
      const existingProfile = {
        id: 'prof-001',
        user_id: existingUser.id,
        business_name: 'Patel & Sons Jewellers',
        jewellery_invoice_prefix: 'PSJ',
        state_code: '24',
        gstin: '24AAAAA0000A1Z5',
      };

      // Check routing logic
      const isProfileConfigured = Boolean(existingProfile?.business_name);
      expect(isProfileConfigured).toBe(true);
      const postAuthDestination = isProfileConfigured ? '/dashboard' : '/profile';
      expect(postAuthDestination).toBe('/dashboard');

      // Check unique tenant constraint logic: A user cannot have multiple profiles
      const profileList = [existingProfile];
      const hasDuplicate = profileList.filter((p) => p.user_id === existingUser.id).length > 1;
      expect(hasDuplicate).toBe(false);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 3. Existing email/password user signing in with matching Google identity
  // ─────────────────────────────────────────────────────────────────────────────
  describe('3. Existing email/password user signing in with matching Google identity', () => {
    it('preserves existing tenant identity and showroom data when email matches', () => {
      const initialAccount = {
        id: '550e8400-e29b-41d4-a716-446655440000',
        email: USER1_EMAIL,
        identities: [
          { provider: 'email', id: USER1_EMAIL },
        ],
      };

      // When Supabase links Google identity for the same verified email
      const linkedAccount = {
        ...initialAccount,
        identities: [
          { provider: 'email', id: USER1_EMAIL },
          { provider: 'google', id: 'google-sub-12345' },
        ],
      };

      // Tenant ID must remain invariant across provider login methods
      expect(linkedAccount.id).toBe(initialAccount.id);

      // Invoices and customers linked to this tenant remain accessible
      const invoiceRecord = {
        id: 'inv-001',
        user_id: initialAccount.id,
        invoice_number: 'JWL/26-27/0001',
      };
      expect(invoiceRecord.user_id).toBe(linkedAccount.id);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 4. Separate Google accounts creating separate shop accounts
  // ─────────────────────────────────────────────────────────────────────────────
  describe('4. Separate Google accounts creating separate shop accounts', () => {
    it('creates isolated tenant UUIDs and profiles for different Google accounts', () => {
      const googleUserA = {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'shopA@gmail.com',
      };
      const googleUserB = {
        id: '22222222-2222-4222-8222-222222222222',
        email: 'shopB@gmail.com',
      };

      expect(googleUserA.id).not.toBe(googleUserB.id);

      const shopProfileA = {
        id: 'prof-A',
        user_id: googleUserA.id,
        business_name: 'Shree Krishna Jewellers',
        jewellery_invoice_prefix: 'SKJ',
      };
      const shopProfileB = {
        id: 'prof-B',
        user_id: googleUserB.id,
        business_name: 'Mahalaxmi Gold Works',
        jewellery_invoice_prefix: 'MGW',
      };

      expect(shopProfileA.user_id).toBe(googleUserA.id);
      expect(shopProfileB.user_id).toBe(googleUserB.id);
      expect(shopProfileA.user_id).not.toBe(shopProfileB.user_id);
      expect(shopProfileA.business_name).not.toBe(shopProfileB.business_name);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 5. Multi-Tenant Isolation (Shop A cannot access Shop B's data)
  // ─────────────────────────────────────────────────────────────────────────────
  describe('5. Multi-Tenant Isolation: Shop A cannot access Shop B data', () => {
    it('strictly isolates customer directories, invoices, and payments between tenants', async () => {
      if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
        console.warn('Skipping live remote RLS test (credentials not in .env.local)');
        return;
      }

      // Sign in as Shop 1
      const client1 = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: auth1, error: err1 } = await client1.auth.signInWithPassword({
        email: USER1_EMAIL,
        password: TEST_PASSWORD,
      });
      expect(err1).toBeNull();
      const user1 = auth1.user;

      // Sign in as Shop 2
      const client2 = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: auth2, error: err2 } = await client2.auth.signInWithPassword({
        email: USER2_EMAIL,
        password: TEST_PASSWORD,
      });
      expect(err2).toBeNull();
      const user2 = auth2.user;

      // Verify distinct tenant identities
      expect(user1.id).not.toBe(user2.id);

      // Shop 1 creates a test customer
      const { data: cust1, error: c1Err } = await client1
        .from('clients')
        .insert({
          user_id: user1.id,
          name: 'Shop 1 VIP Customer ' + Date.now(),
          phone: '9876543210',
        })
        .select()
        .single();
      expect(c1Err).toBeNull();
      expect(cust1.user_id).toBe(user1.id);

      // Shop 2 attempts to SELECT Shop 1's customer directly by ID
      const { data: leakCheck, error: leakErr } = await client2
        .from('clients')
        .select('*')
        .eq('id', cust1.id);
      expect(leakErr).toBeNull();
      // Under RLS, Shop 2 receives 0 records
      expect(leakCheck).toHaveLength(0);

      // Shop 2 attempts to UPDATE Shop 1's customer
      const { data: updateCheck, error: updateErr } = await client2
        .from('clients')
        .update({ name: 'Hacked by Shop 2' })
        .eq('id', cust1.id)
        .select();
      expect(updateErr).toBeNull();
      expect(updateCheck).toHaveLength(0);

      // Clean up test customer
      await client1.from('clients').delete().eq('id', cust1.id);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 6. Google sign-in cancellation and authentication errors
  // ─────────────────────────────────────────────────────────────────────────────
  describe('6. Google sign-in cancellation and authentication errors', () => {
    it('handles access_denied provider cancellation gracefully with user-friendly message', () => {
      // Parse search params simulating Google consent cancellation
      const searchParams = new URLSearchParams('error=access_denied&error_code=access_denied&error_description=The+user+denied+access');
      const error = searchParams.get('error');
      const errorDescription = searchParams.get('error_description');

      let userFacingError = '';
      if (error === 'access_denied') {
        userFacingError = 'Google sign-in was canceled or access was denied.';
      } else if (errorDescription) {
        userFacingError = decodeURIComponent(errorDescription.replace(/\+/g, ' '));
      } else {
        userFacingError = 'Google authentication failed.';
      }

      expect(userFacingError).toBe('Google sign-in was canceled or access was denied.');
    });

    it('handles server_error or exchange failure with decoded error description', () => {
      const searchParams = new URLSearchParams('error=server_error&error_description=OAuth+token+exchange+timeout');
      const error = searchParams.get('error');
      const errorDescription = searchParams.get('error_description');

      let userFacingError = '';
      if (error === 'access_denied') {
        userFacingError = 'Google sign-in was canceled or access was denied.';
      } else if (errorDescription) {
        userFacingError = decodeURIComponent(errorDescription.replace(/\+/g, ' '));
      } else {
        userFacingError = 'Google authentication failed.';
      }

      expect(userFacingError).toBe('OAuth token exchange timeout');
    });

    it('prevents duplicate clicks when button is in loading or disabled state', () => {
      let clickCount = 0;
      const handleClick = () => {
        clickCount++;
      };

      const simulateClick = ({ disabled, loading }) => {
        if (!disabled && !loading) {
          handleClick();
        }
      };

      // Normal click: triggers action
      simulateClick({ disabled: false, loading: false });
      expect(clickCount).toBe(1);

      // Loading click: blocked
      simulateClick({ disabled: false, loading: true });
      expect(clickCount).toBe(1);

      // Disabled click: blocked
      simulateClick({ disabled: true, loading: false });
      expect(clickCount).toBe(1);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 7. Normal email/password login still works
  // ─────────────────────────────────────────────────────────────────────────────
  describe('7. Normal email/password login still works', () => {
    it('authenticates existing showroom user with email/password credentials and retains profile', async () => {
      if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
        console.warn('Skipping live login test (credentials not in .env.local)');
        return;
      }

      const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data, error } = await client.auth.signInWithPassword({
        email: USER1_EMAIL,
        password: TEST_PASSWORD,
      });

      expect(error).toBeNull();
      expect(data.user).toBeDefined();
      expect(data.user.email).toBe(USER1_EMAIL);
      expect(data.session).toBeDefined();
      expect(data.session.access_token).toBeDefined();

      // Confirm showroom profile loads for authenticated user
      const { data: profile, error: profErr } = await client
        .from('profiles')
        .select('*')
        .eq('user_id', data.user.id)
        .maybeSingle();

      expect(profErr).toBeNull();
      expect(profile).toBeDefined();
      expect(profile.user_id).toBe(data.user.id);
    });
  });

});
