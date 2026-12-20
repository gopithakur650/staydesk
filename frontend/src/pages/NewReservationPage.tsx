import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ArrowLeft, ArrowRight, Search, UserPlus } from 'lucide-react';
import { api } from '../services/api';
import type { Guest, AvailableRoom } from '../types';
import { formatINR, formatDate, toISODate, addDaysISO } from '../utils/format';
import {
  Button,
  Input,
  Field,
  Textarea,
  SectionCard,
  StatusTag,
  ErrorBanner,
} from '../components/ui';

const STEPS = [
  { id: 1, title: 'Guest' },
  { id: 2, title: 'Dates & party' },
  { id: 3, title: 'Select room' },
  { id: 4, title: 'Review & confirm' },
];

export function NewReservationPage() {
  const navigate = useNavigate();
  const today = toISODate();

  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);

  // Step 1: Guest selection or quick inline registration
  const [guestSearch, setGuestSearch] = useState('');
  const [guests, setGuests] = useState<Guest[]>([]);
  const [selectedGuest, setSelectedGuest] = useState<Guest | null>(null);
  const [newGuestMode, setNewGuestMode] = useState(false);
  const [newGuest, setNewGuest] = useState({ full_name: '', phone: '', email: '', address: '' });
  const [creatingGuest, setCreatingGuest] = useState(false);

  // Step 2: Stay dates
  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState(addDaysISO(today, 2));
  const [guestCount, setGuestCount] = useState(2);

  // Step 3: Available rooms
  const [availableRooms, setAvailableRooms] = useState<AvailableRoom[]>([]);
  const [searchingRooms, setSearchingRooms] = useState(false);
  const [nights, setNights] = useState(2);
  const [selectedRoom, setSelectedRoom] = useState<AvailableRoom | null>(null);

  // Step 4: Notes & confirm
  const [notes, setNotes] = useState('');
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const qs = guestSearch.trim() ? `?search=${encodeURIComponent(guestSearch.trim())}` : '';
    api
      .get<Guest[]>(`/guests${qs}`)
      .then((rows) => setGuests(rows))
      .catch(() => setGuests([]));
  }, [guestSearch]);

  const handleRegisterGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newGuest.full_name.trim().length < 2 || newGuest.phone.trim().length < 7) {
      setError('Full name and a valid phone number are required.');
      return;
    }
    setCreatingGuest(true);
    try {
      const created = await api.post<Guest>('/guests', {
        full_name: newGuest.full_name.trim(),
        phone: newGuest.phone.trim(),
        email: newGuest.email.trim() || null,
        address: newGuest.address.trim() || null,
      });
      setSelectedGuest(created);
      setNewGuestMode(false);
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register guest.');
    } finally {
      setCreatingGuest(false);
    }
  };

  const handleSearchAvailability = async () => {
    setError(null);
    if (!checkIn || !checkOut || checkOut <= checkIn) {
      setError('Check-out date must be later than check-in date.');
      return;
    }
    if (guestCount < 1) {
      setError('At least 1 guest is required.');
      return;
    }

    setSearchingRooms(true);
    setSelectedRoom(null);
    try {
      const res = await api.get<{
        nights: number;
        rooms: AvailableRoom[];
      }>(`/bookings/availability?check_in=${checkIn}&check_out=${checkOut}&guest_count=${guestCount}`);
      setAvailableRooms(res.rooms);
      setNights(res.nights);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to search available rooms.');
    } finally {
      setSearchingRooms(false);
    }
  };

  const handleConfirmBooking = async () => {
    if (!selectedGuest || !selectedRoom) return;
    setError(null);
    setConfirming(true);
    try {
      const created = await api.post<{ booking_id: number }>('/bookings', {
        guest_id: selectedGuest.guest_id,
        room_id: selectedRoom.room_id,
        check_in: checkIn,
        check_out: checkOut,
        guest_count: guestCount,
        notes: notes.trim() || null,
      });
      navigate(`/reservations/${created.booking_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm reservation.');
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={() => navigate('/reservations')}>
          <ArrowLeft className="w-3.5 h-3.5" /> Back to reservations
        </Button>
      </div>

      {/* Stepper */}
      <ol className="grid grid-cols-4 border border-[#282828] rounded-[6px] overflow-hidden bg-[#282828] gap-px">
        {STEPS.map((s) => {
          const active = step === s.id;
          const done = step > s.id;
          return (
            <li
              key={s.id}
              className={`px-3 sm:px-4 py-3 flex items-center gap-2 text-[12px] ${
                active ? 'bg-[#161616] text-[#F4F4F4]' : done ? 'bg-[#101010] text-[#34d399]' : 'bg-[#0c0c0c] text-[#757575]'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-medium shrink-0 border ${
                  active
                    ? 'border-[#F4F4F4] text-[#F4F4F4]'
                    : done
                    ? 'border-[#34d399] bg-[#0b1f18] text-[#34d399]'
                    : 'border-[#282828] text-[#757575]'
                }`}
              >
                {done ? <Check className="w-3 h-3" /> : s.id}
              </span>
              <span className="truncate font-medium hidden sm:inline">{s.title}</span>
            </li>
          );
        })}
      </ol>

      {error && <ErrorBanner message={error} />}

      {/* Step 1: Guest */}
      {step === 1 && (
        <SectionCard
          title="Step 1 — Select or register a guest"
          subtitle="Pick an existing guest from MariaDB or register a new profile inline."
          action={
            <Button variant="secondary" size="sm" onClick={() => { setNewGuestMode((p) => !p); setError(null); }}>
              <UserPlus className="w-3.5 h-3.5" />
              {newGuestMode ? 'Select existing' : 'New guest'}
            </Button>
          }
        >
          {newGuestMode ? (
            <form onSubmit={handleRegisterGuest} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="Full name" required>
                  <Input
                    value={newGuest.full_name}
                    onChange={(e) => setNewGuest({ ...newGuest, full_name: e.target.value })}
                    placeholder="e.g. Meera Nair"
                  />
                </Field>
                <Field label="Phone number" required>
                  <Input
                    value={newGuest.phone}
                    onChange={(e) => setNewGuest({ ...newGuest, phone: e.target.value })}
                    placeholder="+91 98200 12345"
                  />
                </Field>
              </div>
              <Field label="Email address">
                <Input
                  type="email"
                  value={newGuest.email}
                  onChange={(e) => setNewGuest({ ...newGuest, email: e.target.value })}
                  placeholder="guest@example.com"
                />
              </Field>
              <Field label="Address">
                <Textarea
                  rows={2}
                  value={newGuest.address}
                  onChange={(e) => setNewGuest({ ...newGuest, address: e.target.value })}
                  placeholder="City, State"
                />
              </Field>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setNewGuestMode(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={creatingGuest}>
                  {creatingGuest ? 'Saving...' : 'Save & continue'}
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#757575] absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  placeholder="Search guest by name, phone, or email..."
                  value={guestSearch}
                  onChange={(e) => setGuestSearch(e.target.value)}
                  className="pl-8"
                />
              </div>

              <div className="max-h-72 overflow-y-auto border border-[#1f1f1f] rounded-[6px] divide-y divide-[#1a1a1a]">
                {guests.length === 0 ? (
                  <p className="p-6 text-center text-[13px] text-[#757575]">
                    No matching guests found. Register a new guest using the button above.
                  </p>
                ) : (
                  guests.map((g) => {
                    const selected = selectedGuest?.guest_id === g.guest_id;
                    return (
                      <button
                        key={g.guest_id}
                        type="button"
                        onClick={() => setSelectedGuest(g)}
                        className={`w-full px-4 py-3 text-left flex items-center justify-between transition-colors ${
                          selected ? 'bg-[#1a1a1a]' : 'hover:bg-[#141414]'
                        }`}
                      >
                        <div>
                          <p className="text-[13px] font-medium text-[#F4F4F4]">{g.full_name}</p>
                          <p className="text-[12px] text-[#757575] tabular-nums">
                            {g.phone}{g.email ? ` · ${g.email}` : ''}
                          </p>
                        </div>
                        {selected && (
                          <span className="text-[11px] font-medium text-[#34d399]">Selected</span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="flex justify-end">
                <Button
                  variant="primary"
                  disabled={!selectedGuest}
                  onClick={() => setStep(2)}
                >
                  Continue <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          )}
        </SectionCard>
      )}

      {/* Step 2: Dates & guests */}
      {step === 2 && (
        <SectionCard
          title="Step 2 — Choose dates & party size"
          subtitle="Check-out dates are exclusive so consecutive non-overlapping reservations are permitted."
        >
          <div className="space-y-5">
            <div className="grid sm:grid-cols-3 gap-4">
              <Field label="Check-in date" required>
                <Input
                  type="date"
                  value={checkIn}
                  onChange={(e) => setCheckIn(e.target.value)}
                />
              </Field>
              <Field label="Check-out date" required>
                <Input
                  type="date"
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                />
              </Field>
              <Field label="Number of guests" required>
                <Input
                  type="number"
                  min={1}
                  max={12}
                  value={guestCount}
                  onChange={(e) => setGuestCount(Number(e.target.value))}
                />
              </Field>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button variant="secondary" onClick={() => setStep(1)}>
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </Button>
              <Button variant="primary" onClick={handleSearchAvailability} disabled={searchingRooms}>
                {searchingRooms ? 'Checking MariaDB...' : 'Search available rooms'}
                {!searchingRooms && <ArrowRight className="w-3.5 h-3.5" />}
              </Button>
            </div>
          </div>
        </SectionCard>
      )}

      {/* Step 3: Select Available Room */}
      {step === 3 && (
        <SectionCard
          title={`Step 3 — Available rooms (${availableRooms.length})`}
          subtitle={`${formatDate(checkIn)} → ${formatDate(checkOut)} · ${nights} ${nights === 1 ? 'night' : 'nights'} · ${guestCount} guests`}
        >
          <div className="space-y-5">
            {availableRooms.length === 0 ? (
              <div className="py-10 text-center border border-[#1f1f1f] rounded-[6px]">
                <p className="text-[14px] font-medium text-[#F4F4F4]">No rooms available</p>
                <p className="text-[13px] text-[#757575] mt-1">
                  All matching rooms are reserved, under maintenance, or below the requested capacity.
                </p>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {availableRooms.map((room) => {
                  const active = selectedRoom?.room_id === room.room_id;
                  return (
                    <button
                      key={room.room_id}
                      type="button"
                      onClick={() => setSelectedRoom(room)}
                      className={`p-4 rounded-[6px] border text-left transition-colors ${
                        active
                          ? 'bg-[#161616] border-[#F4F4F4]'
                          : 'bg-[#0c0c0c] border-[#282828] hover:border-[#444444]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[16px] font-semibold text-[#F4F4F4] tabular-nums">
                            Room {room.room_number}
                          </p>
                          <p className="text-[12px] text-[#A0A0A0] mt-0.5">
                            {room.type_name} · Floor {room.floor} · Max {room.capacity}
                          </p>
                        </div>
                        <StatusTag status={room.operational_status} />
                      </div>
                      <div className="mt-4 pt-3 border-t border-[#1f1f1f] flex items-baseline justify-between">
                        <span className="text-[12px] text-[#757575] tabular-nums">
                          {formatINR(room.base_price)} / night
                        </span>
                        <span className="text-[14px] font-semibold text-[#F4F4F4] tabular-nums">
                          {formatINR(room.estimated_total)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <Button variant="secondary" onClick={() => setStep(2)}>
                <ArrowLeft className="w-3.5 h-3.5" /> Change dates
              </Button>
              <Button variant="primary" disabled={!selectedRoom} onClick={() => setStep(4)}>
                Review booking <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </SectionCard>
      )}

      {/* Step 4: Review & Confirm */}
      {step === 4 && selectedGuest && selectedRoom && (
        <SectionCard
          title="Step 4 — Review & confirm reservation"
          subtitle="Submission executes sp_create_reservation with SELECT ... FOR UPDATE row locking inside a transaction."
        >
          <div className="space-y-5">
            <div className="grid sm:grid-cols-2 border border-[#1f1f1f] rounded-[6px] overflow-hidden bg-[#1f1f1f] gap-px">
              <div className="bg-[#0c0c0c] p-4 space-y-1">
                <p className="text-[11px] uppercase tracking-[0.06em] text-[#757575]">Guest</p>
                <p className="text-[14px] font-medium text-[#F4F4F4]">{selectedGuest.full_name}</p>
                <p className="text-[12px] text-[#A0A0A0] tabular-nums">{selectedGuest.phone}</p>
              </div>
              <div className="bg-[#0c0c0c] p-4 space-y-1">
                <p className="text-[11px] uppercase tracking-[0.06em] text-[#757575]">Room</p>
                <p className="text-[14px] font-medium text-[#F4F4F4] tabular-nums">
                  Room {selectedRoom.room_number} · {selectedRoom.type_name}
                </p>
                <p className="text-[12px] text-[#A0A0A0]">Floor {selectedRoom.floor} · {guestCount} guest(s)</p>
              </div>
              <div className="bg-[#0c0c0c] p-4 space-y-1">
                <p className="text-[11px] uppercase tracking-[0.06em] text-[#757575]">Dates</p>
                <p className="text-[14px] font-medium text-[#F4F4F4] tabular-nums">
                  {formatDate(checkIn)} → {formatDate(checkOut)}
                </p>
                <p className="text-[12px] text-[#A0A0A0] tabular-nums">{nights} night(s)</p>
              </div>
              <div className="bg-[#0c0c0c] p-4 space-y-1">
                <p className="text-[11px] uppercase tracking-[0.06em] text-[#757575]">Estimated Total</p>
                <p className="text-[20px] font-semibold text-[#F4F4F4] tabular-nums">
                  {formatINR(selectedRoom.estimated_total)}
                </p>
                <p className="text-[12px] text-[#A0A0A0] tabular-nums">
                  {nights} × {formatINR(selectedRoom.base_price)}
                </p>
              </div>
            </div>

            <Field label="Optional notes" hint="Max 255 chars">
              <Textarea
                rows={2}
                maxLength={255}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Early arrival request, bedding preference, etc."
              />
            </Field>

            <div className="flex items-center justify-between pt-2">
              <Button variant="secondary" onClick={() => setStep(3)}>
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </Button>
              <Button variant="primary" size="lg" onClick={handleConfirmBooking} disabled={confirming}>
                {confirming ? 'Confirming transaction...' : 'Confirm reservation'}
              </Button>
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
