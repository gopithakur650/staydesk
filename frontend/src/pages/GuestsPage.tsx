import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Search, Plus, Pencil, Trash2, Eye } from 'lucide-react';
import { api } from '../services/api';
import type { Guest } from '../types';
import { formatINR, formatDate } from '../utils/format';
import {
  Button,
  Input,
  Field,
  Textarea,
  StatusTag,
  SectionCard,
  Modal,
  ConfirmDialog,
  ErrorBanner,
  LoadingState,
  EmptyState,
} from '../components/ui';

export function GuestsPage() {
  const [guests, setGuests] = useState<Guest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingGuest, setEditingGuest] = useState<Guest | null>(null);
  const [form, setForm] = useState({ full_name: '', phone: '', email: '', address: '' });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [detailGuest, setDetailGuest] = useState<Guest | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Guest | null>(null);

  const loadGuests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const rows = await api.get<Guest[]>(`/guests${qs}`);
      setGuests(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load guests.');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadGuests();
  }, [loadGuests]);

  const openAdd = () => {
    setEditingGuest(null);
    setForm({ full_name: '', phone: '', email: '', address: '' });
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (guest: Guest) => {
    setEditingGuest(guest);
    setForm({
      full_name: guest.full_name,
      phone: guest.phone,
      email: guest.email || '',
      address: guest.address || '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openDetail = async (guest: Guest) => {
    setActionError(null);
    try {
      const full = await api.get<Guest>(`/guests/${guest.guest_id}`);
      setDetailGuest(full);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to load guest history.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (form.full_name.trim().length < 2) {
      setFormError('Full name must be at least 2 characters.');
      return;
    }
    if (form.phone.trim().length < 7) {
      setFormError('Please enter a valid phone number.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        full_name: form.full_name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || null,
        address: form.address.trim() || null,
      };
      if (editingGuest) {
        await api.put(`/guests/${editingGuest.guest_id}`, payload);
      } else {
        await api.post('/guests', payload);
      }
      setModalOpen(false);
      loadGuests();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save guest record.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    setActionError(null);
    try {
      await api.delete(`/guests/${deleteTarget.guest_id}`);
      setDeleteTarget(null);
      loadGuests();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Cannot delete this guest.');
      setDeleteTarget(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 text-[#757575] absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="Search name, email, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
        <Button variant="primary" onClick={openAdd}>
          <Plus className="w-3.5 h-3.5" /> Register guest
        </Button>
      </div>

      {actionError && <ErrorBanner message={actionError} />}
      {error && <ErrorBanner message={error} onRetry={loadGuests} />}

      {loading ? (
        <LoadingState label="Loading guests..." />
      ) : guests.length === 0 ? (
        <SectionCard>
          <EmptyState
            title="No guests found"
            description="Try a different search term or register a new guest."
            action={
              <Button variant="primary" onClick={openAdd}>
                Register guest
              </Button>
            }
          />
        </SectionCard>
      ) : (
        <SectionCard noPadding>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1f1f1f] text-[11px] uppercase tracking-[0.06em] text-[#757575]">
                  <th className="py-3 px-5 font-medium">ID</th>
                  <th className="py-3 px-3 font-medium">Full Name</th>
                  <th className="py-3 px-3 font-medium">Phone</th>
                  <th className="py-3 px-3 font-medium">Email</th>
                  <th className="py-3 px-3 font-medium">Completed Stays</th>
                  <th className="py-3 px-3 font-medium">Total Paid</th>
                  <th className="py-3 px-3 font-medium">Registered</th>
                  <th className="py-3 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a1a1a] text-[13px]">
                {guests.map((g) => (
                  <tr key={g.guest_id} className="hover:bg-[#141414]">
                    <td className="py-3 px-5 text-[#757575] tabular-nums">#{g.guest_id}</td>
                    <td className="py-3 px-3 font-medium text-[#F4F4F4]">{g.full_name}</td>
                    <td className="py-3 px-3 text-[#A0A0A0] tabular-nums whitespace-nowrap">{g.phone}</td>
                    <td className="py-3 px-3 text-[#A0A0A0]">{g.email || '—'}</td>
                    <td className="py-3 px-3 text-[#F4F4F4] tabular-nums">{g.completed_stays ?? 0}</td>
                    <td className="py-3 px-3 text-[#F4F4F4] tabular-nums">{formatINR(g.total_spent ?? 0)}</td>
                    <td className="py-3 px-3 text-[#757575] tabular-nums whitespace-nowrap">
                      {formatDate(g.created_at)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button variant="ghost" size="sm" onClick={() => openDetail(g)} title="View booking history">
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => openEdit(g)} title="Edit guest">
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="hover:text-[#e05252]"
                          onClick={() => setDeleteTarget(g)}
                          title="Delete unused guest"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {/* Register / Edit Guest Modal */}
      <Modal
        open={modalOpen}
        title={editingGuest ? `Edit Guest #${editingGuest.guest_id}` : 'Register New Guest'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          <Field label="Full name" required>
            <Input
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              placeholder="e.g. Aarav Sharma"
            />
          </Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Phone number" required>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98201 11201"
              />
            </Field>
            <Field label="Email address">
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="guest@example.com"
              />
            </Field>
          </div>
          <Field label="Address">
            <Textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="City, State"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving...' : editingGuest ? 'Save changes' : 'Register guest'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Guest Detail / Booking History Modal */}
      <Modal
        open={Boolean(detailGuest)}
        title={detailGuest ? detailGuest.full_name : ''}
        subtitle={
          detailGuest
            ? `Guest #${detailGuest.guest_id} · ${detailGuest.phone}${detailGuest.email ? ` · ${detailGuest.email}` : ''}`
            : ''
        }
        onClose={() => setDetailGuest(null)}
        maxWidth="max-w-3xl"
      >
        {detailGuest && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 border border-[#1f1f1f] rounded-[6px] overflow-hidden bg-[#1f1f1f] gap-px">
              <div className="bg-[#0c0c0c] p-3.5">
                <p className="text-[11px] text-[#757575]">Total bookings</p>
                <p className="text-[20px] font-semibold text-[#F4F4F4] tabular-nums mt-0.5">
                  {detailGuest.total_bookings ?? 0}
                </p>
              </div>
              <div className="bg-[#0c0c0c] p-3.5">
                <p className="text-[11px] text-[#757575]">Completed stays</p>
                <p className="text-[20px] font-semibold text-[#F4F4F4] tabular-nums mt-0.5">
                  {detailGuest.completed_stays ?? 0}
                </p>
              </div>
              <div className="bg-[#0c0c0c] p-3.5">
                <p className="text-[11px] text-[#757575]">Registered</p>
                <p className="text-[14px] font-medium text-[#F4F4F4] tabular-nums mt-1.5">
                  {formatDate(detailGuest.created_at)}
                </p>
              </div>
            </div>

            {detailGuest.address && (
              <p className="text-[13px] text-[#A0A0A0]">
                <span className="text-[#757575]">Address: </span>
                {detailGuest.address}
              </p>
            )}

            <div>
              <h4 className="text-[12px] uppercase tracking-[0.06em] text-[#757575] mb-2">
                Booking history
              </h4>
              {!detailGuest.booking_history || detailGuest.booking_history.length === 0 ? (
                <p className="text-[13px] text-[#757575] py-6 border border-[#1f1f1f] rounded-[6px] text-center">
                  No reservations recorded for this guest yet.
                </p>
              ) : (
                <div className="border border-[#1f1f1f] rounded-[6px] overflow-x-auto">
                  <table className="w-full text-left text-[12px]">
                    <thead className="bg-[#0c0c0c] text-[#757575] border-b border-[#1f1f1f]">
                      <tr>
                        <th className="py-2.5 px-3 font-medium">ID</th>
                        <th className="py-2.5 px-3 font-medium">Room</th>
                        <th className="py-2.5 px-3 font-medium">Stay Dates</th>
                        <th className="py-2.5 px-3 font-medium">Charge</th>
                        <th className="py-2.5 px-3 font-medium">Payment</th>
                        <th className="py-2.5 px-3 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1a1a1a]">
                      {detailGuest.booking_history.map((b) => (
                        <tr key={b.booking_id} className="hover:bg-[#141414]">
                          <td className="py-2.5 px-3 tabular-nums">
                            <Link
                              to={`/reservations/${b.booking_id}`}
                              onClick={() => setDetailGuest(null)}
                              className="text-[#F4F4F4] hover:underline"
                            >
                              #{b.booking_id}
                            </Link>
                          </td>
                          <td className="py-2.5 px-3 text-[#A0A0A0] tabular-nums">
                            {b.room_number} · {b.room_type}
                          </td>
                          <td className="py-2.5 px-3 text-[#A0A0A0] tabular-nums whitespace-nowrap">
                            {formatDate(b.check_in)} → {formatDate(b.check_out)} ({b.nights}n)
                          </td>
                          <td className="py-2.5 px-3 text-[#F4F4F4] tabular-nums">{formatINR(b.total_charge)}</td>
                          <td className="py-2.5 px-3">
                            <StatusTag status={b.payment_status} dotOnly />
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <StatusTag status={b.booking_status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.full_name}?`}
        message="Guests with existing reservations cannot be deleted to preserve financial and audit records."
        confirmLabel="Delete guest"
        danger
        busy={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
