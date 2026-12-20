import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogIn, LogOut, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import type { Booking, Room } from '../types';
import { formatINR, formatDate, toISODate } from '../utils/format';
import {
  Button,
  StatusTag,
  SectionCard,
  ErrorBanner,
  LoadingState,
  EmptyState,
  ConfirmDialog,
} from '../components/ui';

type TabKey = 'arrivals' | 'departures' | 'in_house' | 'pending' | 'housekeeping';

export function FrontDeskPage() {
  const navigate = useNavigate();
  const today = toISODate();

  const [tab, setTab] = useState<TabKey>('arrivals');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [checkoutTarget, setCheckoutTarget] = useState<Booking | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [allBookings, allRooms] = await Promise.all([
        api.get<Booking[]>('/bookings'),
        api.get<Room[]>('/rooms'),
      ]);
      setBookings(allBookings);
      setRooms(allRooms);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load front desk data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const arrivalsToday = bookings.filter((b) => b.check_in === today && b.booking_status === 'Reserved');
  const departuresToday = bookings.filter((b) => b.check_out === today && b.booking_status === 'Checked In');
  const inHouse = bookings.filter((b) => b.booking_status === 'Checked In');
  const pendingCheckIns = bookings.filter((b) => b.booking_status === 'Reserved');
  const housekeepingRooms = rooms.filter((r) => r.operational_status !== 'Clean');

  const tabs: Array<{ key: TabKey; label: string; count: number }> = [
    { key: 'arrivals', label: "Today's arrivals", count: arrivalsToday.length },
    { key: 'departures', label: "Today's departures", count: departuresToday.length },
    { key: 'in_house', label: 'In-house', count: inHouse.length },
    { key: 'pending', label: 'Pending check-ins', count: pendingCheckIns.length },
    { key: 'housekeeping', label: 'Housekeeping', count: housekeepingRooms.length },
  ];

  const handleCheckIn = async (bookingId: number) => {
    setBusyId(bookingId);
    setActionError(null);
    try {
      await api.post(`/bookings/${bookingId}/check-in`);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Check-in failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmCheckOut = async () => {
    if (!checkoutTarget) return;
    setBusyId(checkoutTarget.booking_id);
    setActionError(null);
    try {
      const res = await api.post<{ invoice: { invoice_id: number } }>(
        `/bookings/${checkoutTarget.booking_id}/check-out`
      );
      setCheckoutTarget(null);
      await load();
      if (res.invoice?.invoice_id) {
        navigate(`/invoices/${res.invoice.invoice_id}`);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Check-out failed.');
      setCheckoutTarget(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkClean = async (roomId: number) => {
    setBusyId(roomId);
    setActionError(null);
    try {
      await api.put(`/rooms/${roomId}`, { operational_status: 'Clean' });
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update room status.');
    } finally {
      setBusyId(null);
    }
  };

  const renderBookingList = (rows: Booking[], mode: 'checkin' | 'checkout' | 'pending') => {
    if (rows.length === 0) {
      return (
        <EmptyState
          title="Nothing pending here"
          description="This queue updates automatically from live reservation statuses."
        />
      );
    }
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#1f1f1f] text-[11px] uppercase tracking-[0.06em] text-[#757575]">
              <th className="py-3 px-5 font-medium">Booking</th>
              <th className="py-3 px-3 font-medium">Guest</th>
              <th className="py-3 px-3 font-medium">Room</th>
              <th className="py-3 px-3 font-medium">Dates</th>
              <th className="py-3 px-3 font-medium">Room Status</th>
              <th className="py-3 px-3 font-medium">Balance</th>
              <th className="py-3 px-5 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1a1a1a] text-[13px]">
            {rows.map((b) => (
              <tr key={b.booking_id} className="hover:bg-[#141414]">
                <td className="py-3 px-5 tabular-nums text-[#757575]">
                  <Link to={`/reservations/${b.booking_id}`} className="hover:text-[#F4F4F4] hover:underline">
                    #{b.booking_id}
                  </Link>
                </td>
                <td className="py-3 px-3 font-medium text-[#F4F4F4]">{b.guest_name}</td>
                <td className="py-3 px-3 text-[#A0A0A0] tabular-nums">
                  {b.room_number} · {b.room_type}
                </td>
                <td className="py-3 px-3 text-[#A0A0A0] tabular-nums whitespace-nowrap">
                  {formatDate(b.check_in)} → {formatDate(b.check_out)}
                </td>
                <td className="py-3 px-3">
                  <StatusTag status={b.room_operational_status} />
                </td>
                <td className="py-3 px-3 tabular-nums text-[#F4F4F4]">
                  {formatINR(b.balance_due)}
                </td>
                <td className="py-3 px-5 text-right whitespace-nowrap">
                  {mode === 'checkin' && (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={busyId === b.booking_id}
                      onClick={() => handleCheckIn(b.booking_id)}
                    >
                      <LogIn className="w-3.5 h-3.5" /> Check in
                    </Button>
                  )}
                  {mode === 'checkout' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busyId === b.booking_id}
                      onClick={() => setCheckoutTarget(b)}
                    >
                      <LogOut className="w-3.5 h-3.5" /> Check out
                    </Button>
                  )}
                  {mode === 'pending' && (
                    <Link to={`/reservations/${b.booking_id}`}>
                      <Button variant="secondary" size="sm">Open</Button>
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Underline-style clean tabs */}
      <div className="flex flex-wrap gap-1 border-b border-[#1f1f1f] pb-px">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => { setTab(t.key); setActionError(null); }}
            className={`px-3.5 py-2.5 text-[13px] font-medium border-b-2 transition-colors flex items-center gap-2 ${
              tab === t.key
                ? 'border-[#F4F4F4] text-[#F4F4F4]'
                : 'border-transparent text-[#757575] hover:text-[#A0A0A0]'
            }`}
          >
            <span>{t.label}</span>
            <span className="text-[11px] tabular-nums px-1.5 py-0.5 rounded-[4px] bg-[#161616] text-[#A0A0A0]">
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {actionError && <ErrorBanner message={actionError} />}
      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingState label="Loading front desk queues..." />
      ) : (
        <SectionCard noPadding>
          {tab === 'arrivals' && renderBookingList(arrivalsToday, 'checkin')}
          {tab === 'departures' && renderBookingList(departuresToday, 'checkout')}
          {tab === 'in_house' && renderBookingList(inHouse, 'checkout')}
          {tab === 'pending' && renderBookingList(pendingCheckIns, 'pending')}
          {tab === 'housekeeping' &&
            (housekeepingRooms.length === 0 ? (
              <EmptyState
                title="All rooms are clean"
                description="No rooms are currently flagged as dirty or under maintenance."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#1f1f1f] text-[11px] uppercase tracking-[0.06em] text-[#757575]">
                      <th className="py-3 px-5 font-medium">Room</th>
                      <th className="py-3 px-3 font-medium">Floor</th>
                      <th className="py-3 px-3 font-medium">Category</th>
                      <th className="py-3 px-3 font-medium">Status</th>
                      <th className="py-3 px-3 font-medium">Occupancy</th>
                      <th className="py-3 px-5 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1a1a1a] text-[13px]">
                    {housekeepingRooms.map((r) => (
                      <tr key={r.room_id} className="hover:bg-[#141414]">
                        <td className="py-3 px-5 font-semibold text-[#F4F4F4] tabular-nums">{r.room_number}</td>
                        <td className="py-3 px-3 text-[#A0A0A0] tabular-nums">Floor {r.floor}</td>
                        <td className="py-3 px-3 text-[#F4F4F4]">{r.type_name}</td>
                        <td className="py-3 px-3">
                          <StatusTag status={r.operational_status} />
                        </td>
                        <td className="py-3 px-3">
                          <StatusTag status={r.occupancy_status} dotOnly />
                        </td>
                        <td className="py-3 px-5 text-right">
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={busyId === r.room_id}
                            onClick={() => handleMarkClean(r.room_id)}
                          >
                            <Sparkles className="w-3.5 h-3.5" /> Mark clean
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
        </SectionCard>
      )}

      <ConfirmDialog
        open={Boolean(checkoutTarget)}
        title={`Check out Room ${checkoutTarget?.room_number}?`}
        message={`Generates a finalized invoice of ${formatINR(checkoutTarget?.total_charge)} for ${checkoutTarget?.guest_name}, updates booking status to Checked Out, and marks the room Dirty.`}
        confirmLabel="Check out & invoice"
        busy={busyId === checkoutTarget?.booking_id}
        onConfirm={handleConfirmCheckOut}
        onCancel={() => setCheckoutTarget(null)}
      />
    </div>
  );
}
