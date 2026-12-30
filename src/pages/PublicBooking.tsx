import { useState, useMemo, useEffect } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import {
  CalendarIcon, Clock, MapPin, Loader2, LayoutGrid,
  ArrowLeft, ArrowRight, CreditCard, Timer,
  User, Mail, Phone, CheckCircle2, Users,
} from "lucide-react";
import { format, addDays } from "date-fns";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { useBays, useAvailableSlots, useCreateBooking, useUserHoursBalance, useCities, useUserProfile, useAppCalendarCities } from "@/hooks/useBookings";
import { bayChoices, bayTypeOf, canStartAt, practiceHoursFor, priceRowFor } from "@/lib/bay-types";
import { getBookableWindow } from "@/lib/extended-hours";
import { useBayPricing, useBookingRateDayType } from "@/hooks/usePricing";
import { useBayHolidays } from "@/hooks/useBayHolidays";
import { isDateBlocked } from "@/lib/bay-schedule-utils";
import { useToast } from "@/hooks/use-toast";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { CouponInput } from "@/components/shop/CouponInput";
import { ValidateCouponResult, calculateDiscount, getSessionId, useRedeemCoupon } from "@/hooks/useCoupons";
import { BookingTerms } from "@/components/BookingTerms";
import { waitForPaymentFinalization } from "@/hooks/usePaymentFinalization";
import { PAYMENT_CANCELLED, payForOrder, type CheckoutOrder } from "@/lib/online-checkout";
import { useMemberCredit, creditMoney } from "@/hooks/useMemberCredit";
import { Checkbox } from "@/components/ui/checkbox";
import { useQueryClient } from "@tanstack/react-query";

type Step = "select" | "payment" | "confirm";

