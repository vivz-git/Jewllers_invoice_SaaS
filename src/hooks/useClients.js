import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../config/supabase.js';
import { useAuth } from './useAuth.jsx';

export function useClients() {
  const { user } = useAuth();
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchClients = useCallback(async () => {
    if (!user) {
      setClients([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchErr } = await supabase
        .from('clients')
        .select('*')
        .order('name', { ascending: true });

      if (fetchErr) throw fetchErr;
      setClients(data || []);
    } catch (err) {
      console.error('Error fetching clients:', err);
      setError(err.message || 'Failed to fetch clients');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchClients();
  }, [fetchClients]);

  const createClient = async (clientData) => {
    if (!user) throw new Error('Not authenticated');

    const payload = {
      user_id: user.id,
      name: clientData.name?.trim(),
      email: clientData.email?.trim() || null,
      phone: clientData.phone?.trim() || null,
      address_line1: clientData.address_line1?.trim() || null,
      address_line2: clientData.address_line2?.trim() || null,
      city: clientData.city?.trim() || null,
      state: clientData.state?.trim() || null,
      postal_code: clientData.postal_code?.trim() || null,
      country: clientData.country?.trim() || null,
      gstin: clientData.gstin?.trim() || null,
      state_code: clientData.state_code?.trim() || null,
      pan: clientData.pan?.trim() || null,
    };

    if (!payload.name) {
      throw new Error('Client name is required.');
    }

    const { data, error: insertErr } = await supabase
      .from('clients')
      .insert(payload)
      .select()
      .single();

    if (insertErr) throw insertErr;

    setClients((prev) => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
    return data;
  };

  const updateClient = async (id, clientData) => {
    if (!user) throw new Error('Not authenticated');

    const payload = {
      name: clientData.name?.trim(),
      email: clientData.email?.trim() || null,
      phone: clientData.phone?.trim() || null,
      address_line1: clientData.address_line1?.trim() || null,
      address_line2: clientData.address_line2?.trim() || null,
      city: clientData.city?.trim() || null,
      state: clientData.state?.trim() || null,
      postal_code: clientData.postal_code?.trim() || null,
      country: clientData.country?.trim() || null,
      gstin: clientData.gstin?.trim() || null,
      state_code: clientData.state_code?.trim() || null,
      pan: clientData.pan?.trim() || null,
      updated_at: new Date().toISOString(),
    };

    if (!payload.name) {
      throw new Error('Client name is required.');
    }

    const { data, error: updateErr } = await supabase
      .from('clients')
      .update(payload)
      .eq('id', id)
      .select()
      .single();

    if (updateErr) throw updateErr;

    setClients((prev) =>
      prev.map((c) => (c.id === id ? data : c)).sort((a, b) => a.name.localeCompare(b.name))
    );
    return data;
  };

  const deleteClient = async (id) => {
    if (!user) throw new Error('Not authenticated');

    const { error: deleteErr } = await supabase
      .from('clients')
      .delete()
      .eq('id', id);

    if (deleteErr) {
      // Postgres error 23503 is foreign_key_violation (ON DELETE RESTRICT)
      if (deleteErr.code === '23503' || deleteErr.message?.includes('violates foreign key')) {
        throw new Error('Cannot delete this client because existing invoices are billed to them.');
      }
      throw deleteErr;
    }

    setClients((prev) => prev.filter((c) => c.id !== id));
  };

  return {
    clients,
    loading,
    error,
    refreshClients: fetchClients,
    createClient,
    updateClient,
    deleteClient,
  };
}

