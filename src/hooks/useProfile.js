import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../config/supabase.js';
import { useAuth } from './useAuth.jsx';

export function useProfile() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const fetchProfile = useCallback(async () => {
    if (!user) {
      setProfile(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();

      if (fetchErr) throw fetchErr;
      setProfile(data);
    } catch (err) {
      console.error('Error fetching profile:', err);
      setError(err.message || 'Failed to fetch business profile');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const saveProfile = async (profileData) => {
    if (!user) throw new Error('Not authenticated');

    try {
      setSaving(true);
      setError(null);

      const payload = {
        user_id: user.id,
        business_name: profileData.business_name?.trim(),
        contact_email: profileData.contact_email?.trim() || null,
        contact_phone: profileData.contact_phone?.trim() || null,
        address_line1: profileData.address_line1?.trim() || null,
        address_line2: profileData.address_line2?.trim() || null,
        city: profileData.city?.trim() || null,
        state: profileData.state?.trim() || null,
        postal_code: profileData.postal_code?.trim() || null,
        country: profileData.country?.trim() || null,
        default_currency: (profileData.default_currency || 'INR').toUpperCase(),
        default_tax_rate: parseFloat(profileData.default_tax_rate) || 0.0,
        invoice_prefix: profileData.invoice_prefix?.trim() || 'INV',
        jewellery_invoice_prefix: profileData.jewellery_invoice_prefix?.trim() || 'JWL',
        gstin: profileData.gstin?.trim() || null,
        state_code: profileData.state_code?.trim() || null,
        is_gst_registered: profileData.is_gst_registered !== undefined ? Boolean(profileData.is_gst_registered) : true,
        pan: profileData.pan?.trim() || null,
        authorized_signatory: profileData.authorized_signatory?.trim() || null,
        updated_at: new Date().toISOString(),
      };

      if (!payload.business_name) {
        throw new Error('Business name is required.');
      }

      let res;
      if (profile?.id) {
        // Update existing profile
        res = await supabase
          .from('profiles')
          .update(payload)
          .eq('id', profile.id)
          .select()
          .single();
      } else {
        // Insert new profile
        res = await supabase
          .from('profiles')
          .insert(payload)
          .select()
          .single();
      }

      if (res.error) throw res.error;

      setProfile(res.data);
      return res.data;
    } catch (err) {
      console.error('Error saving profile:', err);
      setError(err.message || 'Failed to save profile');
      throw err;
    } finally {
      setSaving(false);
    }
  };

  return {
    profile,
    loading,
    saving,
    error,
    refreshProfile: fetchProfile,
    saveProfile,
  };
}

