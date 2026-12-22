import { EditBookingDateDialog, type EditableBooking } from "./EditBookingDateDialog";
import { useState, useMemo, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { CalendarClock, ClipboardList, Download, Loader2, ChevronLeft, ChevronRight, Plus, UserPlus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAllBookings, useBays, useApproveBooking, useRejectBooking, useAdminCancelBooking, useAllCities } from "@/hooks/useBookings";
import { ManualBookingDialog } from "./ManualBookingDialog";
import { BookingsCalendar } from "./BookingsCalendar";
import type { CalendarSlot } from "@/lib/day-schedule";
import { useAdmin } from "@/hooks/useAdmin";
import { useActiveFinancialYear } from "@/hooks/useRevenue";
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfYear, endOfYear, subWeeks, subMonths, addMonths, parseISO, isWithinInterval } from "date-fns";
import { useAdminCity } from "@/contexts/AdminCityContext";
import { CancellationDispositionDialog } from "@/components/CancellationDispositionDialog";
import { safeCsv } from "@/lib/spreadsheet-safe";

type Period = "all" | "week" | "month" | "quarter" | "year" | "fy" | "custom";

function getPeriodRange(period: Period, fyStart?: string, fyEnd?: string, customStart?: string, customEnd?: string): { start: Date; end: Date } | null {
  const now = new Date();
  switch (period) {
    case "all": return null;
    case "week": return { start: startOfWeek(now, { weekStartsOn: 1 }), end: endOfWeek(now, { weekStartsOn: 1 }) };
    case "month": return { start: startOfMonth(now), end: endOfMonth(now) };
    case "quarter": {
      if (fyStart) {
        const fy = new Date(fyStart);
        const monthsSinceFY = (now.getFullYear() - fy.getFullYear()) * 12 + (now.getMonth() - fy.getMonth());
        const currentQ = Math.floor(monthsSinceFY / 3);
        const qStart = addMonths(fy, currentQ * 3);
        const qEnd = addMonths(qStart, 3);
        qEnd.setDate(qEnd.getDate() - 1);
        return { start: qStart, end: qEnd };
      }
      const q = Math.floor(now.getMonth() / 3);
      return { start: new Date(now.getFullYear(), q * 3, 1), end: new Date(now.getFullYear(), (q + 1) * 3, 0) };
    }
    case "year": return { start: startOfYear(now), end: endOfYear(now) };
    case "fy": {
      if (fyStart && fyEnd) return { start: new Date(fyStart), end: new Date(fyEnd) };
      return { start: startOfYear(now), end: endOfYear(now) };
    }
    case "custom": {
      if (customStart && customEnd) return { start: new Date(customStart), end: new Date(customEnd) };
      return null;
    }
  }
}

