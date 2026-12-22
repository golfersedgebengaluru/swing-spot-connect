import { useState, useMemo } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CalendarIcon, Clock, MapPin, Loader2, AlertTriangle, LayoutGrid, GraduationCap, Building2, Info, Wallet } from "lucide-react";
import { format, addDays } from "date-fns";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { useBays, useAvailableSlots, useCreateBooking, useUserHoursBalance, useUserProfile, useUpdatePreferredCity, useCities, useAppCalendarCities } from "@/hooks/useBookings";
import { bayChoices, canStartAt, practiceHoursFor } from "@/lib/bay-types";
import { useBayHolidays } from "@/hooks/useBayHolidays";
import { isDateBlocked, getBlockedReason } from "@/lib/bay-schedule-utils";
import { getBookableWindow } from "@/lib/extended-hours";
import { useToast } from "@/hooks/use-toast";
import { Navigate } from "react-router-dom";
import { useMemberCredit, creditMoney } from "@/hooks/useMemberCredit";
import { useCityBaysCurrency } from "@/hooks/useCurrency";
import { BookingPaymentActions } from "@/components/BookingPaymentActions";

import { useProfileBillingInfo } from "@/hooks/useCorporateAccounts";

export default function Bookings() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const { data: bays, isLoading: loadingBays } = useBays();
  const { data: profile } = useUserProfile();
  const { data: corporateMemberships } = useProfileBillingInfo(profile?.id);
  const { data: balance, isLoading: hoursLoading, isError: hoursError } = useUserHoursBalance();
  const { data: credit, isLoading: creditLoading, error: creditError, refetch: refreshCredit } = useMemberCredit();
  const updateCity = useUpdatePreferredCity();
  const createBooking = useCreateBooking();

  const [selectedCity, setSelectedCity] = useState<string>("");
  const [selectedBayId, setSelectedBayId] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [duration, setDuration] = useState<number>(60);
  const [sessionType, setSessionType] = useState<"practice" | "coaching">("practice");
  const [numPlayers, setNumPlayers] = useState(1);

  // Cities from unified hook
  const { data: cities = [] } = useCities();

  const effectiveCity = selectedCity || profile?.preferred_city || "";
  const { code: currency } = useCityBaysCurrency(effectiveCity);
  const cashBalances = (credit?.balances ?? []).filter((entry) => Number.isFinite(entry.available) && entry.available > 0 && (!effectiveCity || entry.currency === currency));

  // Active bays for selected city
  const cityBays = useMemo(() => {
    return (bays ?? []).filter((b: any) => b.city === effectiveCity && b.is_active);
  }, [bays, effectiveCity]);

  // Auto-select bay if only one
  // App-calendar cities offer one choice per bay type; the server picks a free bay.
  const appCalendarCities = useAppCalendarCities();
  const choices = useMemo(() => bayChoices(cityBays, appCalendarCities.has(effectiveCity)), [cityBays, appCalendarCities, effectiveCity]);
  const effectiveBayId = choices.length === 1 ? choices[0].bay.id : selectedBayId;
  const currentChoice = choices.find((c) => c.bay.id === effectiveBayId);
  const currentBay = currentChoice?.bay;
  const bayLabel = currentChoice?.label ?? "";

  const dateStr = selectedDate ? format(selectedDate, "yyyy-MM-dd") : undefined;

  // Holiday data for the current city
  const { data: holidays = [] } = useBayHolidays(effectiveCity);
  const weeklyOffDays: number[] = currentBay?.weekly_off_days ?? [];

  // Check if selected date is blocked
  const selectedDateBlocked = selectedDate && currentBay
    ? isDateBlocked(selectedDate, weeklyOffDays, holidays, currentBay.id)
    : false;
  const blockedReason = selectedDate && currentBay
    ? getBlockedReason(selectedDate, weeklyOffDays, holidays, currentBay.id)
    : null;

  const disableDate = (date: Date) => {
    if (date < today || date > maxDate) return true;
    if (!currentBay) return false;
    return isDateBlocked(date, weeklyOffDays, holidays, currentBay.id);
  };

  const includeExtended = !!(profile as any)?.extended_hours_access;
  const bookableWindow = getBookableWindow(currentBay, includeExtended, selectedDate);

  const { data: slots, isLoading: loadingSlots } = useAvailableSlots(
    currentBay?.id,
    dateStr,
    bookableWindow?.openTime,
    bookableWindow?.closeTime,
    { refetchInterval: 30000, includeExtended }
  );

  // Hours calculation based on session type
  const hoursToDeduct = useMemo(() => {
    if (sessionType === "coaching" && currentBay) {
      return currentBay.coaching_hours ?? 1;
    }
    return practiceHoursFor(currentBay, duration);
  }, [sessionType, currentBay, duration]);
  // Whether this booking needs approval
  const needsApproval = sessionType === "coaching" && currentBay?.coaching_mode === "approval_required";

  const canBook = useMemo(() => {
    if (!selectedSlot || !slots) return false;
    const slotIndex = slots.findIndex((s) => s.time === selectedSlot);
    return canStartAt(slots, slotIndex, duration);
  }, [selectedSlot, slots, duration]);

  const endTime = useMemo(() => {
    if (!selectedSlot) return null;
    return new Date(new Date(selectedSlot).getTime() + duration * 60 * 1000).toISOString();
  }, [selectedSlot, duration]);

  if (!authLoading && !user) return <Navigate to="/auth" />;

  const handleBook = async () => {
    if (!selectedSlot || !endTime || !currentBay) return;
    try {
      const result = await createBooking.mutateAsync({
        
        start_time: selectedSlot,
        end_time: endTime,
        duration_minutes: duration,
        city: effectiveCity,
        bay_id: currentBay.id,
        bay_name: bayLabel,
        session_type: sessionType,
        num_players: numPlayers,
      });
      if (needsApproval) {
        toast({ title: "Coaching Request Submitted!", description: `Your coaching session is pending admin approval. You'll be notified once it's confirmed.` });
      } else {
        toast({ title: "Bay Booked!", description: `${bayLabel} is confirmed for ${format(new Date(selectedSlot), "PPp")}.` });
      }
      setSelectedSlot(null);
    } catch (err: any) {
      toast({ title: "Booking Failed", description: err.message, variant: "destructive" });
    }
  };

  const handleCityChange = (city: string) => {
    setSelectedCity(city);
    setSelectedBayId("");
    setSelectedSlot(null);
    if (!profile?.preferred_city) {
      updateCity.mutate(city);
    }
  };

  const handleBayChange = (bayId: string) => {
    setSelectedBayId(bayId);
    setSelectedSlot(null);
  };

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const maxDate = addDays(today, 30);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar />
      <main className="flex-1 py-8">
        <div className="container mx-auto px-4">
          <div className="mb-8">
            <h1 className="font-display text-3xl font-bold text-foreground">Book a Bay</h1>
            <p className="mt-1 text-muted-foreground">Reserve your indoor golf bay session</p>
          </div>

          {/* Corporate member info banner */}
          {!!corporateMemberships?.accounts.length && (
            <Card className="mb-6 border-amber-300/60 bg-amber-50 dark:bg-amber-950/20 shadow-elegant">
              <CardContent className="flex items-start gap-3 p-4">
                <div className="rounded-xl bg-amber-100 dark:bg-amber-900/40 p-2 shrink-0">
                  <Building2 className="h-5 w-5 text-amber-700 dark:text-amber-400" />
                </div>
                <div className="text-sm space-y-1">
                  <p className="font-medium text-foreground">You're a corporate member</p>
                  <p className="text-muted-foreground">
                    Corporate (deferred-billed) sessions are booked and cancelled <span className="font-medium">only by an admin</span>. The page below lets you book personally — using your own purchased hours or pay-per-use.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Balance Card */}
          <Card className="mb-6 shadow-elegant">
            <CardContent className="flex flex-wrap items-center gap-x-10 gap-y-4 p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-primary/10 p-3">
                  <Clock className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Hours Balance</p>
                  <p className="font-display text-2xl font-bold text-foreground">
                    {hoursLoading ? "…" : hoursError ? "Unavailable" : `${balance?.remaining ?? 0}h`}
                  </p>
                </div>
              </div>
              {!hoursLoading && !hoursError && (balance?.remaining ?? 0) <= 2 && (
                <Badge variant="destructive" className="flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> Low Balance
                </Badge>
              )}
              {creditLoading ? <p role="status" className="text-sm text-muted-foreground">Checking cash balance…</p> : creditError ? (
                <div role="alert" className="text-sm"><p>Cash balance could not be checked.</p><Button variant="outline" size="sm" onClick={() => refreshCredit()}>Retry cash balance</Button></div>
              ) : cashBalances.map((entry) => (
                <div key={entry.currency} className="flex items-center gap-3">
                  <div className="rounded-xl bg-primary/10 p-3"><Wallet className="h-5 w-5 text-primary" /></div>
                  <div><p className="text-sm text-muted-foreground">Cash Balance</p><p className="font-display text-2xl font-bold text-foreground">{creditMoney(entry.available, entry.currency)}</p></div>
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Left: Filters */}
            <div className="space-y-4">
              <Card className="shadow-elegant">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <MapPin className="h-4 w-4" /> Location
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Select value={effectiveCity} onValueChange={handleCityChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select city" />
                    </SelectTrigger>
                    <SelectContent>
                      {cities.map((city) => (
                        <SelectItem key={city} value={city}>
                          {city}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </CardContent>
              </Card>

              {/* Bay Selector - only show if city has multiple bays */}
              {effectiveCity && choices.length > 1 && (
                <Card className="shadow-elegant">
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <LayoutGrid className="h-4 w-4" /> Bay
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Select value={effectiveBayId} onValueChange={handleBayChange}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select bay" />
                      </SelectTrigger>
                      <SelectContent>
                        {choices.map((c) => (
                          <SelectItem key={c.bay.id} value={c.bay.id}>
                            {c.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {currentBay && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        Hours: {currentBay.open_time} – {currentBay.close_time}
                      </p>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Show hours for single bay */}
              {effectiveCity && choices.length === 1 && currentBay && (
                <div className="px-1 text-xs text-muted-foreground">
                  {bayLabel} · {currentBay.open_time} – {currentBay.close_time}
                </div>
              )}

              {/* Session Type */}
              {currentBay && (
                <Card className="shadow-elegant">
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <GraduationCap className="h-4 w-4" /> Session Type
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Select value={sessionType} onValueChange={(v) => setSessionType(v as "practice" | "coaching")}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="practice">Practice</SelectItem>
                        <SelectItem value="coaching">Coaching</SelectItem>
                      </SelectContent>
                    </Select>
                    {sessionType === "coaching" && currentBay.coaching_mode === "approval_required" && (
                      <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
                        ⚠ Coaching sessions require admin approval
                      </p>
                    )}
                    <div className="mt-3 space-y-1.5">
                      <p className="text-sm font-medium">Number of people</p>
                      <Select value={String(numPlayers)} onValueChange={value => setNumPlayers(Number(value))}>
                        <SelectTrigger aria-label="Number of people"><SelectValue /></SelectTrigger>
                        <SelectContent>{[1, 2, 3, 4, 5, 6].map(count => <SelectItem key={count} value={String(count)}>{count} {count === 1 ? "person" : "people"}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    {sessionType === "coaching" && (
                      <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                        <p>Coaching deducts <span className="font-medium text-foreground">{currentBay.coaching_hours ?? 1}h</span> per session.</p>
                        {(() => {
                          const coachingHrs = currentBay.coaching_hours ?? 1;
                          const refundHrs = currentBay.coaching_cancellation_refund_hours ?? 0;
                          const penaltyHrs = coachingHrs - refundHrs;
                          if (penaltyHrs > 0) {
                            return (
                              <p className="text-amber-600 dark:text-amber-400">
                                Cancellation penalty: <span className="font-medium">{penaltyHrs}h</span> ({refundHrs}h of {coachingHrs}h refunded)
                              </p>
                            );
                          }
                          return null;
                        })()}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              <Card className="shadow-elegant">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <CalendarIcon className="h-4 w-4" /> Date
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className={cn(
                          "w-full justify-start text-left font-normal",
                          !selectedDate && "text-muted-foreground"
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {selectedDate ? format(selectedDate, "PPP") : "Pick a date"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={selectedDate}
                        onSelect={(d) => { setSelectedDate(d); setSelectedSlot(null); }}
                        disabled={disableDate}
                        initialFocus
                        className={cn("p-3 pointer-events-auto")}
                      />
                    </PopoverContent>
                  </Popover>
                </CardContent>
              </Card>

              <Card className="shadow-elegant">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Clock className="h-4 w-4" /> Duration
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Select value={String(duration)} onValueChange={(v) => { setDuration(Number(v)); setSelectedSlot(null); }}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="60">1 hour</SelectItem>
                      <SelectItem value="90">1.5 hours</SelectItem>
                      <SelectItem value="120">2 hours</SelectItem>
                      <SelectItem value="150">2.5 hours</SelectItem>
                      <SelectItem value="180">3 hours</SelectItem>
                    </SelectContent>
                  </Select>
                </CardContent>
              </Card>
            </div>

            {/* Right: Slots */}
            <div className="lg:col-span-2">
              <Card className="shadow-elegant">
                <CardHeader>
                  <CardTitle className="text-lg">Available Slots</CardTitle>
                </CardHeader>
                <CardContent>
                  {!effectiveCity || !currentBay || !selectedDate ? (
                    <p className="text-center text-muted-foreground py-12">
                      {!effectiveCity ? "Select a city" : !currentBay ? "Select a bay" : "Select a date"} to view available slots
                    </p>
                  ) : loadingSlots ? (
                    <div className="flex justify-center py-12">
                      <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                  ) : !slots?.length ? (
                    <p className="text-center text-muted-foreground py-12">
                      No slots available for this date
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                        {slots.map((slot) => {
                          const t = new Date(slot.time);
                          const timeStr = format(t, "h:mm a");
                          const isSelected = selectedSlot === slot.time;
                          const slotIdx = slots.findIndex((s) => s.time === slot.time);
                          const canStart = canStartAt(slots, slotIdx, duration);

                          return (
                            <Button
                              key={slot.time}
                              variant={isSelected ? "default" : "outline"}
                              size="sm"
                              disabled={!canStart}
                              onClick={() => setSelectedSlot(slot.time)}
                              className={cn(
                                "text-xs",
                                !canStart && "opacity-40",
                                isSelected && "ring-2 ring-primary"
                              )}
                            >
                              {timeStr}
                            </Button>
                          );
                        })}
                      </div>

                      {selectedSlot && (
                        <div className="mt-6 rounded-lg border border-border bg-muted/50 p-4">
                          <h3 className="font-medium text-foreground mb-2">Booking Summary</h3>
                          <div className="space-y-1 text-sm text-muted-foreground">
                            <p><span className="font-medium text-foreground">Bay:</span> {bayLabel}</p>
                            <p><span className="font-medium text-foreground">City:</span> {effectiveCity}</p>
                            <p><span className="font-medium text-foreground">Session:</span> {sessionType === "coaching" ? "Coaching" : "Practice"}
                              {needsApproval && <Badge variant="outline" className="ml-2 text-amber-600 border-amber-300">Needs Approval</Badge>}
                            </p>
                            <p><span className="font-medium text-foreground">Date:</span> {format(new Date(selectedSlot), "PPP")}</p>
                            <p><span className="font-medium text-foreground">Time:</span> {format(new Date(selectedSlot), "h:mm a")} – {endTime ? format(new Date(endTime), "h:mm a") : ""}</p>
                            <p><span className="font-medium text-foreground">Duration:</span> {duration / 60}h</p>
                            {needsApproval && <p><span className="font-medium text-foreground">Hours deducted:</span> Deducted on approval</p>}
                          </div>
                          <BookingPaymentActions
                            remaining={balance?.remaining ?? 0}
                            hoursRequired={hoursToDeduct}
                            hoursLoading={hoursLoading}
                            hoursError={hoursError}
                            needsApproval={needsApproval}
                            coaching={sessionType === "coaching"}
                            canBook={canBook}
                            pending={createBooking.isPending}
                            onBook={handleBook}
                            paymentUrl={`/book?${new URLSearchParams({ city: effectiveCity, bay: currentBay?.id || "", date: dateStr || "", start: selectedSlot, duration: String(duration), players: String(numPlayers) })}`}
                          />
                        </div>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
