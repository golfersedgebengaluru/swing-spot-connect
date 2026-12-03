import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import type { ReactNode } from "react";
import { format } from "date-fns";

const mocks = vi.hoisted(() => ({ save: vi.fn(), bookings: vi.fn() }));
const students = [
  { resolved_id: "akshath-vilvaa-profile", display_name: "Akshath & Vilvaa", email: null, is_registered: false },
  { resolved_id: "arya-profile", display_name: "Arya", email: null, is_registered: false },
  { resolved_id: "member-auth", display_name: "Registered Student", email: null, is_registered: true },
];
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "coach-auth" } }) }));
vi.mock("@/hooks/useAdmin", () => ({ useAdmin: () => ({ isAdmin: false, isSiteAdmin: false }) }));
vi.mock("@/hooks/useBookings", () => ({ useAllCities: () => ({ data: ["Chennai"] }) }));
vi.mock("@/hooks/useCoaching", () => ({
  useStudentSearch: () => ({ data: students }),
  useMyAssignedStudents: () => ({ data: students }),
  useCoaches: () => ({ data: [] }),
  useStudentBookings: (id: string) => { mocks.bookings(id); return { data: id ? [{
    id: `booking-${id}`, city: "Chennai", bay_name: "Bay 1", session_type: "coaching",
    start_time: new Date().toISOString(),
  }] : [] }; },
  useSaveSession: () => ({ mutateAsync: mocks.save, isPending: false }),
  useDeleteSession: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/useCoachingLibrary", () => ({ useFocusLibrary: () => ({ data: [] }), persistSessionSelection: vi.fn() }));
vi.mock("../FocusDrillPicker", () => ({ FocusDrillPicker: () => null }));
vi.mock("../SessionLibrarySummary", () => ({ SessionLibrarySummary: () => null }));
vi.mock("@/components/CancellationDispositionDialog", () => ({ CancellationDispositionDialog: () => null }));
vi.mock("../VoiceTextarea", () => ({ VoiceTextarea: ({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) => <textarea aria-label={label} value={value} onChange={e => onChange(e.target.value)} /> }));
// Native selects make the selection flow deterministic in jsdom.
vi.mock("@/components/ui/select", () => ({
  Select: ({ children, value, onValueChange }: { children: ReactNode; value: string; onValueChange: (value: string) => void }) => <select value={value} onChange={e => onValueChange(e.target.value)}>{children}</select>,
  SelectContent: ({ children }: { children: ReactNode }) => <>{children}</>,
  SelectItem: ({ children, value }: { children: ReactNode; value: string }) => <option value={value}>{children}</option>,
  SelectTrigger: () => <option value="">Select</option>,
  SelectValue: () => null,
}));
import { SessionFormDialog } from "../SessionFormDialog";

describe("first-save training booking linkage", () => {
  beforeEach(() => { cleanup(); vi.clearAllMocks(); mocks.save.mockResolvedValue("new-session"); });

  it.each(students)("links $display_name on first save without requiring a sign-in account", async student => {
    render(<SessionFormDialog open onOpenChange={vi.fn()} defaultCity="Chennai" />);
    fireEvent.change(screen.getAllByRole("combobox")[0], { target: { value: student.resolved_id } });
    expect(mocks.bookings).toHaveBeenLastCalledWith(student.resolved_id);
    fireEvent.click(screen.getByRole("switch"));
    fireEvent.change(screen.getAllByRole("combobox")[0], { target: { value: `booking-${student.resolved_id}` } });
    fireEvent.change(screen.getByLabelText("Notes"), { target: { value: "Worked on swing" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Session" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({
      id: undefined, student_user_id: student.resolved_id, booking_id: `booking-${student.resolved_id}`,
      city: "Chennai", session_date: format(new Date(), "yyyy-MM-dd"), notes: "Worked on swing",
    })));
  });

  it("saves an unlinked profile-only session when the coach does not choose a booking", async () => {
    render(<SessionFormDialog open onOpenChange={vi.fn()} defaultCity="Chennai" />);
    fireEvent.change(screen.getAllByRole("combobox")[0], { target: { value: students[0].resolved_id } });
    fireEvent.click(screen.getByRole("button", { name: "Save Session" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ student_user_id: students[0].resolved_id, booking_id: null })));
  });

  it("links a same-day suggestion before the first save", async () => {
    render(<SessionFormDialog open onOpenChange={vi.fn()} defaultCity="Chennai" />);
    fireEvent.change(screen.getAllByRole("combobox")[0], { target: { value: students[1].resolved_id } });
    fireEvent.click(screen.getByRole("button", { name: /Bay 1.*Link/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save Session" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ student_user_id: students[1].resolved_id, booking_id: "booking-arya-profile" })));
  });

  it("links profile-only students selected through the admin search", async () => {
    render(<SessionFormDialog open onOpenChange={vi.fn()} defaultCity="Chennai" allowCoachPick />);
    fireEvent.change(screen.getByPlaceholderText("Search by name or email…"), { target: { value: "Arya" } });
    fireEvent.click(screen.getByRole("button", { name: /Arya/ }));
    fireEvent.click(screen.getByRole("button", { name: /Bay 1.*Link/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save Session" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ student_user_id: students[1].resolved_id, booking_id: "booking-arya-profile" })));
  });

  it("links a student opened directly from their coach profile", async () => {
    render(<SessionFormDialog open onOpenChange={vi.fn()} defaultCity="Chennai" lockedStudentId={students[0].resolved_id} lockedStudentLabel={students[0].display_name} />);
    fireEvent.click(screen.getByRole("button", { name: /Bay 1.*Link/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save Session" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ student_user_id: students[0].resolved_id, booking_id: "booking-akshath-vilvaa-profile" })));
  });
});