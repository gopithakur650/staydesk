export type UserRole = 'ADMIN' | 'RECEPTIONIST';

export interface StaffUser {
  user_id: number;
  full_name: string;
  email: string;
  role: UserRole;
  is_active?: boolean;
  created_at?: string;
}

export interface RoomType {
  type_id: number;
  type_name: string;
  capacity: number;
  base_price: number;
  description: string | null;
  room_count?: number;
  active_room_count?: number;
}

export type OperationalStatus = 'Clean' | 'Dirty' | 'Maintenance';
export type OccupancyStatus = 'Occupied' | 'Vacant';
export type BookingStatus = 'Reserved' | 'Checked In' | 'Checked Out' | 'Cancelled';
export type PaymentMethod = 'Cash' | 'Card' | 'UPI' | 'Bank Transfer';
export type PaymentStatus = 'Unpaid' | 'Partial' | 'Paid' | 'Cancelled';

export interface Room {
  room_id: number;
  room_number: string;
  floor: number;
  type_id: number;
  type_name: string;
  capacity: number;
  base_price: number;
  type_description?: string | null;
  operational_status: OperationalStatus;
  is_active: boolean | number;
  occupancy_status: OccupancyStatus;
  current_booking_id: number | null;
  current_guest_name: string | null;
  current_check_out: string | null;
  booking_count?: number;
  recent_bookings?: Array<{
    booking_id: number;
    guest_name: string;
    check_in: string;
    check_out: string;
    nightly_rate: number;
    guest_count: number;
    booking_status: BookingStatus;
    created_at: string;
  }>;
}

export interface Guest {
  guest_id: number;
  full_name: string;
  phone: string;
  email: string | null;
  address: string | null;
  created_at: string;
  total_bookings?: number;
  completed_stays?: number;
  last_stay_date?: string | null;
  total_spent?: number;
  booking_history?: Array<{
    booking_id: number;
    room_number: string;
    room_type: string;
    check_in: string;
    check_out: string;
    nights: number;
    nightly_rate: number;
    total_charge: number;
    booking_status: BookingStatus;
    invoice_number: string | null;
    amount_paid: number;
    balance_due: number;
    payment_status: PaymentStatus;
  }>;
}

export interface Booking {
  booking_id: number;
  guest_id: number;
  guest_name: string;
  guest_phone: string;
  guest_email: string | null;
  room_id: number;
  room_number: string;
  floor: number;
  room_operational_status: OperationalStatus;
  room_type: string;
  room_capacity: number;
  created_by_name: string;
  check_in: string;
  check_out: string;
  nights: number;
  guest_count: number;
  nightly_rate: number;
  total_charge: number;
  booking_status: BookingStatus;
  notes: string | null;
  actual_check_in: string | null;
  actual_check_out: string | null;
  invoice_id: number | null;
  invoice_number: string | null;
  finalized_amount: number | null;
  amount_paid: number;
  balance_due: number;
  payment_status: PaymentStatus;
  created_at: string;
  payments?: Payment[];
  audit_log?: AuditEntry[];
}

export interface AuditEntry {
  audit_id: number;
  action_type: 'INSERT' | 'UPDATE';
  old_status: string | null;
  new_status: string;
  old_room_id: number | null;
  new_room_id: number | null;
  old_check_in: string | null;
  new_check_in: string | null;
  old_check_out: string | null;
  new_check_out: string | null;
  changed_at: string;
}

export interface AvailableRoom {
  room_id: number;
  room_number: string;
  floor: number;
  type_id: number;
  type_name: string;
  capacity: number;
  base_price: number;
  description: string | null;
  operational_status: OperationalStatus;
  nights: number;
  estimated_total: number;
}

export interface Payment {
  payment_id: number;
  booking_id: number;
  guest_name?: string;
  room_number?: string;
  room_type?: string;
  amount: number;
  payment_method: PaymentMethod;
  reference_note: string | null;
  payment_date: string;
  recorded_by_name: string;
  booking_status?: BookingStatus;
  invoice_id?: number | null;
  invoice_number?: string | null;
}

export interface InvoiceDetail {
  invoice_id: number;
  invoice_number: string;
  booking_id: number;
  finalized_amount: number;
  generated_at: string;
  generated_by_name: string;
  guest_id: number;
  guest_name: string;
  guest_phone: string;
  guest_email: string | null;
  guest_address: string | null;
  room_number: string;
  floor: number;
  room_type: string;
  check_in: string;
  check_out: string;
  actual_check_in: string | null;
  actual_check_out: string | null;
  guest_count: number;
  nightly_rate: number;
  booking_status: BookingStatus;
  nights: number;
  amount_paid: number;
  balance_due: number;
  payment_status: PaymentStatus;
  payments: Payment[];
}

export interface DashboardData {
  summary: {
    total_rooms: number;
    available_rooms: number;
    occupied_rooms: number;
    maintenance_rooms: number;
    dirty_rooms: number;
    occupancy_percentage: number;
    todays_arrivals: number;
    todays_departures: number;
    month_revenue: number;
  };
  monthly_revenue: Array<{
    month_key: string;
    month_label: string;
    revenue: number;
    payment_count: number;
  }>;
  occupancy_trend: Array<{
    date: string;
    label: string;
    occupied: number;
    occupancy_pct: number;
  }>;
  upcoming_arrivals: Array<{
    booking_id: number;
    guest_name: string;
    room_number: string;
    room_type: string;
    check_in: string;
    check_out: string;
    booking_status: BookingStatus;
    room_operational_status: OperationalStatus;
  }>;
  upcoming_departures: Array<{
    booking_id: number;
    guest_name: string;
    room_number: string;
    room_type: string;
    check_in: string;
    check_out: string;
    booking_status: BookingStatus;
    balance_due: number;
  }>;
  recent_reservations: Array<{
    booking_id: number;
    guest_name: string;
    room_number: string;
    room_type: string;
    check_in: string;
    check_out: string;
    total_charge: number;
    booking_status: BookingStatus;
    payment_status: PaymentStatus;
    created_at: string;
  }>;
}
