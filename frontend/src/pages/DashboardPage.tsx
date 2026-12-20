import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import { api } from '../services/api';
import type { DashboardData } from '../types';
import { formatINR, formatDate } from '../utils/format';
import {
  SectionCard,
  StatusTag,
  LoadingState,
  ErrorBanner,
  EmptyState,
} from '../components/ui';

export function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<DashboardData>('/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingState label="Loading live dashboard metrics..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;
  if (!data) return null;

  const { summary, monthly_revenue, occupancy_trend, upcoming_arrivals, upcoming_departures, recent_reservations } = data;

  const kpis = [
    { label: 'Total Rooms', value: summary.total_rooms, note: `${summary.dirty_rooms} dirty` },
    { label: 'Available Clean', value: summary.available_rooms, note: 'Ready for check-in' },
    { label: 'Occupied', value: summary.occupied_rooms, note: 'Checked in now' },
    { label: 'Maintenance', value: summary.maintenance_rooms, note: 'Out of service' },
    { label: 'Occupancy', value: `${summary.occupancy_percentage}%`, note: 'Operational rooms' },
    { label: 'Arrivals Today', value: summary.todays_arrivals, note: 'Pending check-in' },
    { label: 'Departures Today', value: summary.todays_departures, note: 'Scheduled checkout' },
    { label: 'Month Revenue', value: formatINR(summary.month_revenue, true), note: 'Collected payments' },
  ];

  const roomDistribution = [
    { label: 'Available', count: summary.available_rooms, color: '#34d399' },
    { label: 'Occupied', count: summary.occupied_rooms, color: '#F4F4F4' },
    { label: 'Dirty', count: summary.dirty_rooms, color: '#d97706' },
    { label: 'Maintenance', count: summary.maintenance_rooms, color: '#dc2626' },
  ];
  const distTotal = Math.max(summary.total_rooms, 1);

  return (
    <div className="space-y-6">
      {/* Hairline Bento KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#282828] rounded-[6px] overflow-hidden bg-[#282828] gap-px">
        {kpis.map((item) => (
          <div key={item.label} className="bg-[#101010] px-5 py-4 flex flex-col justify-between min-h-[104px]">
            <p className="text-[12px] text-[#757575] font-medium">{item.label}</p>
            <p className="text-[26px] font-semibold tracking-[-0.03em] text-[#F4F4F4] tabular-nums mt-2">
              {item.value}
            </p>
            <p className="text-[11px] text-[#757575] mt-1">{item.note}</p>
          </div>
        ))}
      </div>

      {/* Room Status Distribution Bar */}
      <SectionCard
        title="Room status overview"
        subtitle="Occupancy is derived live from active Checked In bookings; housekeeping status is tracked independently."
        action={
          <Link to="/rooms" className="text-[12px] text-[#A0A0A0] hover:text-[#F4F4F4] inline-flex items-center gap-1">
            View rooms <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        }
      >
        <div className="h-2.5 w-full rounded-[2px] overflow-hidden bg-[#1a1a1a] flex">
          {roomDistribution.map((seg) =>
            seg.count > 0 ? (
              <div
                key={seg.label}
                style={{ width: `${(seg.count / distTotal) * 100}%`, backgroundColor: seg.color }}
                title={`${seg.label}: ${seg.count}`}
              />
            ) : null
          )}
        </div>
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
          {roomDistribution.map((seg) => (
            <div key={seg.label} className="flex items-center justify-between border-b border-[#1c1c1c] pb-2">
              <span className="flex items-center gap-2 text-[12px] text-[#A0A0A0]">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: seg.color }} />
                {seg.label}
              </span>
              <span className="text-[13px] font-medium text-[#F4F4F4] tabular-nums">{seg.count}</span>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Charts Row */}
      <div className="grid lg:grid-cols-2 gap-6">
        <SectionCard title="Monthly collected revenue" subtitle="Last 6 months from recorded payments (INR)">
          {monthly_revenue.length === 0 ? (
            <EmptyState title="No payments yet" description="Collected revenue will appear here once payments are recorded." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthly_revenue} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#1c1c1c" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month_label" stroke="#757575" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis
                    stroke="#757575"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                  />
                  <Tooltip
                    cursor={{ fill: '#181818' }}
                    contentStyle={{ backgroundColor: '#101010', border: '1px solid #282828', borderRadius: 6, fontSize: 12 }}
                    labelStyle={{ color: '#A0A0A0' }}
                    formatter={(val: number) => [formatINR(val), 'Collected']}
                  />
                  <Bar dataKey="revenue" fill="#F4F4F4" radius={[2, 2, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <SectionCard title="14-day occupancy trend" subtitle="Daily occupied percentage against operational rooms">
          {occupancy_trend.length === 0 ? (
            <EmptyState title="No trend data" description="Add rooms and reservations to populate the occupancy trend." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={occupancy_trend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#1c1c1c" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" stroke="#757575" fontSize={11} tickLine={false} axisLine={false} minTickGap={16} />
                  <YAxis
                    stroke="#757575"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#101010', border: '1px solid #282828', borderRadius: 6, fontSize: 12 }}
                    labelStyle={{ color: '#A0A0A0' }}
                    formatter={(val: number) => [`${val}%`, 'Occupancy']}
                  />
                  <Line
                    type="monotone"
                    dataKey="occupancy_pct"
                    stroke="#34d399"
                    strokeWidth={2}
                    dot={{ r: 2, fill: '#34d399' }}
                    activeDot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Arrivals & Departures */}
      <div className="grid lg:grid-cols-2 gap-6">
        <SectionCard
          title="Upcoming arrivals"
          subtitle="Reserved stays arriving in the next 7 days"
          noPadding
          action={
            <Link to="/front-desk" className="text-[12px] text-[#A0A0A0] hover:text-[#F4F4F4]">
              Front desk
            </Link>
          }
        >
          {upcoming_arrivals.length === 0 ? (
            <EmptyState title="No upcoming arrivals" description="No pending reservations are scheduled within the next 7 days." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#1f1f1f] text-[11px] uppercase tracking-[0.06em] text-[#757575]">
                    <th className="py-2.5 px-5 font-medium">Guest</th>
                    <th className="py-2.5 px-3 font-medium">Room</th>
                    <th className="py-2.5 px-3 font-medium">Check-in</th>
                    <th className="py-2.5 px-5 font-medium text-right">Readiness</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a1a1a] text-[13px]">
                  {upcoming_arrivals.map((row) => (
                    <tr key={row.booking_id} className="hover:bg-[#141414]">
                      <td className="py-3 px-5">
                        <Link to={`/reservations/${row.booking_id}`} className="text-[#F4F4F4] hover:underline font-medium">
                          {row.guest_name}
                        </Link>
                      </td>
                      <td className="py-3 px-3 text-[#A0A0A0] tabular-nums">
                        {row.room_number} · {row.room_type}
                      </td>
                      <td className="py-3 px-3 text-[#A0A0A0] tabular-nums">{formatDate(row.check_in)}</td>
                      <td className="py-3 px-5 text-right">
                        <StatusTag status={row.room_operational_status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Upcoming departures"
          subtitle="Checked-in guests departing in the next 7 days"
          noPadding
          action={
            <Link to="/front-desk" className="text-[12px] text-[#A0A0A0] hover:text-[#F4F4F4]">
              Front desk
            </Link>
          }
        >
          {upcoming_departures.length === 0 ? (
            <EmptyState title="No upcoming departures" description="No in-house guests are scheduled to check out within 7 days." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#1f1f1f] text-[11px] uppercase tracking-[0.06em] text-[#757575]">
                    <th className="py-2.5 px-5 font-medium">Guest</th>
                    <th className="py-2.5 px-3 font-medium">Room</th>
                    <th className="py-2.5 px-3 font-medium">Check-out</th>
                    <th className="py-2.5 px-5 font-medium text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a1a1a] text-[13px]">
                  {upcoming_departures.map((row) => (
                    <tr key={row.booking_id} className="hover:bg-[#141414]">
                      <td className="py-3 px-5">
                        <Link to={`/reservations/${row.booking_id}`} className="text-[#F4F4F4] hover:underline font-medium">
                          {row.guest_name}
                        </Link>
                      </td>
                      <td className="py-3 px-3 text-[#A0A0A0] tabular-nums">{row.room_number}</td>
                      <td className="py-3 px-3 text-[#A0A0A0] tabular-nums">{formatDate(row.check_out)}</td>
                      <td className="py-3 px-5 text-right tabular-nums text-[#F4F4F4]">
                        {formatINR(row.balance_due)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Recent Reservations */}
      <SectionCard
        title="Recent reservations"
        subtitle="Latest bookings recorded in MariaDB"
        noPadding
        action={
          <Link to="/reservations" className="text-[12px] text-[#A0A0A0] hover:text-[#F4F4F4] inline-flex items-center gap-1">
            All reservations <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        }
      >
        {recent_reservations.length === 0 ? (
          <EmptyState
            title="No reservations yet"
            description="Create your first reservation to start tracking stays and revenue."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1f1f1f] text-[11px] uppercase tracking-[0.06em] text-[#757575]">
                  <th className="py-2.5 px-5 font-medium">ID</th>
                  <th className="py-2.5 px-3 font-medium">Guest</th>
                  <th className="py-2.5 px-3 font-medium">Room</th>
                  <th className="py-2.5 px-3 font-medium">Dates</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium">Payment</th>
                  <th className="py-2.5 px-5 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a1a1a] text-[13px]">
                {recent_reservations.map((b) => (
                  <tr key={b.booking_id} className="hover:bg-[#141414]">
                    <td className="py-3 px-5 tabular-nums text-[#757575]">#{b.booking_id}</td>
                    <td className="py-3 px-3">
                      <Link to={`/reservations/${b.booking_id}`} className="text-[#F4F4F4] font-medium hover:underline">
                        {b.guest_name}
                      </Link>
                    </td>
                    <td className="py-3 px-3 text-[#A0A0A0] tabular-nums">
                      {b.room_number} · {b.room_type}
                    </td>
                    <td className="py-3 px-3 text-[#A0A0A0] tabular-nums whitespace-nowrap">
                      {formatDate(b.check_in)} → {formatDate(b.check_out)}
                    </td>
                    <td className="py-3 px-3">
                      <StatusTag status={b.booking_status} />
                    </td>
                    <td className="py-3 px-3">
                      <StatusTag status={b.payment_status} dotOnly />
                    </td>
                    <td className="py-3 px-5 text-right tabular-nums text-[#F4F4F4]">
                      {formatINR(b.total_charge)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