export default function PublicBooking() {
  const [prefill] = useState(() => new URLSearchParams(window.location.search));
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: credit, error: creditError, refetch: refreshCredit } = useMemberCredit();
  const [useCredit, setUseCredit] = useState(false);
  const { toast } = useToast();
  const { data: bays, isLoading: loadingBays } = useBays();
  const { data: balance } = useUserHoursBalance();
  const { data: profile } = useUserProfile();
  const { data: bayPricing } = useBayPricing();
  const createBooking = useCreateBooking();
  const redeemCoupon = useRedeemCoupon();
  const [appliedCoupon, setAppliedCoupon] = useState<ValidateCouponResult | null>(null);
  const [couponDiscount, setCouponDiscount] = useState(0);

  const [step, setStep] = useState<Step>("select");
  const [selectedCity, setSelectedCity] = useState(prefill.get("city") || "");
  const [selectedBayId, setSelectedBayId] = useState(prefill.get("bay") || "");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(() => { const date = prefill.get("date"); return date && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) ? new Date(`${date}T12:00:00`) : undefined; });
  const [selectedSlot, setSelectedSlot] = useState<string | null>(() => { const start = prefill.get("start"); return start && Number.isFinite(Date.parse(start)) ? new Date(start).toISOString() : null; });
  const [duration, setDuration] = useState(() => [60, 90, 120, 150, 180].includes(Number(prefill.get("duration"))) ? Number(prefill.get("duration")) : 60);
  const [numPlayers, setNumPlayers] = useState(() => { const n = Number(prefill.get("players")); return Number.isInteger(n) && n >= 1 && n <= 6 ? n : 1; });
  const sessionType = numPlayers === 1 ? "individual" : numPlayers === 2 ? "couple" : "group";

  // Payment method: "hours" or "pay"
  const [paymentMethod, setPaymentMethod] = useState<"hours" | "pay">("pay");

  // Guest info (non-logged-in)
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");

  const [bookingComplete, setBookingComplete] = useState(false);
  // True when payment succeeded but server confirmation took longer than the
  // polling window — the webhook/cron finishes it and emails the member.
  const [confirmationPending, setConfirmationPending] = useState(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);

  const isGuest = !user;

  // Cities from unified hook
  const { data: cities = [] } = useCities();

  const cityBays = useMemo(() => {
    return (bays ?? []).filter((b: any) => b.city === selectedCity && b.is_active);
  }, [bays, selectedCity]);

  // App-calendar cities offer one choice per bay type; the server picks a free bay.
  const appCalendarCities = useAppCalendarCities();
  const choices = useMemo(() => bayChoices(cityBays, appCalendarCities.has(selectedCity)), [cityBays, appCalendarCities, selectedCity]);
  const effectiveBayId = choices.length === 1 ? choices[0]?.bay.id : selectedBayId;
  const currentChoice = choices.find((c) => c.bay.id === effectiveBayId);
  const currentBay = currentChoice?.bay;
  const bayLabel = currentChoice?.label ?? "the bay";

  const dateStr = selectedDate ? format(selectedDate, "yyyy-MM-dd") : undefined;

  // Auto-apply extended hours window for logged-in users with the access flag.
  // Guests always get the normal window. No toggle is shown — matches the design
  // where eligible members see extended slots transparently on login.
  const includeExtended = !!user && !!(profile as any)?.extended_hours_access;
  const bookableWindow = getBookableWindow(currentBay as any, includeExtended, selectedDate);

  // Fetch real-time slots for ALL users (including guests)
  const { data: slots, isLoading: loadingSlots } = useAvailableSlots(
    currentBay?.id,
    dateStr,
    bookableWindow?.openTime,
    bookableWindow?.closeTime,
    { refetchInterval: 30000, includeExtended }
  );

  // The server decides weekday/weekend pricing from the actual start instant,
  // including city date overrides and the optional peak-hour rule.
  const { data: rateDayType } = useBookingRateDayType(currentBay?.id, selectedSlot);
  const currentPrice = useMemo(() => {
    if (!selectedCity || !bayPricing || !rateDayType) return null;
    return priceRowFor(bayPricing, selectedCity, bayTypeOf(currentBay), rateDayType, (s) => s === sessionType);
  }, [selectedCity, bayPricing, rateDayType, sessionType, currentBay]);

  const totalCost = currentPrice ? currentPrice.price_per_hour * (duration / 60) : 0;
  const finalBookingTotal = Math.max(0, totalCost - couponDiscount);
  const currency = currentPrice?.currency || "INR";
  const availableCredit = credit?.balances.find(b => b.currency === currency)?.available ?? 0;
  const appliedCredit = useCredit && user && paymentMethod === "pay" ? Math.min(availableCredit, finalBookingTotal) : 0;
  const onlinePayable = Math.round((finalBookingTotal - appliedCredit) * 100) / 100;

  const endTime = useMemo(() => {
    if (!selectedSlot) return null;
    return new Date(new Date(selectedSlot).getTime() + duration * 60 * 1000).toISOString();
  }, [selectedSlot, duration]);

  const canProceedToPayment = selectedCity && currentBay && selectedDate && selectedSlot;
  // null when this bay can't be booked with member hours (e.g. Bunker Bay set to pay only).
  const hoursNeeded = practiceHoursFor(currentBay, duration);
  const hoursAllowed = !!user && hoursNeeded !== null;
  const hasEnoughHours = hoursNeeded !== null && (balance?.remaining ?? 0) >= hoursNeeded;
  useEffect(() => {
    if (!hoursAllowed && paymentMethod === "hours") setPaymentMethod("pay");
  }, [hoursAllowed, paymentMethod]);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const maxDate = addDays(today, 30);

  // Holiday data for selected city
  const { data: holidays = [] } = useBayHolidays(selectedCity);
  const weeklyOffDays: number[] = currentBay?.weekly_off_days ?? [];

  const disableDate = (date: Date) => {
    if (date < today || date > maxDate) return true;
    if (!currentBay) return false;
    return isDateBlocked(date, weeklyOffDays, holidays, currentBay.id);
  };

  const handleConfirmBooking = async () => {
    if (!selectedSlot || !endTime || !currentBay) return;
    setIsProcessing(true);
    const requestId = crypto.randomUUID();
    let creditCheckoutStarted = false;
    let paymentReceived = false;

    try {
      if (hoursAllowed && paymentMethod === "hours") {
        // Member booking with hours — no payment needed
        await createBooking.mutateAsync({
          start_time: selectedSlot,
          end_time: endTime,
          duration_minutes: duration,
          city: selectedCity,
          bay_id: currentBay.id,
          bay_name: bayLabel,
          session_type: sessionType,
          num_players: numPlayers,
        });
        setBookingComplete(true);
        toast({ title: "Booking Confirmed!", description: "Hours have been deducted from your balance." });
      } else {
        // Online payment through the city's chosen gateway (Razorpay or Cashfree)
        const amountToCharge = finalBookingTotal;
        if (amountToCharge <= 0) {
          toast({ title: "Error", description: "Price not available for this selection.", variant: "destructive" });
          setIsProcessing(false);
          return;
        }

        // 1. Create the payment order. The server prices the booking, picks the
        // city's payment account and records the pending checkout itself; the
        // gateway's payment alert (with the cron reconciler as backstop) is the ONLY
        // thing that creates the booking, revenue row, calendar event and emails.
        const orderRes = await supabase.functions.invoke("create-razorpay-order", {
          body: {
            purpose: "booking",
            bay_id: currentBay.id,
            start_time: selectedSlot,
            duration_minutes: duration,
            session_type: sessionType,
            num_players: numPlayers,
            use_credit: appliedCredit > 0,
            request_id: appliedCredit > 0 ? requestId : undefined,
            local_date: selectedDate ? format(selectedDate, "yyyy-MM-dd") : "",
            coupon_code: appliedCoupon?.code || undefined,
            coupon_session_id: user ? undefined : getSessionId(),
            guest: user ? undefined : { name: guestName, email: guestEmail, phone: guestPhone },
          },
        });

        if (orderRes.error || orderRes.data?.error) {
          throw new Error(orderRes.data?.error || orderRes.error?.message || "Failed to create payment order");
        }

        const checkoutOrder = orderRes.data as CheckoutOrder;
        creditCheckoutStarted = Number(checkoutOrder.credit_amount) > 0;
        if (checkoutOrder.booking_id) {
          paymentReceived = true;
          setBookingComplete(true);
          toast({ title: "Booking Confirmed!", description: "Paid using your available credit." });
          return;
        }

        // 2. Open the payment window. The slot is held only while it is open.
        await payForOrder(checkoutOrder, {
          description: `${bayLabel} · ${duration / 60}h ${sessionType}`,
          prefill: user ? undefined : { name: guestName, email: guestEmail, contact: guestPhone },
        });
        paymentReceived = true;

        // 3. The server (authoritative) finalizes the booking, revenue row,
        // calendar event and emails for BOTH guests and signed-in members.
        // The browser only polls the pending row — it never creates the booking.
        setIsFinalizing(true);
        const result = await waitForPaymentFinalization(
          user ? "pending_bookings" : "pending_guest_bookings",
          checkoutOrder.order_id,
        );
        if (result.status === "failed") {
          throw new Error(result.error_message || "Booking failed");
        }
        // 'timeout' is OK: the payment alert or cron will finalize within a few minutes.
        const finalizationTimedOut = result.status === "timeout";

        // Redeem coupon if applied
        if (appliedCoupon?.coupon_id) {
          try {
            await redeemCoupon.mutateAsync({
              coupon_id: appliedCoupon.coupon_id,
              discount_applied: couponDiscount,
            });
          } catch {
            // Non-blocking
          }
        }

        setAppliedCoupon(null);
        setCouponDiscount(0);
        setConfirmationPending(finalizationTimedOut);
        setBookingComplete(true);
        if (finalizationTimedOut) {
          toast({
            title: "Payment received",
            description: "Your booking is being confirmed — you'll get an email shortly.",
          });
        } else {
          toast({ title: "Booking Confirmed!", description: "Payment processed successfully." });
        }

      }
    } catch (err: any) {
      if (creditCheckoutStarted && !paymentReceived) {
        const { data, error } = await supabase.functions.invoke("create-razorpay-order", { body: { purpose: "release_credit", request_id: requestId } });
        if (error || data?.error) toast({ title: "Credit temporarily reserved", description: "It becomes available again when the ten-minute payment window ends.", variant: "destructive" });
      }
      if (err.message !== PAYMENT_CANCELLED) {
        toast({ title: "Booking Failed", description: err.message, variant: "destructive" });
      }
    } finally {
      setIsProcessing(false);
      setIsFinalizing(false);
      for (const key of ["member_credit", "my_bookings", "available_slots", "advance_balance", "advance_transactions"]) queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  // Confirmation screen
  if (bookingComplete) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <Navbar />
        <main className="flex-1 flex items-center justify-center py-12">
          <Card className="max-w-md w-full mx-4">
            <CardContent className="p-8 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
                <CheckCircle2 className="h-8 w-8 text-primary" />
              </div>
              <h2 className="font-display text-2xl font-bold text-foreground">
                {confirmationPending ? "Payment received" : "Booking Confirmed!"}
              </h2>
              <p className="mt-2 text-muted-foreground">
                {confirmationPending
                  ? `We've received your payment. Your session at ${bayLabel} is being confirmed — you'll get a confirmation email shortly.`
                  : `Your session at ${bayLabel} on ${selectedDate ? format(selectedDate, "PPP") : ""} has been confirmed.`}
              </p>

              <div className="mt-6 space-y-2 text-sm text-left rounded-lg bg-muted/50 p-4">
                <p><span className="font-medium">City:</span> {selectedCity}</p>
                <p><span className="font-medium">Bay:</span> {bayLabel}</p>
                <p><span className="font-medium">Time:</span> {selectedSlot && format(new Date(selectedSlot), "h:mm a")} – {endTime && format(new Date(endTime), "h:mm a")}</p>
                <p><span className="font-medium">Duration:</span> {duration / 60}h</p>
              </div>
              <div className="mt-6 flex flex-col gap-2">
                {user ? (
                  <Link to="/my-bookings">
                    <Button className="w-full">View My Bookings</Button>
                  </Link>
                ) : (
                  <Link to="/auth?mode=signup">
                    <Button className="w-full">Join EdgeCollective for More Benefits</Button>
                  </Link>
                )}
                <Link to="/">
                  <Button variant="outline" className="w-full">Back to Home</Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {isFinalizing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 backdrop-blur-sm p-4">
          <Card className="max-w-md w-full">
            <CardContent className="p-8 text-center">
              <Loader2 className="mx-auto mb-4 h-10 w-10 animate-spin text-primary" />
              <h2 className="font-display text-xl font-bold text-foreground">Payment received</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Finalizing your booking — please don't close this window or press back. This can take up to 30 seconds.
              </p>
            </CardContent>
          </Card>
        </div>
      )}
      <Navbar />
      <main className="flex-1 py-8">
        <div className="container mx-auto max-w-3xl px-4">
          {/* Header */}
          <div className="mb-6">
            <h1 className="font-display text-3xl font-bold text-foreground">Book a Bay</h1>
            <p className="mt-1 text-muted-foreground">
              {isGuest ? "No account needed — book and pay instantly" : "Use your hours or pay per session"}
            </p>
          </div>

          {/* Step Indicator */}
          <div className="mb-8 flex items-center gap-2">
            {[
              { key: "select", label: "Select" },
              { key: "payment", label: "Pay" },
            ].map((s, i) => (
              <div key={s.key} className="flex items-center gap-2">
                {i > 0 && <div className="h-px w-8 bg-border" />}
                <div className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium transition-colors",
                  step === s.key ? "bg-primary text-primary-foreground" :
                    (step === "confirm" || (step === "payment" && s.key === "select"))
                      ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"
                )}>
                  {i + 1}
                </div>
                <span className={cn("text-sm", step === s.key ? "font-medium text-foreground" : "text-muted-foreground")}>
                  {s.label}
                </span>
              </div>
            ))}
          </div>

          {/* STEP 1: Select Bay/Date/Time */}
          {step === "select" && (
            <div className="space-y-4">
              {/* City */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <MapPin className="h-4 w-4" /> City
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Select value={selectedCity} onValueChange={(v) => { setSelectedCity(v); setSelectedBayId(""); setSelectedSlot(null); }}>
                    <SelectTrigger><SelectValue placeholder="Select city" /></SelectTrigger>
                    <SelectContent>
                      {cities.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </CardContent>
              </Card>

              {/* Bay */}
              {selectedCity && choices.length > 1 && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <LayoutGrid className="h-4 w-4" /> Bay
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Select value={effectiveBayId} onValueChange={(v) => { setSelectedBayId(v); setSelectedSlot(null); }}>
                      <SelectTrigger><SelectValue placeholder="Select bay" /></SelectTrigger>
                      <SelectContent>
                        {choices.map((c) => <SelectItem key={c.bay.id} value={c.bay.id}>{c.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </CardContent>
                </Card>
              )}

              {/* Date */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <CalendarIcon className="h-4 w-4" /> Date
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !selectedDate && "text-muted-foreground")}>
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
                        className="p-3 pointer-events-auto"
                      />
                    </PopoverContent>
                  </Popover>
                </CardContent>
              </Card>

              {/* Number of Players */}
              {currentBay && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Users className="h-4 w-4" /> Number of Players
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-3">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-9 w-9"
                        disabled={numPlayers <= 1}
                        onClick={() => setNumPlayers((p) => Math.max(1, p - 1))}
                      >
                        −
                      </Button>
                      <span className="w-10 text-center text-lg font-medium">{numPlayers}</span>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-9 w-9"
                        disabled={numPlayers >= 6}
                        onClick={() => setNumPlayers((p) => Math.min(6, p + 1))}
                      >
                        +
                      </Button>
                      <Badge variant="secondary" className="ml-2 text-xs">
                        {sessionType === "individual" ? "Individual" : sessionType === "couple" ? "Couple" : "Group"} rate
                      </Badge>
                    </div>
                    {currentPrice ? (
                      <p className="mt-2 text-sm text-muted-foreground">
                        ₹{currentPrice.price_per_hour}/hr · {currentPrice.label || currentPrice.session_type}
                      </p>
                    ) : selectedDate && !selectedSlot ? (
                      <p className="mt-2 text-xs text-muted-foreground">Choose a time slot to see the applicable rate.</p>
                    ) : null}
                  </CardContent>
                </Card>
              )}

              {/* Duration */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Clock className="h-4 w-4" /> Duration
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Select value={String(duration)} onValueChange={(v) => { setDuration(Number(v)); setSelectedSlot(null); }}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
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

              {/* Time Slots */}
              {currentBay && selectedDate && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Available Slots</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {loadingSlots ? (
                      <div className="flex justify-center py-8">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                      </div>
                    ) : !slots?.length ? (
                      <p className="text-center text-muted-foreground py-8">No slots available</p>
                    ) : (
                      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                        {slots.map((slot) => {
                          const t = new Date(slot.time);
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
                              className={cn("text-xs", !canStart && "opacity-40", isSelected && "ring-2 ring-primary")}
                            >
                              {format(t, "h:mm a")}
                            </Button>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* First-time golfer notice */}
              <p className="text-sm text-amber-600 dark:text-amber-500">
                *For first time golfers, there will be an additional charge of 500/group or 250/person/couple towards basic coaching charges. This additional payment will be collected when you check-in at our facility.
              </p>

              {/* Proceed Button */}
              <Button
                className="w-full"
                size="lg"
                disabled={!canProceedToPayment}
                onClick={() => setStep("payment")}
              >
                Continue to Payment
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          )}

          {/* STEP 2: Payment Method */}
          {step === "payment" && (
            <div className="space-y-4">
              <Button variant="ghost" size="sm" onClick={() => setStep("select")} className="mb-2">
                <ArrowLeft className="mr-2 h-4 w-4" /> Back
              </Button>

              {/* Booking Summary */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Booking Summary</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">Bay</span><span className="font-medium">{bayLabel}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">City</span><span className="font-medium">{selectedCity}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Date</span><span className="font-medium">{selectedDate && format(selectedDate, "PPP")}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Time</span><span className="font-medium">{selectedSlot && format(new Date(selectedSlot), "h:mm a")} – {endTime && format(new Date(endTime), "h:mm a")}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Duration</span><span className="font-medium">{duration / 60}h</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Type</span><span className="font-medium capitalize">{sessionType}</span></div>
                  {currentPrice && (
                    <>
                      {couponDiscount > 0 && (
                        <>
                          <div className="flex justify-between border-t pt-2 mt-2">
                            <span className="text-muted-foreground">Subtotal</span>
                            <span className="font-medium">₹{totalCost.toLocaleString()}</span>
                          </div>
                          <div className="flex justify-between text-primary">
                            <span>Coupon Discount</span>
                            <span>−₹{couponDiscount.toLocaleString()}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="font-medium">Total</span>
                            <span className="font-bold text-primary">₹{finalBookingTotal.toLocaleString()}</span>
                          </div>
                        </>
                      )}
                      {couponDiscount === 0 && (
                        <div className="flex justify-between border-t pt-2 mt-2">
                          <span className="font-medium">Total</span>
                          <span className="font-bold text-primary">₹{totalCost.toLocaleString()}</span>
                        </div>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>

              {/* Coupon Code */}
              {paymentMethod === "pay" && totalCost > 0 && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Coupon Code</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CouponInput
                      orderTotal={totalCost}
                      appliedCoupon={appliedCoupon}
                      onApply={(result, discount) => {
                        setAppliedCoupon(result);
                        setCouponDiscount(discount);
                      }}
                      onRemove={() => {
                        setAppliedCoupon(null);
                        setCouponDiscount(0);
                      }}
                    />
                  </CardContent>
                </Card>
              )}

              {/* Guest Info (if not logged in) */}
              {isGuest && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Your Details</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div>
                      <Label htmlFor="guestName" className="flex items-center gap-1.5 mb-1.5">
                        <User className="h-3.5 w-3.5" /> Full Name *
                      </Label>
                      <Input id="guestName" value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="John Doe" />
                      {!guestName.trim() && <p className="text-xs text-destructive mt-1">Name is required</p>}
                    </div>
                    <div>
                      <Label htmlFor="guestEmail" className="flex items-center gap-1.5 mb-1.5">
                        <Mail className="h-3.5 w-3.5" /> Email *
                      </Label>
                      <Input id="guestEmail" type="email" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} placeholder="you@example.com" />
                      {!guestEmail.trim() && <p className="text-xs text-destructive mt-1">Email is required</p>}
                    </div>
                    <div>
                      <Label htmlFor="guestPhone" className="flex items-center gap-1.5 mb-1.5">
                        <Phone className="h-3.5 w-3.5" /> Phone *
                      </Label>
                      <PhoneInput id="guestPhone" value={guestPhone} onChange={setGuestPhone} />
                      {!guestPhone.trim() && <p className="text-xs text-destructive mt-1">Phone is required</p>}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Payment Method Selection */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Payment Method</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {/* Hours option - only for logged in members */}
                  {hoursAllowed && (
                    <button
                      onClick={() => { setPaymentMethod("hours"); setTermsAccepted(false); }}
                      className={cn(
                        "w-full flex items-center gap-4 rounded-lg border p-4 text-left transition-colors",
                        paymentMethod === "hours"
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "border-border hover:bg-muted/50"
                      )}
                    >
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                        <Timer className="h-5 w-5 text-primary" />
                      </div>
                      <div className="flex-1">
                        <p className="font-medium text-foreground">Use Bay Hours</p>
                        <p className="text-sm text-muted-foreground">
                          Balance: {balance?.remaining ?? 0}h · Deducts {hoursNeeded}h
                        </p>
                      </div>
                      {!hasEnoughHours && (
                        <Badge variant="destructive" className="text-xs">Insufficient</Badge>
                      )}
                    </button>
                  )}

                  {/* Pay option */}
                  <button
                    onClick={() => setPaymentMethod("pay")}
                    className={cn(
                      "w-full flex items-center gap-4 rounded-lg border p-4 text-left transition-colors",
                      paymentMethod === "pay"
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-border hover:bg-muted/50"
                    )}
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent/10">
                      <CreditCard className="h-5 w-5 text-accent" />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium text-foreground">Pay Now</p>
                      <p className="text-sm text-muted-foreground">
                        {finalBookingTotal > 0 ? `₹${finalBookingTotal.toLocaleString()}` : "Price TBD"} · Pay online: UPI / Card
                      </p>
                    </div>
                  </button>
                  {user && paymentMethod === "pay" && (
                    <div className="border-t border-border pt-3 space-y-2">
                      {creditError ? <div role="alert" className="text-sm"><p className="text-destructive">Available credit could not be checked.</p><Button variant="outline" size="sm" onClick={() => refreshCredit()}>Retry</Button></div> : (
                        <label className="flex items-start gap-3 text-sm cursor-pointer">
                          <Checkbox checked={useCredit && availableCredit > 0} disabled={availableCredit <= 0 || isProcessing} onCheckedChange={checked => setUseCredit(checked === true)} />
                          <span><span className="font-medium">Use available credit</span><span className="block text-muted-foreground">{creditMoney(availableCredit, currency)} available</span></span>
                        </label>
                      )}
                      {appliedCredit > 0 && <div className="space-y-1 text-sm"><p className="flex justify-between gap-2"><span>Credit applied</span><span>{creditMoney(appliedCredit, currency)}</span></p><p className="flex justify-between gap-2 font-medium"><span>Pay online</span><span>{creditMoney(onlinePayable, currency)}</span></p></div>}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Terms & Conditions — only for pay-now */}
              {paymentMethod === "pay" && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Terms & Conditions</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <BookingTerms
                      slug="booking-terms"
                      accepted={termsAccepted}
                      onAcceptedChange={setTermsAccepted}
                    />
                  </CardContent>
                </Card>
              )}

              {/* Confirm Button */}
              <Button
                className="w-full"
                size="lg"
                disabled={
                  isProcessing ||
                  (paymentMethod === "hours" && !hasEnoughHours) ||
                  (paymentMethod === "pay" && !termsAccepted) ||
                  (isGuest && (!guestName.trim() || !guestEmail.trim() || !guestPhone.trim()))
                }
                onClick={handleConfirmBooking}
              >
                {isProcessing ? (
                  <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Processing...</>
                ) : paymentMethod === "hours" ? (
                  `Confirm & Deduct ${hoursNeeded}h`
                ) : (
                  appliedCredit > 0 && onlinePayable === 0 ? "Confirm & Use Credit" : `Pay ${creditMoney(onlinePayable, currency)} & Book`
                )}
              </Button>

              {isGuest && (
                <p className="text-center text-sm text-muted-foreground">
                  Already a member? <Link to="/auth" className="text-primary underline">Sign in</Link> to use your hours
                </p>
              )}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
