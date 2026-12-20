import React, { useEffect, useState, useCallback } from 'react';
import {
  Search,
  Plus,
  LayoutGrid,
  List,
  Pencil,
  Trash2,
  Tags,
  Eye,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import type { Room, RoomType, OperationalStatus } from '../types';
import { formatINR, formatDate } from '../utils/format';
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
  EmptyState,
} from '../components/ui';

export function RoomsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [opFilter, setOpFilter] = useState('');
  const [occFilter, setOccFilter] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  // Modals
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [roomForm, setRoomForm] = useState({
    room_number: '',
    type_id: '',
    floor: '1',
    operational_status: 'Clean' as OperationalStatus,
    is_active: true,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [detailRoom, setDetailRoom] = useState<Room | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Room | null>(null);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [editingType, setEditingType] = useState<RoomType | null>(null);
  const [typeForm, setTypeForm] = useState({ type_name: '', capacity: '2', base_price: '', description: '' });
  const [typeError, setTypeError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (typeFilter) qs.set('type_id', typeFilter);
      if (opFilter) qs.set('operational_status', opFilter);
      if (occFilter) qs.set('occupancy_status', occFilter);
      if (showInactive) qs.set('include_inactive', 'true');

      const [roomRows, typeRows] = await Promise.all([
        api.get<Room[]>(`/rooms?${qs.toString()}`),
        api.get<RoomType[]>('/room-types'),
      ]);
      setRooms(roomRows);
      setRoomTypes(typeRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load rooms.');
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, opFilter, occFilter, showInactive]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openAddRoom = () => {
    setEditingRoom(null);
    setRoomForm({
      room_number: '',
      type_id: roomTypes[0] ? String(roomTypes[0].type_id) : '',
      floor: '1',
      operational_status: 'Clean',
      is_active: true,
    });
    setFormError(null);
    setRoomModalOpen(true);
  };

  const openEditRoom = (room: Room) => {
    setEditingRoom(room);
    setRoomForm({
      room_number: room.room_number,
      type_id: String(room.type_id),
      floor: String(room.floor),
      operational_status: room.operational_status,
      is_active: Boolean(room.is_active),
    });
    setFormError(null);
    setRoomModalOpen(true);
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!roomForm.room_number.trim() || !roomForm.type_id) {
      setFormError('Room number and category are required.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        room_number: roomForm.room_number.trim(),
        type_id: Number(roomForm.type_id),
        floor: Number(roomForm.floor),
        operational_status: roomForm.operational_status,
        is_active: roomForm.is_active,
      };
      if (editingRoom) {
        await api.put(`/rooms/${editingRoom.room_id}`, payload);
      } else {
        await api.post('/rooms', payload);
      }
      setRoomModalOpen(false);
      loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save room.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (room: Room, status: OperationalStatus) => {
    setActionError(null);
    try {
      await api.put(`/rooms/${room.room_id}`, { operational_status: status });
      loadData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update room status.');
    }
  };

  const handleOpenDetail = async (room: Room) => {
    setActionError(null);
    try {
      const detail = await api.get<Room>(`/rooms/${room.room_id}`);
      setDetailRoom(detail);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not load room details.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    setActionError(null);
    try {
      await api.delete(`/rooms/${deleteTarget.room_id}`);
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete room.');
      setDeleteTarget(null);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setTypeError(null);
    if (!typeForm.type_name.trim() || Number(typeForm.base_price) <= 0 || Number(typeForm.capacity) <= 0) {
      setTypeError('Name, positive capacity, and positive base price are required.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        type_name: typeForm.type_name.trim(),
        capacity: Number(typeForm.capacity),
        base_price: Number(typeForm.base_price),
        description: typeForm.description.trim() || null,
      };
      if (editingType) {
        await api.put(`/room-types/${editingType.type_id}`, payload);
      } else {
        await api.post('/room-types', payload);
      }
      setEditingType(null);
      setTypeForm({ type_name: '', capacity: '2', base_price: '', description: '' });
      loadData();
    } catch (err) {
      setTypeError(err instanceof Error ? err.message : 'Failed to save category.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCategory = async (typeId: number) => {
    setTypeError(null);
    try {
      await api.delete(`/room-types/${typeId}`);
      loadData();
    } catch (err) {
      setTypeError(err instanceof Error ? err.message : 'Failed to delete category.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-[#757575] absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Search room number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>
          <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="w-36">
            <option value="">All categories</option>
            {roomTypes.map((t) => (
              <option key={t.type_id} value={t.type_id}>
                {t.type_name}
              </option>
            ))}
          </Select>
          <Select value={opFilter} onChange={(e) => setOpFilter(e.target.value)} className="w-36">
            <option value="">All readiness</option>
            <option value="Clean">Clean</option>
            <option value="Dirty">Dirty</option>
            <option value="Maintenance">Maintenance</option>
          </Select>
          <Select value={occFilter} onChange={(e) => setOccFilter(e.target.value)} className="w-36">
            <option value="">All occupancy</option>
            <option value="Vacant">Vacant</option>
            <option value="Occupied">Occupied</option>
          </Select>
          {isAdmin && (
            <label className="inline-flex items-center gap-1.5 text-[12px] text-[#A0A0A0] px-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
                className="accent-[#34d399]"
              />
              Show archived
            </label>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex border border-[#282828] rounded-[6px] overflow-hidden bg-[#101010]">
            <button
              onClick={() => setViewMode('list')}
              className={`p-2 ${viewMode === 'list' ? 'bg-[#202020] text-[#F4F4F4]' : 'text-[#757575] hover:text-[#F4F4F4]'}`}
              aria-label="List view"
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`p-2 border-l border-[#282828] ${viewMode === 'grid' ? 'bg-[#202020] text-[#F4F4F4]' : 'text-[#757575] hover:text-[#F4F4F4]'}`}
              aria-label="Grid view"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
          </div>
          {isAdmin && (
            <>
              <Button variant="secondary" onClick={() => { setCategoriesOpen(true); setTypeError(null); }}>
                <Tags className="w-3.5 h-3.5" /> Categories
              </Button>
              <Button variant="primary" onClick={openAddRoom}>
                <Plus className="w-3.5 h-3.5" /> Add room
              </Button>
            </>
          )}
        </div>
      </div>

      {actionError && <ErrorBanner message={actionError} />}
      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {loading ? (
        <LoadingState label="Loading rooms..." />
      ) : rooms.length === 0 ? (
        <SectionCard>
          <EmptyState
            title="No rooms match your filters"
            description="Adjust the search or filters, or add a new room if inventory is empty."
          />
        </SectionCard>
      ) : viewMode === 'list' ? (
        <SectionCard noPadding>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1f1f1f] text-[11px] uppercase tracking-[0.06em] text-[#757575]">
                  <th className="py-3 px-5 font-medium">Room</th>
                  <th className="py-3 px-3 font-medium">Floor</th>
                  <th className="py-3 px-3 font-medium">Category</th>
                  <th className="py-3 px-3 font-medium">Capacity</th>
                  <th className="py-3 px-3 font-medium">Nightly Rate</th>
                  <th className="py-3 px-3 font-medium">Readiness</th>
                  <th className="py-3 px-3 font-medium">Occupancy</th>
                  <th className="py-3 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a1a1a] text-[13px]">
                {rooms.map((room) => (
                  <tr key={room.room_id} className="hover:bg-[#141414]">
                    <td className="py-3 px-5 font-semibold text-[#F4F4F4] tabular-nums">
                      {room.room_number}
                      {!room.is_active && (
                        <span className="ml-2 text-[10px] font-medium uppercase tracking-[0.06em] px-1.5 py-0.5 rounded-[3px] border border-[#3a3a3a] text-[#757575]">
                          Archived
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-[#A0A0A0] tabular-nums">Floor {room.floor}</td>
                    <td className="py-3 px-3 text-[#F4F4F4]">{room.type_name}</td>
                    <td className="py-3 px-3 text-[#A0A0A0] tabular-nums">{room.capacity} guests</td>
                    <td className="py-3 px-3 text-[#F4F4F4] tabular-nums">{formatINR(room.base_price)}</td>
                    <td className="py-3 px-3">
                      <Select
                        aria-label={`Readiness for room ${room.room_number}`}
                        value={room.operational_status}
                        onChange={(e) => handleQuickStatus(room, e.target.value as OperationalStatus)}
                        className="h-7 text-[12px] w-32"
                      >
                        <option value="Clean">Clean</option>
                        <option value="Dirty">Dirty</option>
                        <option value="Maintenance">Maintenance</option>
                      </Select>
                    </td>
                    <td className="py-3 px-3">
                      <StatusTag status={room.occupancy_status} />
                      {room.current_guest_name && (
                        <span className="block text-[11px] text-[#757575] mt-0.5 truncate max-w-[140px]">
                          {room.current_guest_name}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button variant="ghost" size="sm" onClick={() => handleOpenDetail(room)} title="Room details">
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        {isAdmin && (
                          <>
                            <Button variant="ghost" size="sm" onClick={() => openEditRoom(room)} title="Edit room">
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDeleteTarget(room)}
                              title="Delete unused room"
                              className="hover:text-[#e05252]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 border border-[#282828] rounded-[6px] overflow-hidden bg-[#282828] gap-px">
          {rooms.map((room) => (
            <button
              key={room.room_id}
              onClick={() => handleOpenDetail(room)}
              className="bg-[#101010] hover:bg-[#151515] p-4 text-left transition-colors flex flex-col justify-between min-h-[132px]"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[18px] font-semibold text-[#F4F4F4] tabular-nums">{room.room_number}</span>
                <StatusTag status={room.occupancy_status} />
              </div>
              <div className="mt-3">
                <p className="text-[12px] text-[#A0A0A0]">{room.type_name}</p>
                <p className="text-[12px] text-[#757575] tabular-nums mt-0.5">{formatINR(room.base_price, true)} / night</p>
              </div>
              <div className="mt-3 pt-2 border-t border-[#1c1c1c] flex items-center justify-between">
                <StatusTag status={room.operational_status} dotOnly />
                <span className="text-[11px] text-[#757575]">F{room.floor}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Add/Edit Room Modal */}
      <Modal
        open={roomModalOpen}
        title={editingRoom ? `Edit Room ${editingRoom.room_number}` : 'Add New Room'}
        onClose={() => setRoomModalOpen(false)}
      >
        <form onSubmit={handleSaveRoom} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          <div className="grid grid-cols-2 gap-4">
            <Field label="Room number" required>
              <Input
                value={roomForm.room_number}
                onChange={(e) => setRoomForm({ ...roomForm, room_number: e.target.value })}
                placeholder="e.g. 401"
              />
            </Field>
            <Field label="Floor" required>
              <Input
                type="number"
                min={0}
                value={roomForm.floor}
                onChange={(e) => setRoomForm({ ...roomForm, floor: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Room category" required>
            <Select
              value={roomForm.type_id}
              onChange={(e) => setRoomForm({ ...roomForm, type_id: e.target.value })}
            >
              <option value="">Select category...</option>
              {roomTypes.map((t) => (
                <option key={t.type_id} value={t.type_id}>
                  {t.type_name} ({formatINR(t.base_price, true)} · max {t.capacity})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Operational status">
            <Select
              value={roomForm.operational_status}
              onChange={(e) =>
                setRoomForm({ ...roomForm, operational_status: e.target.value as OperationalStatus })
              }
            >
              <option value="Clean">Clean</option>
              <option value="Dirty">Dirty</option>
              <option value="Maintenance">Maintenance</option>
            </Select>
          </Field>
          {editingRoom && (
            <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[6px] border border-[#282828] bg-[#0c0c0c] cursor-pointer">
              <div>
                <p className="text-[13px] font-medium text-[#F4F4F4]">Active room</p>
                <p className="text-[11px] text-[#757575]">
                  Uncheck to archive rooms with booking history instead of deleting them.
                </p>
              </div>
              <input
                type="checkbox"
                checked={roomForm.is_active}
                onChange={(e) => setRoomForm({ ...roomForm, is_active: e.target.checked })}
                className="w-4 h-4 accent-[#34d399]"
              />
            </label>
          )}
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setRoomModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving...' : editingRoom ? 'Save changes' : 'Create room'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Room Detail Modal */}
      <Modal
        open={Boolean(detailRoom)}
        title={detailRoom ? `Room ${detailRoom.room_number} — ${detailRoom.type_name}` : ''}
        subtitle={detailRoom ? `Floor ${detailRoom.floor} · Max ${detailRoom.capacity} guests · ${formatINR(detailRoom.base_price)} / night` : ''}
        onClose={() => setDetailRoom(null)}
        maxWidth="max-w-2xl"
      >
        {detailRoom && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              <StatusTag status={detailRoom.operational_status} />
              <StatusTag status={detailRoom.occupancy_status} />
            </div>
            {detailRoom.type_description && (
              <p className="text-[13px] text-[#A0A0A0]">{detailRoom.type_description}</p>
            )}
            <div>
              <h4 className="text-[12px] uppercase tracking-[0.06em] text-[#757575] mb-2">
                Recent booking history
              </h4>
              {!detailRoom.recent_bookings || detailRoom.recent_bookings.length === 0 ? (
                <p className="text-[13px] text-[#757575] py-4 border border-[#1f1f1f] rounded-[6px] text-center">
                  No reservations recorded for this room yet.
                </p>
              ) : (
                <div className="border border-[#1f1f1f] rounded-[6px] overflow-hidden">
                  <table className="w-full text-left text-[12px]">
                    <thead className="bg-[#0c0c0c] text-[#757575] border-b border-[#1f1f1f]">
                      <tr>
                        <th className="py-2 px-3 font-medium">Guest</th>
                        <th className="py-2 px-3 font-medium">Dates</th>
                        <th className="py-2 px-3 font-medium">Rate</th>
                        <th className="py-2 px-3 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1a1a1a]">
                      {detailRoom.recent_bookings.map((b) => (
                        <tr key={b.booking_id}>
                          <td className="py-2 px-3 text-[#F4F4F4]">{b.guest_name}</td>
                          <td className="py-2 px-3 text-[#A0A0A0] tabular-nums">
                            {formatDate(b.check_in)} → {formatDate(b.check_out)}
                          </td>
                          <td className="py-2 px-3 text-[#A0A0A0] tabular-nums">{formatINR(b.nightly_rate, true)}</td>
                          <td className="py-2 px-3 text-right">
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

      {/* Room Categories Modal */}
      <Modal
        open={categoriesOpen}
        title="Room Categories"
        subtitle="Updating a category base price applies only to future reservations."
        onClose={() => { setCategoriesOpen(false); setEditingType(null); }}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-5">
          {typeError && <ErrorBanner message={typeError} />}

          <div className="border border-[#1f1f1f] rounded-[6px] overflow-hidden">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-[#0c0c0c] text-[11px] uppercase tracking-[0.06em] text-[#757575] border-b border-[#1f1f1f]">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Category</th>
                  <th className="py-2.5 px-3 font-medium">Capacity</th>
                  <th className="py-2.5 px-3 font-medium">Base Price</th>
                  <th className="py-2.5 px-3 font-medium">Rooms</th>
                  <th className="py-2.5 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a1a1a]">
                {roomTypes.map((t) => (
                  <tr key={t.type_id}>
                    <td className="py-2.5 px-4 font-medium text-[#F4F4F4]">{t.type_name}</td>
                    <td className="py-2.5 px-3 text-[#A0A0A0] tabular-nums">{t.capacity}</td>
                    <td className="py-2.5 px-3 text-[#F4F4F4] tabular-nums">{formatINR(t.base_price)}</td>
                    <td className="py-2.5 px-3 text-[#A0A0A0] tabular-nums">{t.room_count ?? 0}</td>
                    <td className="py-2.5 px-4 text-right">
                      <div className="inline-flex gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingType(t);
                            setTypeForm({
                              type_name: t.type_name,
                              capacity: String(t.capacity),
                              base_price: String(t.base_price),
                              description: t.description || '',
                            });
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="hover:text-[#e05252]"
                          onClick={() => handleDeleteCategory(t.type_id)}
                        >
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form onSubmit={handleSaveCategory} className="space-y-3 border-t border-[#1f1f1f] pt-4">
            <h4 className="text-[12px] font-medium text-[#F4F4F4]">
              {editingType ? `Edit "${editingType.type_name}"` : 'Add new category'}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="Name" required>
                <Input
                  value={typeForm.type_name}
                  onChange={(e) => setTypeForm({ ...typeForm, type_name: e.target.value })}
                  placeholder="e.g. Presidential"
                />
              </Field>
              <Field label="Capacity" required>
                <Input
                  type="number"
                  min={1}
                  max={12}
                  value={typeForm.capacity}
                  onChange={(e) => setTypeForm({ ...typeForm, capacity: e.target.value })}
                />
              </Field>
              <Field label="Base price (₹)" required>
                <Input
                  type="number"
                  min={1}
                  step="0.01"
                  value={typeForm.base_price}
                  onChange={(e) => setTypeForm({ ...typeForm, base_price: e.target.value })}
                  placeholder="5500"
                />
              </Field>
            </div>
            <Field label="Description">
              <Textarea
                rows={2}
                value={typeForm.description}
                onChange={(e) => setTypeForm({ ...typeForm, description: e.target.value })}
                placeholder="Brief category details"
              />
            </Field>
            <div className="flex justify-end gap-2">
              {editingType && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setEditingType(null);
                    setTypeForm({ type_name: '', capacity: '2', base_price: '', description: '' });
                  }}
                >
                  Cancel edit
                </Button>
              )}
              <Button type="submit" variant="primary" disabled={saving}>
                {editingType ? 'Update category' : 'Add category'}
              </Button>
            </div>
          </form>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete Room ${deleteTarget?.room_number}?`}
        message="Rooms with booking history cannot be deleted due to foreign key integrity. Only unused rooms can be permanently removed."
        confirmLabel="Delete room"
        danger
        busy={saving}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
