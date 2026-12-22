export function hasUsableBalance(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

type UpcomingBooking = {
  id: string;
  status: string;
  start_time: string;
  parent_booking_id?: string | null;
};

export function nextMemberBookings<T extends UpcomingBooking>(bookings: T[], now = Date.now()) {
  return bookings
    .filter((b) => b.status === "confirmed" && !b.parent_booking_id && Date.parse(b.start_time) > now)
    .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time) || a.id.localeCompare(b.id))
    .slice(0, 5);
}