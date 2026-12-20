import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Plus } from 'lucide-react';
import { api } from '../services/api';
import type { Booking } from '../types';
import { formatINR, formatDate } from '../utils/format';
import {
  Button,
  Input,
  Select,
  StatusTag,
  SectionCard,
  ErrorBanner,
  LoadingState,
  EmptyState,
} from '../components/ui';

export function ReservationsPage() {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (status) qs.set('status', status);
      if (dateFrom) qs.set('date_from', dateFrom);
      if (dateTo) qs.set('date_to', dateTo);

      const rows = await api.get<Booking[]>(`/bookings?${qs.toString()}`);
      setBookings(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reservations.');
    } finally {
      setLoading(false);
    }
  }, [search, status, dateFrom, dateTo]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#757575] absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Guest, room, or booking ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-40">
            <option value="">All statuses</option>
            <option value="Reserved">Reserved</option>
            <option value="Checked In">Checked In</option>
            <option value="Checked Out">Checked Out</option>
            <option value="Cancelled">Cancelled</option>
          </Select>
          <Input
            type="date"
            aria-label="From date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-40"
          />
          <Input
            type="date"
            aria-label="To date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-40"
          />
          {(search || status || dateFrom || dateTo) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch('');
                setStatus('');
                setDateFrom('');
                setDateTo('');
              }}
            >
              Reset
            </Button>
          )}
        </div>

        <Button variant="primary" onClick={() => navigate('/reservations/new')}>
          <Plus className="w-3.5 h-3.5" /> New reservation
        </Button>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadBookings} />}

      {loading ? (
        <LoadingState label="Loading reservations..." />
      ) : bookings.length === 0 ? (
        <SectionCard>
          <EmptyState
            title="No reservations found"
            description="No bookings match your current filter criteria."
            action={
              <Button variant="primary" onClick={() => navigate('/reservations/new')}>
                Create reservation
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
                  <th className="py-3 px-5 font-medium">Booking</th>
                  <th className="py-3 px-3 font-medium">Guest</th>
                  <th className="py-3 px-3 font-medium">Room</th>
                  <th className="py-3 px-3 font-medium">Stay Dates</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 px-3 font-medium">Total</th>
                  <th className="py-3 px-3 font-medium">Balance</th>
                  <th className="py-3 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a1a1a] text-[13px]">
                {bookings.map((b) => (
                  <tr key={b.booking_id} className="hover:bg-[#141414]">
                    <td className="py-3 px-5 tabular-nums text-[#757575]">#{b.booking_id}</td>
                    <td className="py-3 px-3">
                      <p className="font-medium text-[#F4F4F4]">{b.guest_name}</p>
                      <p className="text-[11px] text-[#757575] tabular-nums">{b.guest_phone}</p>
                    </td>
                    <td className="py-3 px-3 text-[#A0A0A0] tabular-nums whitespace-nowrap">
                      <span className="text-[#F4F4F4] font-medium">{b.room_number}</span> · {b.room_type}
                    </td>
                    <td className="py-3 px-3 text-[#A0A0A0] tabular-nums whitespace-nowrap">
                      {formatDate(b.check_in)} → {formatDate(b.check_out)}
                      <span className="block text-[11px] text-[#757575]">
                        {b.nights} {b.nights === 1 ? 'night' : 'nights'} · {b.guest_count} guests
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <StatusTag status={b.booking_status} />
                    </td>
                    <td className="py-3 px-3 text-[#F4F4F4] tabular-nums">{formatINR(b.total_charge)}</td>
                    <td className="py-3 px-3 tabular-nums">
                      <span className={b.balance_due > 0 ? 'text-[#d99b26]' : 'text-[#757575]'}>
                        {formatINR(b.balance_due)}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right">
                      <Link
                        to={`/reservations/${b.booking_id}`}
                        className="text-[12px] font-medium text-[#F4F4F4] hover:underline"
                      >
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
