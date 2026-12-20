import React, { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  BedDouble,
  Users,
  CalendarRange,
  ConciergeBell,
  CreditCard,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  Plus,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutGrid },
  { to: '/rooms', label: 'Rooms', icon: BedDouble },
  { to: '/guests', label: 'Guests', icon: Users },
  { to: '/reservations', label: 'Reservations', icon: CalendarRange },
  { to: '/front-desk', label: 'Front desk', icon: ConciergeBell },
  { to: '/payments', label: 'Payments', icon: CreditCard },
  { to: '/reports', label: 'Reports', icon: BarChart3, adminOnly: true },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const PAGE_TITLES: Array<{ match: string; title: string; subtitle: string }> = [
  { match: '/reservations/new', title: 'New Reservation', subtitle: 'Check live room availability and confirm booking' },
  { match: '/reservations/', title: 'Reservation Detail', subtitle: 'Stay summary, billing ledger, and audit trail' },
  { match: '/invoices/', title: 'Invoice', subtitle: 'Finalized billing document' },
  { match: '/rooms', title: 'Rooms', subtitle: 'Inventory, room categories, and housekeeping status' },
  { match: '/guests', title: 'Guests', subtitle: 'Guest directory and historical stays' },
  { match: '/reservations', title: 'Reservations', subtitle: 'All bookings with conflict-free date validation' },
  { match: '/front-desk', title: 'Front desk', subtitle: 'Arrivals, departures, in-house stays, and housekeeping' },
  { match: '/payments', title: 'Payments', subtitle: 'Manual payment records and generated invoices' },
  { match: '/reports', title: 'Reports', subtitle: 'SQL-aggregated revenue, occupancy, and guest analytics' },
  { match: '/settings', title: 'Settings', subtitle: 'Account details, staff roles, and system policy' },
  { match: '/', title: 'Overview', subtitle: 'Live property snapshot from MariaDB' },
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const todayFormatted = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const pageMeta =
    PAGE_TITLES.find((p) =>
      p.match === '/'
        ? location.pathname === '/'
        : location.pathname.startsWith(p.match)
    ) || PAGE_TITLES[PAGE_TITLES.length - 1];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || user?.role === 'ADMIN');

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#080808] border-r border-[#1f1f1f]">
      <div className="h-14 px-5 flex items-center justify-between border-b border-[#1f1f1f]">
        <BrandMark />
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1 text-[#757575] hover:text-[#F4F4F4]"
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto" aria-label="Primary Navigation">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-[13px] font-medium transition-colors ${
                  isActive
                    ? 'bg-[#161616] text-[#F4F4F4] border border-[#282828]'
                    : 'text-[#8c8c8c] hover:text-[#F4F4F4] hover:bg-[#101010] border border-transparent'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#1f1f1f] space-y-2">
        <div className="px-3 py-2 rounded-[6px] bg-[#101010] border border-[#1f1f1f]">
          <p className="text-[12px] font-medium text-[#F4F4F4] truncate">{user?.full_name}</p>
          <p className="text-[11px] text-[#757575] truncate mt-0.5">{user?.role}</p>
        </div>
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-[13px] font-medium text-[#8c8c8c] hover:text-[#e05252] hover:bg-[#161010] transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#080808] text-[#F4F4F4]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-56 shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-black/75" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-60 h-full">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 px-4 sm:px-6 border-b border-[#1f1f1f] bg-[#080808]/95 sticky top-0 z-30 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-[6px] border border-[#282828] text-[#A0A0A0] hover:text-[#F4F4F4]"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-[14px] font-semibold text-[#F4F4F4] tracking-[-0.01em] truncate">
                {pageMeta.title}
              </h1>
              <p className="hidden sm:block text-[11px] text-[#757575] truncate">{pageMeta.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-[12px] text-[#757575] tabular-nums">
              {todayFormatted}
            </span>
            {location.pathname !== '/reservations/new' && (
              <Button variant="primary" size="sm" onClick={() => navigate('/reservations/new')}>
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">New reservation</span>
              </Button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 py-6 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