export function AdminBookingLogsTab() {
  const { data: bookings, isLoading } = useAllBookings();
  const { data: bays } = useBays();
  const approveBooking = useApproveBooking();
  const rejectBooking = useRejectBooking();
  const adminCancelBooking = useAdminCancelBooking();
  const [editBooking,setEditBooking] = useState<EditableBooking|null>(null);
  const { toast } = useToast();
  const { selectedCity: globalCity } = useAdminCity();
  const { data: activeFY } = useActiveFinancialYear();
  const [searchParams, setSearchParams] = useSearchParams();
  const [cityFilter, setCityFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [period, setPeriod] = useState<Period>("all");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const resetPage = () => setPage(0);
  const [rejectMessages, setRejectMessages] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 50;
  const [manualBookingOpen, setManualBookingOpen] = useState(false);
  const [bookingProfileId, setBookingProfileId] = useState<string | null>(null);
  const [participantOf, setParticipantOf] = useState<any | null>(null);
  const [slotPrefill, setSlotPrefill] = useState<CalendarSlot | null>(null);
  // Notification links filter the list, so they open on the List tab.
  const [view, setView] = useState(() => (searchParams.get("status") || searchParams.get("type") ? "list" : "calendar"));


  // Auto-apply filters from URL params (e.g. from notification click)
  useEffect(() => {
    const urlStatus = searchParams.get("status");
    const urlType = searchParams.get("type");
    const openMB = searchParams.get("openManualBooking");
    if (urlStatus) {
      setStatusFilter(urlStatus);
      searchParams.delete("status");
    }
    if (urlType) {
      setTypeFilter(urlType);
      searchParams.delete("type");
    }
    if (openMB) {
      setBookingProfileId(searchParams.get("bookingProfile"));
      setManualBookingOpen(true);
      searchParams.delete("openManualBooking");
      searchParams.delete("bookingProfile");
    }
    if (urlStatus || urlType || openMB) {
      setSearchParams(searchParams, { replace: true });
    }
  }, []);

  const { isAdmin, assignedCities } = useAdmin();
  const { data: allCities = [] } = useAllCities();
  const cities = isAdmin ? allCities : allCities.filter((c) => assignedCities.includes(c));

  const dateRange = useMemo(
    () => getPeriodRange(period, activeFY?.start_date, activeFY?.end_date, customStart, customEnd),
    [period, activeFY, customStart, customEnd]
  );

  // Scoped bookings based on role
  const scopedBookings = isAdmin
    ? bookings
    : (bookings ?? []).filter((b: any) => assignedCities.includes(b.city));

  // Apply all filters
  const effectiveCityFilter = globalCity || cityFilter;
  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (scopedBookings ?? []).filter((b: any) => {
      if (effectiveCityFilter !== "all" && effectiveCityFilter && b.city !== effectiveCityFilter) return false;
      if (statusFilter !== "all" && b.status !== statusFilter) return false;
      if (typeFilter === "practice" && !["practice", "individual", "couple", "group"].includes(b.session_type)) return false;
      if (typeFilter !== "all" && typeFilter !== "practice" && b.session_type !== typeFilter) return false;
      if (dateRange) {
        const bookingDate = new Date(b.start_time);
        if (!isWithinInterval(bookingDate, { start: dateRange.start, end: dateRange.end })) return false;
      }
      if (q) {
        const hay = `${b.display_name || ""} ${b.email || ""} ${b.corporate_name || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedBookings, effectiveCityFilter, statusFilter, typeFilter, dateRange, searchQuery]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a: any, b: any) => {
      if (a.status === "pending" && b.status !== "pending") return -1;
      if (a.status !== "pending" && b.status === "pending") return 1;
      return new Date(b.start_time).getTime() - new Date(a.start_time).getTime();
    });
  }, [filtered]);

  const confirmedHours = useMemo(() => {
    return filtered
      .filter((b: any) => b.status === "confirmed")
      .reduce((sum: number, b: any) => sum + (b.duration_minutes ?? 0) / 60, 0);
  }, [filtered]);

  const handleApprove = async (id: string) => {
    try {
      await approveBooking.mutateAsync(id);
      toast({ title: "Booking Approved", description: "Coaching session confirmed and hours deducted." });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleReject = async (id: string) => {
    try {
      await rejectBooking.mutateAsync({ bookingId: id, rejectMessage: rejectMessages[id] });
      setRejectMessages((prev) => { const n = { ...prev }; delete n[id]; return n; });
      toast({ title: "Booking Rejected", description: "Coaching request declined and slot freed." });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const [cancelTarget, setCancelTarget] = useState<any>(null);

  const handleAdminCancel = async (booking: any, disposition: "advance_credit" | "external_refund" | "hours") => {
    setCancelTarget(null);
    try {
      const result: any = await adminCancelBooking.mutateAsync({ bookingId: booking.id, disposition });
      const baseMsg =
        result?.disposition === "advance_credit" && Number(result.credit_amount) > 0
          ? "Cancelled. Amount credited to customer advance."
          : result?.disposition === "external_refund"
            ? "Cancelled. Refund will be processed externally to the customer."
            : disposition === "hours" ? "Booking has been cancelled and hours refunded." : "Booking cancelled.";
      if (result?.calendar_warning) {
        toast({
          title: "Booking Cancelled (calendar issue)",
          description: `${baseMsg} However, the Google Calendar event could not be removed automatically: ${result.calendar_warning}. Please remove it manually if it still appears.`,
          variant: "destructive",
        });
      } else {
        toast({ title: "Booking Cancelled", description: baseMsg });
      }
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleExportCSV = () => {
    const headers = ["User", "User Type", "City", "Bay", "Session Type", "People", "Date", "Start Time", "End Time", "Duration (hrs)", "Booked On", "Status", "Cancelled/Rejected On", "Note"];
    const rows = sorted.map((b: any) => [
      b.display_name ?? "",
      b.user_type ?? "",
      b.city ?? "",
      b.bay_name ?? "",
      b.session_type ?? "",
      b.people_label ?? "Headcount not recorded",
      format(new Date(b.start_time), "yyyy-MM-dd"),
      format(new Date(b.start_time), "HH:mm"),
      format(new Date(b.end_time), "HH:mm"),
      (b.duration_minutes / 60).toString(),
      format(new Date(b.created_at), "yyyy-MM-dd HH:mm"),
      b.status ?? "",
      (b.status === "cancelled" || b.status === "rejected") && b.updated_at ? format(new Date(b.updated_at), "yyyy-MM-dd HH:mm") : "",
      b.note ?? "",
    ]);
    const csvContent = safeCsv([headers, ...rows]);
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `booking-logs-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pendingCount = (bookings ?? []).filter((b: any) => b.status === "pending").length;

  return (
    <>
    {/* Manual Booking Button */}
    <div className="flex justify-end mb-4">
      <Button onClick={() => { setParticipantOf(null); setSlotPrefill(null); setBookingProfileId(null); setManualBookingOpen(true); }} className="gap-1.5">
        <Plus className="h-4 w-4" /> Manual Booking
      </Button>
    </div>

    <ManualBookingDialog
      open={manualBookingOpen}
      onOpenChange={(o) => { setManualBookingOpen(o); if (!o) { setParticipantOf(null); setSlotPrefill(null); setBookingProfileId(null); } }}
      participantOf={participantOf}
      prefill={slotPrefill}
      profileId={bookingProfileId}
    />

    <Tabs value={view} onValueChange={setView}>
      <TabsList className="mb-4">
        <TabsTrigger value="calendar" className="gap-1.5"><CalendarClock className="h-4 w-4" /> Calendar</TabsTrigger>
        <TabsTrigger value="list" className="gap-1.5">
          <ClipboardList className="h-4 w-4" /> List
          {pendingCount > 0 && <Badge className="ml-1 h-4 px-1 text-[10px] bg-amber-500/15 text-amber-600 border-amber-300">{pendingCount}</Badge>}
        </TabsTrigger>
      </TabsList>

      <TabsContent value="calendar">
        <BookingsCalendar onSlotClick={(slot) => { setParticipantOf(null); setSlotPrefill(slot); setManualBookingOpen(true); }} />
      </TabsContent>

      <TabsContent value="list">
    {isLoading ? <Loader2 className="mx-auto h-8 w-8 animate-spin" /> : (

    <Card>
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5" /> Booking Logs
            {pendingCount > 0 && (
              <Badge className="bg-amber-500/15 text-amber-600 border-amber-300">{pendingCount} pending</Badge>
            )}
          </CardTitle>
          <Button variant="outline" size="sm" onClick={handleExportCSV} className="gap-1.5">
            <Download className="h-4 w-4" /> Export CSV
          </Button>
        </div>

        {/* Filters row */}
        <div className="flex flex-wrap gap-2 mt-3">
          <Input
            placeholder="Search by name…"
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); resetPage(); }}
            className="w-full sm:w-[200px]"
          />
          {!globalCity && (
            <Select value={cityFilter} onValueChange={(v) => { setCityFilter(v); resetPage(); }}>
              <SelectTrigger className="w-full sm:w-[140px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Cities</SelectItem>
                {cities.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); resetPage(); }}>
            <SelectTrigger className="w-full sm:w-[140px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="confirmed">Confirmed</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
          <Select value={typeFilter} onValueChange={(v) => { setTypeFilter(v); resetPage(); }}>
            <SelectTrigger className="w-full sm:w-[140px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="practice">Practice</SelectItem>
              <SelectItem value="coaching">Coaching</SelectItem>
            </SelectContent>
          </Select>
          <Select value={period} onValueChange={(v) => { setPeriod(v as Period); resetPage(); }}>
            <SelectTrigger className="w-full sm:w-[140px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Time</SelectItem>
              <SelectItem value="week">This Week</SelectItem>
              <SelectItem value="month">This Month</SelectItem>
              <SelectItem value="quarter">This Quarter</SelectItem>
              <SelectItem value="year">This Year</SelectItem>
              <SelectItem value="fy">Financial Year</SelectItem>
              <SelectItem value="custom">Custom Range</SelectItem>
            </SelectContent>
          </Select>
          {period === "custom" && (
            <>
              <Input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className="w-full sm:w-[150px]" />
              <Input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className="w-full sm:w-[150px]" />
            </>
          )}
        </div>

        {/* Results count */}
        <p className="text-xs text-muted-foreground mt-2">
          {sorted.length} booking{sorted.length !== 1 ? "s" : ""} found
          <span className="ml-3 font-medium text-foreground">⏱ {confirmedHours.toFixed(1)} confirmed hour{confirmedHours !== 1 ? "s" : ""}</span>
        </p>
      </CardHeader>
      <CardContent>
        {(() => {
          const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
          const safePage = Math.min(page, totalPages - 1);
          const paginated = sorted.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
          return (
            <>
        <div className="overflow-x-auto">
          <Table className="text-xs">
            <TableHeader>
              <TableRow>
                <TableHead className="py-1.5 px-2">User</TableHead>
                <TableHead className="py-1.5 px-2">City / Bay</TableHead>
                <TableHead className="py-1.5 px-2">Type</TableHead>
                <TableHead className="py-1.5 px-2">Date</TableHead>
                <TableHead className="py-1.5 px-2">Time</TableHead>
                <TableHead className="py-1.5 px-2">Dur.</TableHead>
                 <TableHead className="py-1.5 px-2">Status</TableHead>
                 <TableHead className="py-1.5 px-2">Booked On</TableHead>
                 <TableHead className="py-1.5 px-2 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.length === 0 && (
                <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground">No bookings found.</TableCell></TableRow>
              )}
              {paginated.map((b: any, idx: number) => {
                const avatarColors = [
                  "bg-blue-500/15 text-blue-400",
                  "bg-emerald-500/15 text-emerald-400",
                  "bg-purple-500/15 text-purple-400",
                  "bg-amber-500/15 text-amber-400",
                  "bg-rose-500/15 text-rose-400",
                  "bg-cyan-500/15 text-cyan-400",
                ];
                const avatarClass = avatarColors[idx % avatarColors.length];
                const initials = (b.display_name || "?")
                  .split(" ")
                  .map((w: string) => w[0])
                  .join("")
                  .toUpperCase()
                  .slice(0, 2);
                return (
                <TableRow key={b.id} className={b.status === "pending" ? "bg-amber-500/5" : ""}>
                  <TableCell className="py-1.5 px-2 font-medium">
                    <div className="flex items-center gap-1.5">
                      <div className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold ${avatarClass}`}>
                        {initials}
                      </div>
                      <div>
                        <div className="text-xs leading-tight">{b.display_name}</div>
                        <Badge variant="outline" className="text-[9px] px-1 py-0 mt-0.5">
                          {b.user_type === "member" ? "👤 Member" : (b.user_type === "non-registered" || b.user_type === "guest") ? "🔗 Guest" : "📝 Registered"}
                        </Badge>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="py-1.5 px-2">
                    <div className="leading-tight">{b.city}</div>
                    {b.bay_name && <div className="text-[10px] text-muted-foreground">{b.bay_name}</div>}
                  </TableCell>
                  <TableCell className="py-1.5 px-2">
                    <Badge variant="outline" className={`text-[10px] px-1 py-0 ${b.session_type === "coaching" ? "text-primary" : ""}`}>
                      {b.people_label}
                    </Badge>
                    {b.corporate_name && (
                      <Badge variant="outline" className="text-[9px] px-1 py-0 mt-0.5 block w-fit text-indigo-600 border-indigo-300">
                        🏢 {b.corporate_name}
                      </Badge>
                    )}
                    <Badge variant="outline" className={`text-[9px] px-1 py-0 mt-0.5 block w-fit ${b.note?.startsWith("Invoice") ? "text-blue-600 border-blue-300" : "text-emerald-600 border-emerald-300"}`}>
                      {b.note?.startsWith("Invoice") ? "📄 Invoice" : "🌐 Online"}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-1.5 px-2 whitespace-nowrap">{format(new Date(b.start_time), "PP")}</TableCell>
                  <TableCell className="py-1.5 px-2 whitespace-nowrap">{format(new Date(b.start_time), "h:mm a")} – {format(new Date(b.end_time), "h:mm a")}</TableCell>
                  <TableCell className="py-1.5 px-2">{b.duration_minutes / 60}h</TableCell>
                  <TableCell className="py-1.5 px-2">
                    <Badge
                      variant={b.status === "confirmed" ? "secondary" : b.status === "rejected" ? "destructive" : b.status === "cancelled" ? "destructive" : "outline"}
                      className={`text-[10px] px-1.5 py-0 ${b.status === "pending" ? "bg-amber-500/15 text-amber-600 border-amber-300" : ""}`}
                    >
                      {b.status === "pending" ? "🟡 Pending" : b.status === "confirmed" ? "🟢 Confirmed" : b.status === "rejected" ? "🔴 Rejected" : b.status === "cancelled" ? "🚫 Cancelled" : b.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-1.5 px-2">
                    <div className="text-[10px] text-muted-foreground">{format(new Date(b.created_at), "PP")}</div>
                    <div className="text-[9px] text-muted-foreground">{format(new Date(b.created_at), "h:mm a")}</div>
                    {(b.status === "cancelled" || b.status === "rejected") && b.updated_at && (
                      <div className="text-[9px] text-destructive mt-0.5">
                        {b.status === "cancelled" ? "Cancelled" : "Rejected"}: {format(new Date(b.updated_at), "PP, h:mm a")}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="py-1.5 px-2 text-right">
                    {b.status === "pending" && (
                      <div className="flex flex-col gap-1 items-end">
                        <div className="flex gap-1">
                          <Button size="sm" variant="default" onClick={() => handleApprove(b.id)} disabled={approveBooking.isPending} className="h-6 text-[10px] px-2">
                            ✓ Approve
                          </Button>
                          <Button size="sm" variant="destructive" onClick={() => handleReject(b.id)} disabled={rejectBooking.isPending} className="h-6 text-[10px] px-2">
                            ✗ Reject
                          </Button>
                        </div>
                        <Textarea
                          placeholder="Reason (optional)"
                          value={rejectMessages[b.id] || ""}
                          onChange={(e) => setRejectMessages((prev) => ({ ...prev, [b.id]: e.target.value }))}
                          className="text-[10px] w-48 min-h-[44px] resize-none"
                        />
                      </div>
                    )}
                    {(b.status === "confirmed" || b.status === "pending") && (
                      <Badge
                        onClick={() => setCancelTarget(b)}
                        className="cursor-pointer mt-1 bg-destructive/10 text-destructive border-destructive/30 hover:bg-destructive/20 text-[10px] px-1.5 py-0"
                        variant="outline"
                      >
                        🚫 Cancel
                      </Badge>
                    )}
                    {["confirmed","pending"].includes(b.status) && !b.parent_booking_id && <Button size="sm" variant="outline" className="h-auto mt-1 ml-1 rounded-full text-[10px] font-semibold px-1.5 py-0" onClick={()=>setEditBooking(b)}>Edit</Button>}
                    {b.status === "confirmed" && !b.parent_booking_id && (
                      <Badge
                        onClick={() => { setParticipantOf(b); setManualBookingOpen(true); }}
                        className="cursor-pointer mt-1 ml-1 bg-primary/10 text-primary border-primary/30 hover:bg-primary/20 text-[10px] px-1.5 py-0"
                        variant="outline"
                      >
                        <UserPlus className="h-2.5 w-2.5 mr-0.5" /> Add Participant
                      </Badge>
                    )}

                    {b.status === "rejected" && b.note && (
                      <span className="text-[10px] text-muted-foreground italic">"{b.note}"</span>
                    )}
                  </TableCell>
                </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        {totalPages > 1 && (
          <div className="flex items-center justify-between mt-3 px-1">
            <p className="text-xs text-muted-foreground">
              {safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, sorted.length)} of {sorted.length}
            </p>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="h-7 w-7" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-xs px-2">{safePage + 1} / {totalPages}</span>
              <Button variant="outline" size="icon" className="h-7 w-7" disabled={safePage >= totalPages - 1} onClick={() => setPage(safePage + 1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
            </>
          );
        })()}
      </CardContent>
    </Card>
    )}
      </TabsContent>
    </Tabs>

    {editBooking && <EditBookingDateDialog booking={editBooking} onClose={()=>setEditBooking(null)} />}
    <CancellationDispositionDialog
      booking={cancelTarget}
      onOpenChange={(open) => { if (!open) setCancelTarget(null); }}
      onConfirm={(disp) => cancelTarget && handleAdminCancel(cancelTarget, disp)}
      isPending={adminCancelBooking.isPending}
      titlePrefix="Admin"
    />
    </>
  );
}
