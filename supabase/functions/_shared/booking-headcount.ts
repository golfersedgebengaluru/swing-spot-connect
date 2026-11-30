/** Each row covers its own people; add-ons never overwrite the parent's count. */
export interface HeadcountBooking {
  id?: string;
  parent_booking_id?: string | null;
  status?: string;
  session_type?: string | null;
  num_players?: number | null;
}

export function savedHeadcount(booking: HeadcountBooking): number | null {
  if (Number.isInteger(booking.num_players) && Number(booking.num_players) > 0) return Number(booking.num_players);
  if (booking.session_type === "individual") return 1;
  if (booking.session_type === "couple") return 2;
  return null;
}

export function validateHeadcount(value: unknown, sessionType?: string | null): number | null {
  if (value == null) return savedHeadcount({ session_type: sessionType });
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 6) throw new Error("Number of people must be a whole number from 1 to 6");
  if ((sessionType === "individual" && value !== 1) || (sessionType === "couple" && value !== 2) || (sessionType === "group" && value < 3)) throw new Error("Number of people does not match the booking type");
  return value;
}

export function bookingHeadcount(booking: HeadcountBooking, rows: HeadcountBooking[] = []): number | null {
  const counts = [booking, ...rows.filter(row => booking.id && row.parent_booking_id === booking.id && row.status !== "cancelled" && row.status !== "rejected")].map(savedHeadcount);
  return counts.some(count => count === null) ? null : counts.reduce<number>((total, count) => total + (count ?? 0), 0);
}

export function bookingPeopleLabel(booking: HeadcountBooking, rows: HeadcountBooking[] = []): string {
  const count = bookingHeadcount(booking, rows);
  const type = booking.session_type === "couple" ? "Couple" : booking.session_type === "group" ? "Group" : booking.session_type === "coaching" ? "Coaching" : booking.session_type === "individual" ? "Individual" : "Practice";
  return count === null ? `${type} · headcount not recorded` : `${type} · ${count} ${count === 1 ? "person" : "people"}`;
}

/** Preserve existing contacts, payment details and notes when repairing metadata. */
export function headcountDescription(description: string | undefined, booking: HeadcountBooking, rows: HeadcountBooking[] = []): string {
  const count = bookingHeadcount(booking, rows);
  const lines = (description ?? "").split("\n").filter(line => !/^(Number of persons:|Booking people:)/i.test(line));
  lines.push(`Booking people: ${bookingPeopleLabel(booking, rows)}`);
  lines.push(`Number of persons: ${count ?? "Not recorded"}`);
  return lines.filter(Boolean).join("\n");
}