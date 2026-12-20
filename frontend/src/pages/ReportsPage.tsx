import { useEffect, useState, useCallback } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Download } from 'lucide-react';
import { api } from '../services/api';
import { formatINR, toISODate, addDaysISO, exportCsv } from '../utils/format';
import {
  Button,
  Input,
  SectionCard,
  LoadingState,
  ErrorBanner,
  EmptyState,
} from '../components/ui';

interface RevenueReport {
  range: { start_date: string; end_date: string };
  totals: { collected_revenue: number; booked_revenue: number; invoiced_total: number };
  daily_revenue: Array<{ date: string; label: string; collected_revenue: number }>;
  monthly_revenue: Array<{ month_label: string; collected_revenue: number; payment_count: number }>;
  payment_methods: Array<{ payment_method: string; transaction_count: number; total_amount: number }>;
  by_category: Array<{ type_name: string; booking_count: number; booked_revenue: number; collected_revenue: number }>;
  outstanding_balances: Array<{
    booking_id: number;
    guest_name: string;
    room_number: string;
    type_name: string;
    booking_status: string;
    total_charge: number;
    amount_paid: number;
    balance_due: number;
  }>;
}

interface BookingsReport {
  by_status: Array<{ booking_status: string; count: number }>;
  monthly_bookings: Array<{ month_label: string; total_bookings: number; active_bookings: number; cancelled_bookings: number }>;
  top_categories: Array<{ type_name: string; booking_count: number; avg_nights: number; avg_rate: number }>;
  repeat_guests: Array<{ guest_id: number; full_name: string; phone: string; total_bookings: number; completed_stays: number; total_spent: number }>;
}

const DONUT_COLORS = ['#F4F4F4', '#34d399', '#757575', '#dc2626'];

