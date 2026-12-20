import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Search, Plus, FileText } from 'lucide-react';
import { api } from '../services/api';
import type { Payment, PaymentMethod, Booking } from '../types';
import { formatINR, formatDate, formatDateTime } from '../utils/format';
import {
  Button,
  Input,
  Select,
  Field,
  StatusTag,
  SectionCard,
  Modal,
  ErrorBanner,
  LoadingState,
  EmptyState,
} from '../components/ui';

interface InvoiceListRow {
  invoice_id: number;
  invoice_number: string;
  booking_id: number;
  guest_name: string;
  room_number: string;
  room_type: string;
  finalized_amount: number;
  amount_paid: number;
  balance_due: number;
  payment_status: string;
  generated_at: string;
}

export function PaymentsPage() {
  const [tab, setTab] = useState<'payments' | 'invoices'>('payments');
  const [payments, setPayments] = useState<Payment[]>([]);
  const [invoices, setInvoices] = useState<InvoiceListRow[]>([]);
  const [openBookings, setOpenBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [payOpen, setPayOpen] = useState(false);
  const [form, setForm] = useState({
    booking_id: '',
    amount: '',
    payment_method: 'UPI' as PaymentMethod,
    reference_note: '',
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (methodFilter) qs.set('payment_method', methodFilter);
      if (dateFrom) qs.set('date_from', dateFrom);
      if (dateTo) qs.set('date_to', dateTo);

      const [payRows, invRows, bookingRows] = await Promise.all([
        api.get<Payment[]>(`/payments?${qs.toString()}`),
        api.get<InvoiceListRow[]>('/invoices'),
        api.get<Booking[]>('/bookings'),
      ]);
      setPayments(payRows);
      setInvoices(invRows);
      setOpenBookings(bookingRows.filter((b) => b.booking_status !== 'Cancelled' && b.balance_due > 0));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load billing records.');
    } finally {
      setLoading(false);
    }
  }, [search, methodFilter, dateFrom, dateTo]);

  useEffect(() => {
    load();
  }, [load]);

  const selectedBooking = openBookings.find((b) => String(b.booking_id) === form.booking_id);
  const totalDisplayed = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);

  const handleCreatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.booking_id || Number(form.amount) <= 0) {
      setFormError('Select a booking and enter a positive payment amount.');
      return;
    }

    setSaving(true);
    try {
      await api.post('/payments', {
        booking_id: Number(form.booking_id),
        amount: Number(form.amount),
        payment_method: form.payment_method,
        reference_note: form.reference_note.trim() || null,
      });
      setPayOpen(false);
      setForm({ booking_id: '', amount: '', payment_method: 'UPI', reference_note: '' });
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Payment could not be recorded.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f1f1f] pb-px">
        <div className="flex gap-1">
          <button
            onClick={() => setTab('payments')}
            className={`px-3.5 py-2.5 text-[13px] font-medium border-b-2 ${
              tab === 'payments' ? 'border-[#F4F4F4] text-[#F4F4F4]' : 'border-transparent text-[#757575]'
            }`}
          >
            Payments ({payments.length})
          </button>
          <button
            onClick={() => setTab('invoices')}
            className={`px-3.5 py-2.5 text-[13px] font-medium border-b-2 ${
              tab === 'invoices' ? 'border-[#F4F4F4] text-[#F4F4F4]' : 'border-transparent text-[#757575]'
            }`}
          >
            Invoices ({invoices.length})
          </button>
        </div>

        <Button
          variant="primary"
          size="sm"
          className="mb-1.5"
          onClick={() => {
            setFormError(null);
            setPayOpen(true);
          }}
        >
          <Plus className="w-3.5 h-3.5" /> Record payment
        </Button>
      </div>

      {tab === 'payments' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-60">
              <Search className="w-3.5 h-3.5 text-[#757575] absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                placeholder="Guest, booking ID, ref..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8"
              />
            </div>
            <Select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)} className="w-36">
              <option value="">All methods</option>
              <option value="UPI">UPI</option>
              <option value="Card">Card</option>
              <option value="Cash">Cash</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </Select>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-40" />
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-40" />
            {(search || methodFilter || dateFrom || dateTo) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setMethodFilter('');
                  setDateFrom('');
                  setDateTo('');
                }}
              >
                Reset
              </Button>
            )}
          </div>
          <p className="text-[12px] text-[#757575] tabular-nums">
            Displayed total: <span className="text-[#F4F4F4] font-semibold">{formatINR(totalDisplayed)}</span>
          </p>
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingState label="Loading financial records..." />
      ) : tab === 'payments' ? (
        payments.length === 0 ? (
          <SectionCard>
            <EmptyState
              title="No payment records found"
              description="Adjust your filters or record a new manual payment."
            />
          </SectionCard>
        ) : (
          <SectionCard noPadding>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#1f1f1f] text-[11px] uppercase tracking-[0.06em] text-[#757575]">
                    <th className="py-3 px-5 font-medium">Payment</th>
                    <th className="py-3 px-3 font-medium">Date</th>
                    <th className="py-3 px-3 font-medium">Booking / Guest</th>
                    <th className="py-3 px-3 font-medium">Method</th>
                    <th className="py-3 px-3 font-medium">Reference</th>
                    <th className="py-3 px-3 font-medium">Recorded By</th>
                    <th className="py-3 px-5 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a1a1a] text-[13px]">
                  {payments.map((p) => (
                    <tr key={p.payment_id} className="hover:bg-[#141414]">
                      <td className="py-3 px-5 tabular-nums text-[#757575]">#{p.payment_id}</td>
                      <td className="py-3 px-3 text-[#A0A0A0] tabular-nums text-[12px] whitespace-nowrap">
                        {formatDateTime(p.payment_date)}
                      </td>
                      <td className="py-3 px-3">
                        <Link
                          to={`/reservations/${p.booking_id}`}
                          className="text-[#F4F4F4] font-medium hover:underline"
                        >
                          {p.guest_name}
                        </Link>
                        <span className="block text-[11px] text-[#757575] tabular-nums">
                          Booking #{p.booking_id} · Room {p.room_number}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[#F4F4F4]">{p.payment_method}</td>
                      <td className="py-3 px-3 text-[#757575]">{p.reference_note || '—'}</td>
                      <td className="py-3 px-3 text-[#A0A0A0]">{p.recorded_by_name}</td>
                      <td className="py-3 px-5 text-right font-medium text-[#34d399] tabular-nums">
                        {formatINR(p.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        )
      ) : invoices.length === 0 ? (
        <SectionCard>
          <EmptyState
            title="No invoices generated yet"
            description="Invoices are created atomically when a checked-in guest completes check-out."
          />
        </SectionCard>
      ) : (
        <SectionCard noPadding>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1f1f1f] text-[11px] uppercase tracking-[0.06em] text-[#757575]">
                  <th className="py-3 px-5 font-medium">Invoice No.</th>
                  <th className="py-3 px-3 font-medium">Guest / Room</th>
                  <th className="py-3 px-3 font-medium">Generated</th>
                  <th className="py-3 px-3 font-medium">Final Total</th>
                  <th className="py-3 px-3 font-medium">Paid</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a1a1a] text-[13px]">
                {invoices.map((inv) => (
                  <tr key={inv.invoice_id} className="hover:bg-[#141414]">
                    <td className="py-3 px-5 font-medium text-[#F4F4F4] tabular-nums">
                      {inv.invoice_number}
                    </td>
                    <td className="py-3 px-3">
                      <p className="text-[#F4F4F4]">{inv.guest_name}</p>
                      <p className="text-[11px] text-[#757575] tabular-nums">
                        Booking #{inv.booking_id} · Room {inv.room_number}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-[#A0A0A0] tabular-nums">
                      {formatDate(inv.generated_at)}
                    </td>
                    <td className="py-3 px-3 text-[#F4F4F4] tabular-nums font-medium">
                      {formatINR(inv.finalized_amount)}
                    </td>
                    <td className="py-3 px-3 text-[#A0A0A0] tabular-nums">
                      {formatINR(inv.amount_paid)}
                    </td>
                    <td className="py-3 px-3">
                      <StatusTag status={inv.payment_status} />
                    </td>
                    <td className="py-3 px-5 text-right">
                      <Link to={`/invoices/${inv.invoice_id}`}>
                        <Button variant="secondary" size="sm">
                          <FileText className="w-3.5 h-3.5" /> Open
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      <Modal
        open={payOpen}
        title="Record Manual Payment"
        subtitle="Validated inside a row-locked transaction to prevent overpayment."
        onClose={() => setPayOpen(false)}
      >
        <form onSubmit={handleCreatePayment} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          <Field label="Reservation with balance due" required>
            <Select
              value={form.booking_id}
              onChange={(e) => {
                const bid = e.target.value;
                const found = openBookings.find((b) => String(b.booking_id) === bid);
                setForm({
                  ...form,
                  booking_id: bid,
                  amount: found ? String(found.balance_due) : '',
                });
              }}
            >
              <option value="">Select reservation...</option>
              {openBookings.map((b) => (
                <option key={b.booking_id} value={b.booking_id}>
                  #{b.booking_id} — {b.guest_name} (Room {b.room_number}) · Due {formatINR(b.balance_due)}
                </option>
              ))}
            </Select>
          </Field>
          {selectedBooking && (
            <div className="p-3 rounded-[6px] bg-[#0c0c0c] border border-[#1f1f1f] flex justify-between text-[12px] tabular-nums">
              <span className="text-[#757575]">Total {formatINR(selectedBooking.total_charge)}</span>
              <span className="text-[#A0A0A0]">Paid {formatINR(selectedBooking.amount_paid)}</span>
              <span className="text-[#d99b26] font-medium">Due {formatINR(selectedBooking.balance_due)}</span>
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Amount (INR)" required>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </Field>
            <Field label="Method" required>
              <Select
                value={form.payment_method}
                onChange={(e) => setForm({ ...form, payment_method: e.target.value as PaymentMethod })}
              >
                <option value="UPI">UPI</option>
                <option value="Card">Card</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </Select>
            </Field>
          </div>
          <Field label="Reference note">
            <Input
              value={form.reference_note}
              onChange={(e) => setForm({ ...form, reference_note: e.target.value })}
              placeholder="Receipt / UTR / last 4 digits"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setPayOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Recording...' : 'Record payment'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
