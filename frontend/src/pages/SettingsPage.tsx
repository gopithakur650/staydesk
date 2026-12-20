import React, { useEffect, useState, useCallback } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import type { StaffUser, UserRole } from '../types';
import { formatDate } from '../utils/format';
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
} from '../components/ui';

export function SettingsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    role: 'RECEPTIONIST' as UserRole,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadStaff = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const rows = await api.get<StaffUser[]>('/users');
      setStaff(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load staff directory.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.full_name.trim() || !form.email.trim() || form.password.length < 8) {
      setFormError('Name, valid email, and password (8+ characters) are required.');
      return;
    }

    setSaving(true);
    try {
      await api.post('/users', {
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
      });
      setModalOpen(false);
      setForm({ full_name: '', email: '', password: '', role: 'RECEPTIONIST' });
      await loadStaff();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create staff account.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (member: StaffUser) => {
    setError(null);
    try {
      await api.put(`/users/${member.user_id}`, { is_active: !member.is_active });
      await loadStaff();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update staff account.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <SectionCard title="Your account" subtitle="Active authenticated session details">
        <div className="grid sm:grid-cols-3 gap-4 text-[13px]">
          <div>
            <p className="text-[11px] text-[#757575]">Full name</p>
            <p className="text-[#F4F4F4] font-medium mt-0.5">{user?.full_name}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#757575]">Email</p>
            <p className="text-[#F4F4F4] mt-0.5">{user?.email}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#757575]">Role</p>
            <div className="mt-0.5">{user && <StatusTag status={user.role} />}</div>
          </div>
        </div>
      </SectionCard>

      {isAdmin && (
        <SectionCard
          title="Staff accounts"
          subtitle="Manage administrator and receptionist access (RBAC enforced in Express API)"
          noPadding
          action={
            <Button variant="primary" size="sm" onClick={() => { setFormError(null); setModalOpen(true); }}>
              <Plus className="w-3.5 h-3.5" /> Add staff
            </Button>
          }
        >
          {error && <div className="p-4"><ErrorBanner message={error} /></div>}
          {loading ? (
            <LoadingState label="Loading staff accounts..." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-[#1f1f1f] text-[11px] uppercase tracking-[0.06em] text-[#757575]">
                  <tr>
                    <th className="py-3 px-5 font-medium">Name</th>
                    <th className="py-3 px-3 font-medium">Email</th>
                    <th className="py-3 px-3 font-medium">Role</th>
                    <th className="py-3 px-3 font-medium">Created</th>
                    <th className="py-3 px-3 font-medium">Status</th>
                    <th className="py-3 px-5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a1a1a]">
                  {staff.map((m) => (
                    <tr key={m.user_id}>
                      <td className="py-3 px-5 text-[#F4F4F4] font-medium">{m.full_name}</td>
                      <td className="py-3 px-3 text-[#A0A0A0]">{m.email}</td>
                      <td className="py-3 px-3">
                        <StatusTag status={m.role} />
                      </td>
                      <td className="py-3 px-3 text-[#757575] tabular-nums">
                        {formatDate(m.created_at)}
                      </td>
                      <td className="py-3 px-3 text-[#A0A0A0]">
                        {m.is_active ? 'Active' : 'Disabled'}
                      </td>
                      <td className="py-3 px-5 text-right">
                        {m.user_id !== user?.user_id && (
                          <Button variant="secondary" size="sm" onClick={() => handleToggleActive(m)}>
                            {m.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      <SectionCard title="Database & architecture summary" subtitle="Core invariants guaranteed by StayDesk + MariaDB">
        <ul className="space-y-2 text-[13px] text-[#A0A0A0] list-disc pl-5">
          <li>Normalized to Third Normal Form (3NF) across 8 InnoDB tables with utf8mb4 encoding.</li>
          <li>Reservation creation uses <code className="text-[#F4F4F4]">sp_create_reservation</code> with <code className="text-[#F4F4F4]">SELECT ... FOR UPDATE</code> row locking.</li>
          <li>Check-out and invoice generation run atomically inside <code className="text-[#F4F4F4]">sp_checkout_booking</code>.</li>
          <li>Booking status and room/date modifications are logged automatically by MariaDB triggers into <code className="text-[#F4F4F4]">booking_audit</code>.</li>
          <li>Agreed <code className="text-[#F4F4F4]">nightly_rate</code> is snapshotted per booking so category price updates never alter historical invoices.</li>
        </ul>
      </SectionCard>

      <Modal open={modalOpen} title="Add Staff Account" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreateStaff} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          <Field label="Full name" required>
            <Input
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              placeholder="e.g. Suresh Menon"
            />
          </Field>
          <Field label="Email address" required>
            <Input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="suresh@staydesk.local"
            />
          </Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Temporary password" required hint="Min 8 chars">
              <Input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </Field>
            <Field label="Role" required>
              <Select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
              >
                <option value="RECEPTIONIST">RECEPTIONIST</option>
                <option value="ADMIN">ADMIN</option>
              </Select>
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Creating...' : 'Create account'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