export function ReportsPage() {
  const today = toISODate();
  const [startDate, setStartDate] = useState(addDaysISO(today, -120));
  const [endDate, setEndDate] = useState(addDaysISO(today, 30));

  const [rev, setRev] = useState<RevenueReport | null>(null);
  const [occPct, setOccPct] = useState(0);
  const [bk, setBk] = useState<BookingsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = `start_date=${startDate}&end_date=${endDate}`;
      const [revRes, occRes, bkRes] = await Promise.all([
        api.get<RevenueReport>(`/reports/revenue?${qs}`),
        api.get<{ summary: { current_occupancy_pct: number } }>(`/reports/occupancy?${qs}`),
        api.get<BookingsReport>(`/reports/bookings?${qs}`),
      ]);
      setRev(revRes);
      setOccPct(Number(occRes.summary?.current_occupancy_pct ?? 0));
      setBk(bkRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics reports.');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    load();
  }, [load]);

  const handleExportRevenue = () => {
    if (!rev) return;
    exportCsv(
      `staydesk-revenue-${startDate}-to-${endDate}.csv`,
      ['Category', 'Bookings', 'Booked Revenue (INR)', 'Collected Revenue (INR)'],
      rev.by_category.map((c) => [c.type_name, c.booking_count, c.booked_revenue, c.collected_revenue])
    );
  };

  const handleExportOutstanding = () => {
    if (!rev) return;
    exportCsv(
      `staydesk-outstanding-balances.csv`,
      ['Booking ID', 'Guest', 'Room', 'Category', 'Status', 'Total Charge', 'Paid', 'Balance Due'],
      rev.outstanding_balances.map((o) => [
        o.booking_id,
        o.guest_name,
        o.room_number,
        o.type_name,
        o.booking_status,
        o.total_charge,
        o.amount_paid,
        o.balance_due,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] text-[#757575]">Date range:</span>
          <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-40" />
          <span className="text-[#757575] text-[12px]">to</span>
          <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-40" />
          <Button variant="secondary" size="sm" onClick={load}>
            Apply
          </Button>
        </div>
        <Button variant="secondary" size="sm" onClick={handleExportRevenue} disabled={!rev}>
          <Download className="w-3.5 h-3.5" /> Export category CSV
        </Button>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingState label="Running SQL aggregation reports..." />
      ) : rev && bk ? (
        <>
          {/* Distinct Revenue Definitions */}
          <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#282828] rounded-[6px] overflow-hidden bg-[#282828] gap-px">
            <div className="bg-[#101010] p-5">
              <p className="text-[12px] text-[#757575]">Collected Payments</p>
              <p className="text-[24px] font-semibold text-[#34d399] tabular-nums mt-1.5">
                {formatINR(rev.totals.collected_revenue, true)}
              </p>
              <p className="text-[11px] text-[#757575] mt-1">Actual cash/UPI/card received</p>
            </div>
            <div className="bg-[#101010] p-5">
              <p className="text-[12px] text-[#757575]">Booked Revenue</p>
              <p className="text-[24px] font-semibold text-[#F4F4F4] tabular-nums mt-1.5">
                {formatINR(rev.totals.booked_revenue, true)}
              </p>
              <p className="text-[11px] text-[#757575] mt-1">Non-cancelled stay value</p>
            </div>
            <div className="bg-[#101010] p-5">
              <p className="text-[12px] text-[#757575]">Invoiced Total</p>
              <p className="text-[24px] font-semibold text-[#F4F4F4] tabular-nums mt-1.5">
                {formatINR(rev.totals.invoiced_total, true)}
              </p>
              <p className="text-[11px] text-[#757575] mt-1">Finalized checkout invoices</p>
            </div>
            <div className="bg-[#101010] p-5">
              <p className="text-[12px] text-[#757575]">Current Occupancy</p>
              <p className="text-[24px] font-semibold text-[#F4F4F4] tabular-nums mt-1.5">
                {occPct}%
              </p>
              <p className="text-[11px] text-[#757575] mt-1">Active rooms right now</p>
            </div>
          </div>

          {/* Line & Bar Charts */}
          <div className="grid lg:grid-cols-2 gap-6">
            <SectionCard title="Daily collected revenue trend" subtitle="Grouped by payment date">
              {rev.daily_revenue.length === 0 ? (
                <EmptyState title="No payments in range" description="Try expanding the date range filter." />
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={rev.daily_revenue}>
                      <CartesianGrid stroke="#1c1c1c" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" stroke="#757575" fontSize={11} tickLine={false} axisLine={false} minTickGap={16} />
                      <YAxis stroke="#757575" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#101010', border: '1px solid #282828', borderRadius: 6, fontSize: 12 }}
                        formatter={(v: number) => [formatINR(v), 'Collected']}
                      />
                      <Line type="monotone" dataKey="collected_revenue" stroke="#34d399" strokeWidth={2} dot={{ r: 2 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </SectionCard>

            <SectionCard title="Monthly bookings" subtitle="Active vs cancelled bookings by check-in month">
              {bk.monthly_bookings.length === 0 ? (
                <EmptyState title="No bookings in range" description="Try expanding the date range filter." />
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={bk.monthly_bookings}>
                      <CartesianGrid stroke="#1c1c1c" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="month_label" stroke="#757575" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis stroke="#757575" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                      <Tooltip
                        cursor={{ fill: '#181818' }}
                        contentStyle={{ backgroundColor: '#101010', border: '1px solid #282828', borderRadius: 6, fontSize: 12 }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11, color: '#A0A0A0' }} />
                      <Bar dataKey="active_bookings" name="Active" fill="#F4F4F4" radius={[2, 2, 0, 0]} />
                      <Bar dataKey="cancelled_bookings" name="Cancelled" fill="#dc2626" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </SectionCard>
          </div>

          {/* Horizontal Bar & Donut Charts */}
          <div className="grid lg:grid-cols-2 gap-6">
            <SectionCard title="Revenue by room category" subtitle="Collected vs booked revenue per category">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={rev.by_category} layout="vertical" margin={{ left: 16 }}>
                    <CartesianGrid stroke="#1c1c1c" strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" stroke="#757575" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                    <YAxis type="category" dataKey="type_name" stroke="#A0A0A0" fontSize={12} tickLine={false} axisLine={false} width={84} />
                    <Tooltip
                      cursor={{ fill: '#181818' }}
                      contentStyle={{ backgroundColor: '#101010', border: '1px solid #282828', borderRadius: 6, fontSize: 12 }}
                      formatter={(v: number) => formatINR(v)}
                    />
                    <Bar dataKey="booked_revenue" name="Booked" fill="#525252" radius={[0, 2, 2, 0]} />
                    <Bar dataKey="collected_revenue" name="Collected" fill="#34d399" radius={[0, 2, 2, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard title="Bookings by status" subtitle="Distribution across selected date window">
              {bk.by_status.length === 0 ? (
                <EmptyState title="No bookings" description="No booking status data available for this range." />
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={bk.by_status}
                        dataKey="count"
                        nameKey="booking_status"
                        innerRadius={56}
                        outerRadius={88}
                        paddingAngle={2}
                        stroke="#080808"
                        strokeWidth={2}
                      >
                        {bk.by_status.map((_, idx) => (
                          <Cell key={idx} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ backgroundColor: '#101010', border: '1px solid #282828', borderRadius: 6, fontSize: 12 }}
                      />
                      <Legend wrapperStyle={{ fontSize: 12, color: '#A0A0A0' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </SectionCard>
          </div>

          {/* Payment Method Breakdown & Repeat Guests */}
          <div className="grid lg:grid-cols-2 gap-6">
            <SectionCard title="Payment method distribution" subtitle="Aggregated using GROUP BY payment_method" noPadding>
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-[#1f1f1f] text-[11px] uppercase tracking-[0.06em] text-[#757575]">
                  <tr>
                    <th className="py-2.5 px-5 font-medium">Method</th>
                    <th className="py-2.5 px-3 font-medium text-right">Transactions</th>
                    <th className="py-2.5 px-5 font-medium text-right">Total Collected</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a1a1a]">
                  {rev.payment_methods.map((m) => (
                    <tr key={m.payment_method}>
                      <td className="py-3 px-5 text-[#F4F4F4]">{m.payment_method}</td>
                      <td className="py-3 px-3 text-right text-[#A0A0A0] tabular-nums">{m.transaction_count}</td>
                      <td className="py-3 px-5 text-right text-[#F4F4F4] font-medium tabular-nums">
                        {formatINR(m.total_amount)}
                      </td>
                    </tr>
                  ))}
                  {rev.payment_methods.length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-[#757575]">No payments in range.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </SectionCard>

            <SectionCard title="Repeat guests" subtitle="Guests with 2+ non-cancelled stays (HAVING COUNT >= 2)" noPadding>
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-[#1f1f1f] text-[11px] uppercase tracking-[0.06em] text-[#757575]">
                  <tr>
                    <th className="py-2.5 px-5 font-medium">Guest</th>
                    <th className="py-2.5 px-3 font-medium text-right">Stays</th>
                    <th className="py-2.5 px-5 font-medium text-right">Total Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a1a1a]">
                  {bk.repeat_guests.map((g) => (
                    <tr key={g.guest_id}>
                      <td className="py-3 px-5">
                        <p className="text-[#F4F4F4] font-medium">{g.full_name}</p>
                        <p className="text-[11px] text-[#757575] tabular-nums">{g.phone}</p>
                      </td>
                      <td className="py-3 px-3 text-right text-[#A0A0A0] tabular-nums">
                        {g.total_bookings} ({g.completed_stays} done)
                      </td>
                      <td className="py-3 px-5 text-right text-[#F4F4F4] font-medium tabular-nums">
                        {formatINR(g.total_spent)}
                      </td>
                    </tr>
                  ))}
                  {bk.repeat_guests.length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-[#757575]">No repeat guests yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </SectionCard>
          </div>

          {/* Outstanding Balances */}
          <SectionCard
            title="Outstanding balances"
            subtitle="Active and completed non-cancelled bookings with unpaid balance"
            noPadding
            action={
              <Button variant="secondary" size="sm" onClick={handleExportOutstanding} disabled={rev.outstanding_balances.length === 0}>
                <Download className="w-3.5 h-3.5" /> Export CSV
              </Button>
            }
          >
            {rev.outstanding_balances.length === 0 ? (
              <EmptyState title="Zero outstanding balances" description="All active and checked-out bookings are settled." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-[#1f1f1f] text-[11px] uppercase tracking-[0.06em] text-[#757575]">
                    <tr>
                      <th className="py-2.5 px-5 font-medium">Booking</th>
                      <th className="py-2.5 px-3 font-medium">Guest</th>
                      <th className="py-2.5 px-3 font-medium">Room</th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                      <th className="py-2.5 px-3 font-medium text-right">Total</th>
                      <th className="py-2.5 px-3 font-medium text-right">Paid</th>
                      <th className="py-2.5 px-5 font-medium text-right">Balance Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1a1a1a]">
                    {rev.outstanding_balances.map((o) => (
                      <tr key={o.booking_id}>
                        <td className="py-3 px-5 tabular-nums text-[#757575]">#{o.booking_id}</td>
                        <td className="py-3 px-3 text-[#F4F4F4]">{o.guest_name}</td>
                        <td className="py-3 px-3 text-[#A0A0A0] tabular-nums">{o.room_number} · {o.type_name}</td>
                        <td className="py-3 px-3 text-[#A0A0A0]">{o.booking_status}</td>
                        <td className="py-3 px-3 text-right tabular-nums text-[#A0A0A0]">{formatINR(o.total_charge)}</td>
                        <td className="py-3 px-3 text-right tabular-nums text-[#A0A0A0]">{formatINR(o.amount_paid)}</td>
                        <td className="py-3 px-5 text-right tabular-nums font-medium text-[#d99b26]">
                          {formatINR(o.balance_due)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </>
      ) : null}
    </div>
  );
}
