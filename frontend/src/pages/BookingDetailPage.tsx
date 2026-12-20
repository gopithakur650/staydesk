import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  LogIn,
  LogOut,
  Ban,
  IndianRupee,
  FileText,
  Pencil,
} from 'lucide-react';
import { api } from '../services/api';
import type { Booking, PaymentMethod, AvailableRoom } from '../types';
import { formatINR, formatDate, formatDateTime } from '../utils/format';
import {
  Button,
  Input,
  Select,
  Field,
  Textarea,
  StatusTag,
  SectionCard,
  Modal,
  ConfirmDialog,
  ErrorBanner,
  LoadingState,
} from '../components/ui';

export function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Payment modal
  const [payOpen, setPayOpen] = useState(false);
  const [payForm, setPayForm] = useState({
    amount: '',
    payment_method: 'UPI' as PaymentMethod,
    reference_note: '',
  });
  const [payError, setPayError] = useState<string | null>(null);

  // Edit modal
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    check_in: '',
    check_out: '',
    room_id: '',
    guest_count: 1,
    notes: '',
  });
  const [editError, setEditError] = useState<string | null>(null);
  const [reassignRooms, setReassignRooms] = useState<AvailableRoom[]>([]);

  // Cancel / Checkout confirm dialogs
  const [cancelOpen, setCancelOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<Booking>(`/bookings/${id}`);
      setBooking(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reservation.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCheckIn = async () => {
    if (!booking) return;
    setBusy(true);
    setActionError(null);
    try {
      await api.post(`/bookings/${booking.booking_id}/check-in`);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Check-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckOut = async () => {
    if (!booking) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await api.post<{ invoice: { invoice_id: number } }>(
        `/bookings/${booking.booking_id}/check-out`
      );
      setCheckoutOpen(false);
      await load();
      if (res.invoice?.invoice_id) {
        navigate(`/invoices/${res.invoice.invoice_id}`);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Check-out failed.');
      setCheckoutOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!booking) return;
    setBusy(true);
    setActionError(null);
    try {
      await api.patch(`/bookings/${booking.booking_id}/cancel`);
      setCancelOpen(false);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Cancellation failed.');
      setCancelOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    setPayError(null);
    const amt = Number(payForm.amount);
    if (!amt || amt <= 0) {
      setPayError('Payment amount must be greater than zero.');
      return;
    }

    setBusy(true);
    try {
      await api.post('/payments', {
        booking_id: booking.booking_id,
        amount: amt,
        payment_method: payForm.payment_method,
        reference_note: payForm.reference_note.trim() || null,
      });
      setPayOpen(false);
      await load();
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setBusy(false);
    }
  };

  const openEditModal = async () => {
    if (!booking) return;
    setEditError(null);
    setEditForm({
      check_in: booking.check_in,
      check_out: booking.check_out,
      room_id: String(booking.room_id),
      guest_count: booking.guest_count,
      notes: booking.notes || '',
    });
    setEditOpen(true);
    try {
      const res = await api.get<{ rooms: AvailableRoom[] }>(
        `/bookings/availability?check_in=${booking.check_in}&check_out=${booking.check_out}&guest_count=${booking.guest_count}&exclude_booking_id=${booking.booking_id}`
      );
      setReassignRooms(res.rooms);
    } catch {
      setReassignRooms([]);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    setEditError(null);
    setBusy(true);
    try {
      await api.put(`/bookings/${booking.booking_id}`, {
        room_id: Number(editForm.room_id),
        check_in: editForm.check_in,
        check_out: editForm.check_out,
        guest_count: Number(editForm.guest_count),
        notes: editForm.notes.trim() || null,
      });
      setEditOpen(false);
      await load();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not update reservation.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingState label="Loading reservation..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;
  if (!booking) return null;

  const canEdit = booking.booking_status === 'Reserved' || booking.booking_status === 'Checked In';
  const canPay = booking.booking_status !== 'Cancelled' && booking.balance_due > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate('/reservations')}>
            <ArrowLeft className="w-3.5 h-3.5" /> Reservations
          </Button>
          <span className="text-[18px] font-semibold text-[#F4F4F4] tabular-nums">
            Booking #{booking.booking_id}
          </span>
          <StatusTag status={booking.booking_status} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <Button variant="secondary" size="sm" onClick={openEditModal} disabled={busy}>
              <Pencil className="w-3.5 h-3.5" /> Modify
            </Button>
          )}
          {canPay && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setPayError(null);
                setPayForm({ amount: String(booking.balance_due), payment_method: 'UPI', reference_note: '' });
                setPayOpen(true);
              }}
            >
              <IndianRupee className="w-3.5 h-3.5" /> Record payment
            </Button>
          )}
          {booking.booking_status === 'Reserved' && (
            <>
              <Button variant="primary" size="sm" onClick={handleCheckIn} disabled={busy}>
                <LogIn className="w-3.5 h-3.5" /> Check in
              </Button>
              <Button variant="danger" size="sm" onClick={() => setCancelOpen(true)} disabled={busy}>
                <Ban className="w-3.5 h-3.5" /> Cancel
              </Button>
            </>
          )}
          {booking.booking_status === 'Checked In' && (
            <Button variant="primary" size="sm" onClick={() => setCheckoutOpen(true)} disabled={busy}>
              <LogOut className="w-3.5 h-3.5" /> Check out & invoice
            </Button>
          )}
          {booking.invoice_id && (
            <Link to={`/invoices/${booking.invoice_id}`}>
              <Button variant="secondary" size="sm">
                <FileText className="w-3.5 h-3.5" /> View invoice
              </Button>
            </Link>
          )}
        </div>
      </div>

      {actionError && <ErrorBanner message={actionError} />}

      {/* Summary Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 border border-[#282828] rounded-[6px] overflow-hidden bg-[#282828] gap-px">
        <div className="bg-[#101010] p-4 space-y-1">
          <p className="text-[11px] uppercase tracking-[0.06em] text-[#757575]">Guest</p>
          <p className="text-[14px] font-medium text-[#F4F4F4]">{booking.guest_name}</p>
          <p className="text-[12px] text-[#757575] tabular-nums">{booking.guest_phone}</p>
        </div>
        <div className="bg-[#101010] p-4 space-y-1">
          <p className="text-[11px] uppercase tracking-[0.06em] text-[#757575]">Room</p>
          <p className="text-[14px] font-medium text-[#F4F4F4] tabular-nums">
            {booking.room_number} · {booking.room_type}
          </p>
          <div className="pt-0.5">
            <StatusTag status={booking.room_operational_status} dotOnly />
          </div>
        </div>
        <div className="bg-[#101010] p-4 space-y-1">
          <p className="text-[11px] uppercase tracking-[0.06em] text-[#757575]">Stay Window</p>
          <p className="text-[13px] font-medium text-[#F4F4F4] tabular-nums">
            {formatDate(booking.check_in)} → {formatDate(booking.check_out)}
          </p>
          <p className="text-[12px] text-[#757575] tabular-nums">
            {booking.nights} night(s) · {booking.guest_count} guest(s)
          </p>
        </div>
        <div className="bg-[#101010] p-4 space-y-1">
          <p className="text-[11px] uppercase tracking-[0.06em] text-[#757575]">Billing Summary</p>
          <p className="text-[18px] font-semibold text-[#F4F4F4] tabular-nums">
            {formatINR(booking.total_charge)}
          </p>
          <p className="text-[12px] tabular-nums text-[#757575]">
            Paid {formatINR(booking.amount_paid)} · Balance{' '}
            <span className={booking.balance_due > 0 ? 'text-[#d99b26]' : 'text-[#34d399]'}>
              {formatINR(booking.balance_due)}
            </span>
          </p>
        </div>
      </div>

      {/* Details & Payments */}
      <div className="grid lg:grid-cols-2 gap-6">
        <SectionCard title="Payment ledger" subtitle="Recorded manual payments for this stay" noPadding>
          {!booking.payments || booking.payments.length === 0 ? (
            <p className="p-6 text-[13px] text-[#757575] text-center">No payments recorded yet.</p>
          ) : (
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-[#1f1f1f] text-[11px] uppercase tracking-[0.06em] text-[#757575]">
                <tr>
                  <th className="py-2.5 px-5 font-medium">Date</th>
                  <th className="py-2.5 px-3 font-medium">Method</th>
                  <th className="py-2.5 px-3 font-medium">Reference</th>
                  <th className="py-2.5 px-5 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a1a1a]">
                {booking.payments.map((p) => (
                  <tr key={p.payment_id}>
                    <td className="py-2.5 px-5 text-[#A0A0A0] tabular-nums text-[12px]">
                      {formatDateTime(p.payment_date)}
                    </td>
                    <td className="py-2.5 px-3 text-[#F4F4F4]">{p.payment_method}</td>
                    <td className="py-2.5 px-3 text-[#757575]">{p.reference_note || '—'}</td>
                    <td className="py-2.5 px-5 text-right text-[#34d399] font-medium tabular-nums">
                      {formatINR(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </SectionCard>

        <SectionCard title="Audit log" subtitle="Captured automatically by MariaDB triggers on bookings" noPadding>
          {!booking.audit_log || booking.audit_log.length === 0 ? (
            <p className="p-6 text-[13px] text-[#757575] text-center">No audit events recorded.</p>
          ) : (
            <ul className="divide-y divide-[#1a1a1a]">
              {booking.audit_log.map((entry) => (
                <li key={entry.audit_id} className="px-5 py-3 flex items-center justify-between gap-4 text-[12px]">
                  <div>
                    <p className="text-[#F4F4F4] font-medium">
                      {entry.action_type === 'INSERT'
                        ? `Created as ${entry.new_status}`
                        : `${entry.old_status} → ${entry.new_status}`}
                    </p>
                    {entry.old_room_id && entry.old_room_id !== entry.new_room_id && (
                      <p className="text-[#757575] mt-0.5">
                        Room changed (#{entry.old_room_id} → #{entry.new_room_id})
                      </p>
                    )}
                    {entry.old_check_in &&
                      (entry.old_check_in !== entry.new_check_in ||
                        entry.old_check_out !== entry.new_check_out) && (
                        <p className="text-[#757575] mt-0.5 tabular-nums">
                          Dates updated to {formatDate(entry.new_check_in)} → {formatDate(entry.new_check_out)}
                        </p>
                      )}
                  </div>
                  <span className="text-[#757575] tabular-nums shrink-0">
                    {formatDateTime(entry.changed_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <SectionCard title="Operational timestamps & metadata">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-[13px]">
          <div>
            <p className="text-[11px] text-[#757575]">Agreed nightly rate</p>
            <p className="text-[#F4F4F4] tabular-nums mt-0.5">{formatINR(booking.nightly_rate)}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#757575]">Actual check-in</p>
            <p className="text-[#F4F4F4] tabular-nums mt-0.5">{formatDateTime(booking.actual_check_in)}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#757575]">Actual check-out</p>
            <p className="text-[#F4F4F4] tabular-nums mt-0.5">{formatDateTime(booking.actual_check_out)}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#757575]">Created by</p>
            <p className="text-[#F4F4F4] mt-0.5">{booking.created_by_name}</p>
          </div>
        </div>
        {booking.notes && (
          <p className="mt-4 pt-4 border-t border-[#1f1f1f] text-[13px] text-[#A0A0A0]">
            <span className="text-[#757575]">Notes: </span>
            {booking.notes}
          </p>
        )}
      </SectionCard>

      {/* Record Payment Modal */}
      <Modal
        open={payOpen}
        title="Record Payment"
        subtitle={`Remaining balance: ${formatINR(booking.balance_due)}`}
        onClose={() => setPayOpen(false)}
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          {payError && <ErrorBanner message={payError} />}
          <Field label="Amount (INR)" required>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              max={booking.balance_due}
              value={payForm.amount}
              onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
            />
          </Field>
          <Field label="Payment method" required>
            <Select
              value={payForm.payment_method}
              onChange={(e) =>
                setPayForm({ ...payForm, payment_method: e.target.value as PaymentMethod })
              }
            >
              <option value="UPI">UPI</option>
              <option value="Card">Card</option>
              <option value="Cash">Cash</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </Select>
          </Field>
          <Field label="Reference note">
            <Input
              value={payForm.reference_note}
              onChange={(e) => setPayForm({ ...payForm, reference_note: e.target.value })}
              placeholder="Transaction ref / receipt no."
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setPayOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? 'Recording...' : 'Record payment'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Reservation Modal */}
      <Modal
        open={editOpen}
        title={`Modify Reservation #${booking.booking_id}`}
        subtitle="Changes are validated inside a row-locked transaction to prevent conflicts."
        onClose={() => setEditOpen(false)}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          {editError && <ErrorBanner message={editError} />}
          <div className="grid grid-cols-2 gap-4">
            <Field label="Check-in date" required>
              <Input
                type="date"
                disabled={booking.booking_status === 'Checked In'}
                value={editForm.check_in}
                onChange={(e) => setEditForm({ ...editForm, check_in: e.target.value })}
              />
            </Field>
            <Field label="Check-out date" required>
              <Input
                type="date"
                value={editForm.check_out}
                onChange={(e) => setEditForm({ ...editForm, check_out: e.target.value })}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Room">
              <Select
                value={editForm.room_id}
                onChange={(e) => setEditForm({ ...editForm, room_id: e.target.value })}
              >
                <option value={booking.room_id}>
                  Room {booking.room_number} (current)
                </option>
                {reassignRooms
                  .filter((r) => r.room_id !== booking.room_id)
                  .map((r) => (
                    <option key={r.room_id} value={r.room_id}>
                      Room {r.room_number} · {r.type_name} ({formatINR(r.base_price, true)})
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Guest count">
              <Input
                type="number"
                min={1}
                max={12}
                value={editForm.guest_count}
                onChange={(e) => setEditForm({ ...editForm, guest_count: Number(e.target.value) })}
              />
            </Field>
          </div>
          <Field label="Notes">
            <Textarea
              rows={2}
              value={editForm.notes}
              onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? 'Saving...' : 'Save changes'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={cancelOpen}
        title="Cancel reservation?"
        message="Cancelled reservations release the room immediately and stop blocking future bookings. This transition is recorded in the audit log."
        confirmLabel="Confirm cancel"
        danger
        busy={busy}
        onConfirm={handleCancel}
        onCancel={() => setCancelOpen(false)}
      />

      <ConfirmDialog
        open={checkoutOpen}
        title="Complete check-out & generate invoice?"
        message={`This atomically finalizes the invoice (${formatINR(booking.total_charge)}), sets status to Checked Out, and marks Room ${booking.room_number} as Dirty for housekeeping.`}
        confirmLabel="Check out"
        busy={busy}
        onConfirm={handleCheckOut}
        onCancel={() => setCheckoutOpen(false)}
      />
    </div>
  );
}
