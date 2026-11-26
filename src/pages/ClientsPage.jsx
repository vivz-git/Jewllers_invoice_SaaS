import React, { useState } from 'react';
import { useClients } from '../hooks/useClients.js';
import {
  Users,
  UserPlus,
  Search,
  Mail,
  Phone,
  MapPin,
  Edit2,
  Trash2,
  Loader2,
  AlertCircle,
  X,
  CheckCircle2,
} from 'lucide-react';

export default function ClientsPage() {
  const { clients, loading, error, createClient, updateClient, deleteClient } = useClients();

  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [formError, setFormError] = useState('');
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [actionMessage, setActionMessage] = useState({ type: '', text: '' });

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    address_line1: '',
    address_line2: '',
    city: '',
    state: '',
    postal_code: '',
    country: '',
    gstin: '',
    state_code: '',
    pan: '',
  });

  const openCreateModal = () => {
    setEditingClient(null);
    setFormData({
      name: '',
      email: '',
      phone: '',
      address_line1: '',
      address_line2: '',
      city: '',
      state: '',
      postal_code: '',
      country: '',
      gstin: '',
      state_code: '',
      pan: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (client) => {
    setEditingClient(client);
    setFormData({
      name: client.name || '',
      email: client.email || '',
      phone: client.phone || '',
      address_line1: client.address_line1 || '',
      address_line2: client.address_line2 || '',
      city: client.city || '',
      state: client.state || '',
      postal_code: client.postal_code || '',
      country: client.country || '',
      gstin: client.gstin || '',
      state_code: client.state_code || '',
      pan: client.pan || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formData.name.trim()) {
      setFormError('Customer name is required.');
      return;
    }

    try {
      setFormSubmitting(true);
      if (editingClient) {
        await updateClient(editingClient.id, formData);
        setActionMessage({ type: 'success', text: `Customer "${formData.name}" updated successfully.` });
      } else {
        await createClient(formData);
        setActionMessage({ type: 'success', text: `Customer "${formData.name}" added successfully.` });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err.message || 'Failed to save customer.');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleDelete = async (client) => {
    const confirmed = window.confirm(`Delete customer "${client.name}"?`);
    if (!confirmed) return;

    try {
      await deleteClient(client.id);
      setActionMessage({ type: 'success', text: `Customer "${client.name}" deleted.` });
    } catch (err) {
      setActionMessage({ type: 'error', text: err.message || 'Failed to delete customer.' });
    }
  };

  const filteredClients = clients.filter((c) => {
    const q = searchQuery.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.phone && c.phone.toLowerCase().includes(q)) ||
      (c.gstin && c.gstin.toLowerCase().includes(q)) ||
      (c.email && c.email.toLowerCase().includes(q)) ||
      (c.city && c.city.toLowerCase().includes(q))
    );
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="jd-page-heading">Customer Directory</h1>
          <p style={{ fontSize: '12.5px', color: 'var(--jd-text-muted)', marginTop: 3 }}>
            Manage jewellery customer accounts, contact details, addresses, and GSTINs.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="jd-btn jd-btn-primary"
        >
          <UserPlus size={14} /> Add Customer
        </button>
      </div>

      {/* Action Notification */}
      {actionMessage.text && (
        <div className={`jd-alert jd-alert-${actionMessage.type === 'success' ? 'success' : 'error'}`} style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {actionMessage.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
            <span>{actionMessage.text}</span>
          </div>
          <button onClick={() => setActionMessage({ type: '', text: '' })} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8,
        background: 'var(--jd-surface)', border: '1px solid var(--jd-border)',
        borderRadius: 'var(--jd-radius-md)', padding: '8px 14px',
      }}>
        <Search size={14} style={{ color: 'var(--jd-text-muted)', flexShrink: 0 }} />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search customers by name, phone, city, or GSTIN…"
          style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', fontSize: '13px', color: 'var(--jd-text)' }}
        />
        {searchQuery && (
          <button onClick={() => setSearchQuery('')} className="jd-btn jd-btn-ghost jd-btn-icon jd-btn-sm">
            <X size={12} />
          </button>
        )}
      </div>

      {/* Clients Table / List */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '48px 16px' }}>
          <Loader2 size={24} style={{ color: 'var(--jd-brass)', animation: 'jd-spin 0.7s linear infinite', marginBottom: 10 }} />
          <p style={{ fontSize: '13px', color: 'var(--jd-text-secondary)' }}>Loading customer directory…</p>
        </div>
      ) : filteredClients.length === 0 ? (
        <div className="jd-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
          <Users size={32} style={{ color: 'var(--jd-border)', margin: '0 auto 12px' }} />
          <p style={{ fontSize: '14px', fontWeight: 600, color: 'var(--jd-text)', marginBottom: 6 }}>
            {searchQuery ? 'No customers match your search' : 'No customers recorded yet'}
          </p>
          <p style={{ fontSize: '12.5px', color: 'var(--jd-text-muted)', maxWidth: 320, margin: '0 auto 16px' }}>
            {searchQuery
              ? 'Try adjusting your search criteria.'
              : 'Add customer profiles to quickly bill orders and maintain purchase history.'}
          </p>
          {!searchQuery && (
            <button onClick={openCreateModal} className="jd-btn jd-btn-primary jd-btn-sm">
              <UserPlus size={13} /> Add First Customer
            </button>
          )}
        </div>
      ) : (
        <div className="jd-card" style={{ overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table className="jd-table">
              <thead>
                <tr>
                  <th>Customer Name</th>
                  <th>Phone</th>
                  <th>City / State</th>
                  <th>GSTIN</th>
                  <th>Address</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.map((client) => (
                  <tr key={client.id}>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--jd-text)' }}>{client.name}</div>
                      {client.email && (
                        <div style={{ fontSize: '11.5px', color: 'var(--jd-text-muted)', marginTop: 2 }}>
                          {client.email}
                        </div>
                      )}
                    </td>

                    <td>
                      {client.phone ? (
                        <span className="jd-tabular" style={{ fontWeight: 500 }}>
                          {client.phone}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--jd-text-muted)' }}>—</span>
                      )}
                    </td>

                    <td>
                      {(client.city || client.state) ? (
                        <span>
                          {[client.city, client.state].filter(Boolean).join(', ')}
                          {client.postal_code ? ` - ${client.postal_code}` : ''}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--jd-text-muted)' }}>—</span>
                      )}
                    </td>

                    <td>
                      {client.gstin ? (
                        <span className="jd-tabular jd-badge jd-badge-draft" style={{ fontFamily: 'monospace' }}>
                          {client.gstin}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--jd-text-muted)' }}>—</span>
                      )}
                    </td>

                    <td style={{ maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--jd-text-secondary)', fontSize: '12px' }}>
                      {client.address_line1 || '—'}
                    </td>

                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
                        <button
                          onClick={() => openEditModal(client)}
                          className="jd-btn jd-btn-ghost jd-btn-icon jd-btn-sm"
                          title="Edit Customer"
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          onClick={() => handleDelete(client)}
                          className="jd-btn jd-btn-ghost jd-btn-icon jd-btn-sm"
                          title="Delete Customer"
                          style={{ color: 'var(--jd-danger)' }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Add / Edit Client */}
      {modalOpen && (
        <div className="jd-modal-backdrop">
          <div className="jd-modal" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Users size={16} style={{ color: 'var(--jd-forest)' }} />
                <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--jd-text)' }}>
                  {editingClient ? 'Edit Customer' : 'New Customer'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="jd-btn jd-btn-ghost jd-btn-icon jd-btn-sm"
              >
                <X size={16} />
              </button>
            </div>

            {formError && (
              <div className="jd-alert jd-alert-error" style={{ marginBottom: 14 }}>
                <AlertCircle size={14} />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleFormSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label className="jd-label">Customer Name <span style={{ color: 'var(--jd-danger)' }}>*</span></label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Ramesh S. Patel"
                  className="jd-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label className="jd-label">Phone</label>
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="9876543210"
                    className="jd-input jd-tabular"
                  />
                </div>

                <div>
                  <label className="jd-label">Email</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="customer@email.com"
                    className="jd-input"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label className="jd-label">GSTIN (Optional)</label>
                  <input
                    type="text"
                    maxLength={15}
                    value={formData.gstin}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      const stCode = val.length >= 2 && /^\d{2}/.test(val) ? val.substring(0, 2) : formData.state_code;
                      setFormData({ ...formData, gstin: val, state_code: stCode });
                    }}
                    placeholder="27ABCDE1234F1Z5"
                    className="jd-input jd-tabular"
                    style={{ textTransform: 'uppercase' }}
                  />
                </div>

                <div>
                  <label className="jd-label">PAN (Optional)</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={formData.pan}
                    onChange={(e) => setFormData({ ...formData, pan: e.target.value.toUpperCase() })}
                    placeholder="ABCDE1234F"
                    className="jd-input jd-tabular"
                    style={{ textTransform: 'uppercase' }}
                  />
                </div>
              </div>

              <div>
                <label className="jd-label">Billing Address</label>
                <input
                  type="text"
                  value={formData.address_line1}
                  onChange={(e) => setFormData({ ...formData, address_line1: e.target.value })}
                  placeholder="Street / Shop / Building address"
                  className="jd-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 90px', gap: '10px' }}>
                <div>
                  <label className="jd-label">City</label>
                  <input
                    type="text"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    placeholder="Mumbai"
                    className="jd-input"
                  />
                </div>

                <div>
                  <label className="jd-label">State</label>
                  <input
                    type="text"
                    value={formData.state}
                    onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                    placeholder="Maharashtra"
                    className="jd-input"
                  />
                </div>

                <div>
                  <label className="jd-label">PIN</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={formData.postal_code}
                    onChange={(e) => setFormData({ ...formData, postal_code: e.target.value })}
                    placeholder="400001"
                    className="jd-input jd-tabular"
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="jd-btn jd-btn-secondary jd-btn-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="jd-btn jd-btn-primary jd-btn-sm"
                >
                  {formSubmitting && <Loader2 size={13} className="jd-spinner" />}
                  <span>{editingClient ? 'Update Customer' : 'Save Customer'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
