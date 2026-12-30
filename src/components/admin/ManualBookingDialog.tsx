import { useState, useMemo, useEffect, useCallback } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { PhoneInput } from "@/components/ui/phone-input";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  CalendarIcon, Clock, MapPin, Loader2, LayoutGrid,
  ArrowLeft, ArrowRight, User, CheckCircle2, Users, Banknote, Search, Hourglass, AlertTriangle, Wallet,
} from "lucide-react";
import { format, addDays } from "date-fns";
import { cn } from "@/lib/utils";
import { useBays, useCities, useAvailableSlots } from "@/hooks/useBookings";
import { getBookableWindow } from "@/lib/extended-hours";
import { bayTypeOf, practiceHoursFor, priceRowFor } from "@/lib/bay-types";
import { Switch } from "@/components/ui/switch";
import { useAdminCity } from "@/contexts/AdminCityContext";
import { useBayPricing, useBookingRateDayType } from "@/hooks/usePricing";
import { useOfflinePaymentMethods } from "@/hooks/useOfflinePaymentMethods";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
// useCreateInvoice / calculateLineItems / useProducts removed — the DB trigger
// `auto_create_invoice_after_revenue` now generates the invoice for manual
// bookings. Keeping this client-side call caused duplicate orphan invoices.

import { useAuth } from "@/contexts/AuthContext";
import { useAdmin } from "@/hooks/useAdmin";
import { useAdvanceBalance } from "@/hooks/useAdvanceAccount";
import { useProfileBillingInfo } from "@/hooks/useCorporateAccounts";
import { Building2 } from "lucide-react";
import { resolveCorporateSelection } from "@/lib/corporate-selection";
import type { CalendarSlot } from "@/lib/day-schedule";

type Step = "customer" | "slot" | "payment" | "confirm";
type CustomerMode = "existing" | "new";
type PaymentMode = "manual" | "hours";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  participantOf?: any | null; // when set, dialog adds a participant to this existing booking
  prefill?: CalendarSlot | null; // slot picked on the Bookings calendar
  profileId?: string | null; // selected member from Adjust Hours
}

export function ManualBookingDialog({ open, onOpenChange, participantOf, prefill, profileId }: Props) {

  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { data: bays } = useBays();
  const { data: bayPricing } = useBayPricing();
  const { data: offlineMethods } = useOfflinePaymentMethods();
  // products / createInvoice no longer needed — see comment near imports

  const { data: cities = [] } = useCities();
  const { selectedCity: globalCity } = useAdminCity();
  const { isAdmin, assignedCities } = useAdmin();

  const availableCities = isAdmin ? cities : cities.filter((c) => assignedCities.includes(c));

  const [step, setStep] = useState<Step>("customer");
  const [customerMode, setCustomerMode] = useState<CustomerMode>("existing");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<any>(null);
  const [hoursBalance, setHoursBalance] = useState<number | null>(null);
  const [advanceDrawdown, setAdvanceDrawdown] = useState<number>(0);

  // New guest fields
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");

  // Slot fields
  const [selectedCity, setSelectedCity] = useState("");
  const [selectedBayId, setSelectedBayId] = useState("");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>();
  const [startHour, setStartHour] = useState("10");
  const [startMinute, setStartMinute] = useState("00");
  const [duration, setDuration] = useState(60);
  const [numPlayers, setNumPlayers] = useState(1);
  const [sessionType, setSessionType] = useState<string>("practice");

  // Payment fields
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("manual");
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState("");
  const [paymentReference, setPaymentReference] = useState("");

  // Extended hours: opt-in toggle, only available when the selected member has access.
  // Defaults to off so the admin slot grid mirrors the public booking flow and avoids
  // pulling in early-morning calendar conflicts that previously blanked out availability.
  const [showExtended, setShowExtended] = useState(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [bookingComplete, setBookingComplete] = useState(false);

  useEffect(() => {
    if (globalCity) setSelectedCity(globalCity);
  }, [globalCity]);

  const isParticipantMode = !!participantOf;

  useEffect(() => {
    if (!open || !profileId || participantOf) return;
    let cancelled = false;
    supabase.from("profiles").select("id, user_id, display_name, email, phone, user_type, extended_hours_access").eq("id", profileId).maybeSingle().then(({ data, error }) => {
      if (cancelled) return;
      if (error || !data) { toast({ title: "Unable to select member", description: "Select the customer in Manual Booking.", variant: "destructive" }); return; }
      setCustomerMode("existing");
      setSelectedProfile(data);
      setPaymentMode("hours");
    });
    return () => { cancelled = true; };
  }, [open, profileId, participantOf, toast]);

  // Prefill slot fields from the parent booking when adding a participant.
  useEffect(() => {
    if (!open || !participantOf) return;
    setSelectedCity(participantOf.city || "");
    if (participantOf.bay_id) setSelectedBayId(participantOf.bay_id);
    const start = new Date(participantOf.start_time);
    setSelectedDate(start);
    setStartHour(String(start.getHours()).padStart(2, "0"));
    setStartMinute(String(start.getMinutes()).padStart(2, "0"));
    setDuration(participantOf.duration_minutes || 60);
    setSessionType(participantOf.session_type || "practice");
  }, [open, participantOf]);

  // Prefill city, bay, date and start time from a calendar slot; staff can still change them.
  useEffect(() => {
    if (!open || !prefill || participantOf) return;
    const [h, m] = prefill.time.split(":");
    setSelectedCity(prefill.city);
    setSelectedBayId(prefill.bayId);
    setSelectedDate(new Date(`${prefill.date}T00:00:00`));
    setStartHour(h);
    setStartMinute(m);
  }, [open, prefill, participantOf]);


  const cityBays = useMemo(() => (bays ?? []).filter((b: any) => b.city === selectedCity && b.is_active), [bays, selectedCity]);
  const effectiveBayId = cityBays.length === 1 ? cityBays[0]?.id : selectedBayId;
  const currentBay = cityBays.find((b: any) => b.id === effectiveBayId);

  // Fetch calendar availability when bay + date are selected.
  // Default to the bay's normal window (matches the public flow). The admin can opt in
  // to extended hours per booking, but only if the selected customer has the
  // `extended_hours_access` flag enabled on their profile.
  const slotDate = selectedDate ? format(selectedDate, "yyyy-MM-dd") : undefined;
  const customerHasExtendedAccess = !!selectedProfile?.extended_hours_access;
  const canUseExtended = customerHasExtendedAccess && !!currentBay?.extended_hours_enabled;
  const effectiveShowExtended = showExtended && canUseExtended;
  const bookableWindow = getBookableWindow(currentBay as any, effectiveShowExtended, selectedDate);
  const { data: availableSlots, isLoading: slotsLoading } = useAvailableSlots(
    currentBay?.id,
    slotDate,
    bookableWindow?.openTime,
    bookableWindow?.closeTime,
    { refetchInterval: 0, includeExtended: effectiveShowExtended, adminMode: true }
  );

  // Detect conflict: check if the selected manual time overlaps any busy slot
  const hasConflict = useMemo(() => {
    if (!availableSlots || !selectedDate || !startHour || !startMinute) return false;
    const startMins = parseInt(startHour) * 60 + parseInt(startMinute);
    const endMins = startMins + duration;
    return availableSlots.some((slot) => {
      if (slot.available) return false;
      const slotDate = new Date(slot.time);
      const h = slotDate.getHours();
      const m = slotDate.getMinutes();
      const slotStart = h * 60 + m;
      const slotEnd = slotStart + 30; // slots are 30-min intervals
      return slotStart < endMins && slotEnd > startMins;
    });
  }, [availableSlots, selectedDate, startHour, startMinute, duration]);

  const handleSlotClick = useCallback((time: string) => {
    const d = new Date(time);
    setStartHour(String(d.getHours()).padStart(2, "0"));
    setStartMinute(String(d.getMinutes()).padStart(2, "0"));
  }, []);

  const playerSessionType = numPlayers === 1 ? "individual" : numPlayers === 2 ? "couple" : "group";

  const startTime = useMemo(() => {
    if (!selectedDate) return null;
    const d = new Date(selectedDate);
    d.setHours(parseInt(startHour), parseInt(startMinute), 0, 0);
    return d.toISOString();
  }, [selectedDate, startHour, startMinute]);

  const endTime = useMemo(() => {
    if (!startTime) return null;
    return new Date(new Date(startTime).getTime() + duration * 60 * 1000).toISOString();
  }, [startTime, duration]);

  const { data: rateDayType } = useBookingRateDayType(currentBay?.id, startTime);
  const currentPrice = useMemo(() => {
    if (!selectedCity || !bayPricing || !selectedDate || !rateDayType) return null;
    if (sessionType === "coaching") {
      // Use coaching rate from bay_pricing (e.g. coaching_60)
      return priceRowFor(bayPricing, selectedCity, bayTypeOf(currentBay), rateDayType, (s) => s.includes("coaching"));
    }
    return priceRowFor(bayPricing, selectedCity, bayTypeOf(currentBay), rateDayType, (s) => s === playerSessionType);
  }, [selectedCity, bayPricing, selectedDate, rateDayType, playerSessionType, sessionType, currentBay]);

  const totalCost = currentPrice ? currentPrice.price_per_hour * (duration / 60) : 0;

  // Search profiles
  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const q = searchQuery.trim().toLowerCase();

      // Search regular profiles
      const { data: profileData } = await supabase
        .from("profiles")
        .select("id, user_id, display_name, email, phone, user_type, extended_hours_access")
        .or(`display_name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%`)
        .limit(10);

      // Search league players by league name, tenant name, or player name
      const { data: leaguePlayers } = await supabase
        .from("league_players" as any)
        .select(`
          id,
          user_id,
          leagues!inner(name, tenant_id, tenants:tenant_id(name))
        `)
        .limit(20);

      // Build league player results that match search query
      const leagueResults: any[] = [];
      const seenUserIds = new Set((profileData ?? []).map((p: any) => p.user_id || p.id));

      if (leaguePlayers) {
        for (const lp of leaguePlayers as any[]) {
          const leagueName = lp.leagues?.name ?? "";
          const tenantName = lp.leagues?.tenants?.name ?? "";
          const tag = `${tenantName} - ${leagueName}`;

          if (
            !tag.toLowerCase().includes(q) &&
            !leagueName.toLowerCase().includes(q) &&
            !tenantName.toLowerCase().includes(q)
          ) continue;

          if (seenUserIds.has(lp.user_id)) {
            // Augment existing profile result with league tag
            const existing = (profileData ?? []).find(
              (p: any) => (p.user_id || p.id) === lp.user_id
            );
          if (existing && !(existing as any).league_tag) {
            (existing as any).league_tag = `League: ${tag}`;
            }
            continue;
          }

          // Fetch profile for this league player
          const { data: profile } = await supabase
            .from("profiles")
            .select("id, user_id, display_name, email, phone, user_type, extended_hours_access")
            .eq("user_id", lp.user_id)
            .single();

          if (profile) {
            seenUserIds.add(lp.user_id);
            leagueResults.push({
              ...profile,
              league_tag: `League: ${tag}`,
            });
          }
        }
      }

      setSearchResults([...(profileData ?? []), ...leagueResults]);
    } finally {
      setIsSearching(false);
    }
  };

  // Fetch hours balance for selected profile using the DB function.
  // Also resets the extended-hours toggle whenever the customer changes so it can't
  // leak across different members with different access levels.
  useEffect(() => {
    setShowExtended(false);
    if (!selectedProfile) { setHoursBalance(null); return; }
    const uid = selectedProfile.user_id || selectedProfile.id;
    supabase
      .rpc("get_hours_balance", { p_user_id: uid })
      .then(({ data, error }) => {
        if (error) { console.error("Failed to fetch hours balance:", error); setHoursBalance(null); return; }
        setHoursBalance(Number(data) || 0);
      });
  }, [selectedProfile]);

  const customerName = customerMode === "existing" ? selectedProfile?.display_name : guestName;
  const customerEmail = customerMode === "existing" ? selectedProfile?.email : guestEmail;
  const customerPhone = customerMode === "existing" ? selectedProfile?.phone : guestPhone;
  const customerUserId = customerMode === "existing" ? (selectedProfile?.user_id || selectedProfile?.id) : null;

  // Advance balance
  const { data: advanceBalance } = useAdvanceBalance(customerUserId);

  // Corporate billing detection (skips per-session payment, defers to monthly invoice)
  const { data: billingInfo, isLoading: billingLoading, error: billingError } = useProfileBillingInfo(
    customerMode === "existing" ? selectedProfile?.id : null
  );
  const [selectedCorporateId, setSelectedCorporateId] = useState("");
  const corporateAccounts = billingInfo?.accounts ?? [];
  const isCorporate = corporateAccounts.length > 0;
  const corporateId = resolveCorporateSelection(corporateAccounts.map(a => a.id), selectedCorporateId);
  const corporateAccount = corporateAccounts.find(a => a.id === corporateId) ?? null;
  useEffect(() => { setSelectedCorporateId(""); }, [selectedProfile?.id, selectedCity, customerMode]);

  // Force manual mode for corporate (no hours, no need for offline method selection)
  useEffect(() => {
    if (isCorporate && paymentMode !== "manual") setPaymentMode("manual");
  }, [isCorporate]); // eslint-disable-line react-hooks/exhaustive-deps

  const canProceedFromCustomer = customerMode === "existing" ? !!selectedProfile : (!!guestName.trim() && (!!guestEmail.trim() || !!guestPhone.trim()));
  const canProceedFromSlot = !!selectedCity && !!currentBay && !!selectedDate && !!startTime;
  // Practice hours follow the bay's setting; null means this bay is pay-only.
  const practiceHours = practiceHoursFor(currentBay, duration);
  const hoursNeeded = sessionType === "coaching" ? (currentBay?.coaching_hours ?? 1) : (practiceHours ?? 0);
  const hoursAccepted = sessionType === "coaching" || practiceHours !== null;
  const canPayWithHours = paymentMode === "hours" && hoursAccepted && hoursBalance !== null && hoursBalance >= hoursNeeded;
  const canConfirm = billingLoading || billingError ? false : isCorporate
    ? !!corporateAccount
    : paymentMode === "hours" ? canPayWithHours : !!selectedPaymentMethod;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const maxDate = addDays(today, 90);
  const isBackdated = !!selectedDate && selectedDate < today;

  const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
  const minutes = ["00", "30"];

  const handleConfirmBooking = async () => {
    if (!startTime || !endTime || !currentBay || !canConfirm || isProcessing) return;
    setIsProcessing(true);

    try {
      if (paymentMode === "hours" && advanceDrawdown > 0) throw new Error("Customer credit cannot be charged for a booking paid with hours. Choose manual payment to use credit.");
      if (paymentMode === "hours") {
        if (!customerUserId) throw new Error("Select a customer");
        const targetUserId = customerUserId;

        // Create booking via calendar-sync — hours deduction handled server-side
        const res = await supabase.functions.invoke("calendar-sync", {
          body: {
            action: "create_booking",
            start_time: startTime,
            end_time: endTime,
            duration_minutes: duration,
            city: selectedCity,
            bay_id: currentBay.id,
            bay_name: currentBay.name,
            session_type: sessionType === "coaching" ? "coaching" : playerSessionType,
            num_players: numPlayers,
            display_name: customerName,
            user_id_override: targetUserId,
            payment_method: "hours",
            parent_booking_id: participantOf?.id || null,

          },
        });
        if (res.error) {
          let errorMsg = "Booking failed";
          try { const body = await (res.error as any).context?.json?.(); errorMsg = body?.error || res.error.message || errorMsg; } catch { errorMsg = res.error.message || errorMsg; }
          throw new Error(errorMsg);
        }
        if (res.data?.error) throw new Error(res.data.error);
      } else {
        // Manual payment → guest_booking flow (creates revenue transaction)
        // For corporate (deferred billing), no revenue tx is created — rolled into monthly invoice.
        const res = await supabase.functions.invoke("calendar-sync", {
          body: {
            action: "guest_booking",
            start_time: startTime,
            end_time: endTime,
            duration_minutes: duration,
            city: selectedCity,
            bay_id: currentBay.id,
            bay_name: currentBay.name,
            session_type: sessionType === "coaching" ? "coaching" : playerSessionType,
            num_players: numPlayers,
            guest_name: customerName,
            guest_email: customerEmail || null,
            guest_phone: customerPhone || null,
            
            payment_id: isCorporate ? null : (paymentReference || null),
            order_id: null,
            amount: isCorporate ? 0 : totalCost,
            currency: currentPrice?.currency || "INR",
            gateway_name: isCorporate ? "corporate_deferred" : selectedPaymentMethod,
            user_id_override: customerUserId || undefined,
            billing_status: isCorporate ? "deferred" : "immediate",
            corporate_account_id: corporateAccount?.id ?? null,
            backdated: isBackdated,
            parent_booking_id: participantOf?.id || null,
            credit_amount: !isCorporate && advanceDrawdown > 0 ? advanceDrawdown : undefined,
            request_id: !isCorporate && advanceDrawdown > 0 ? crypto.randomUUID() : undefined,

          },
        });
        if (res.error) {
          let errorMsg = "Booking failed";
          try { const body = await (res.error as any).context?.json?.(); errorMsg = body?.error || res.error.message || errorMsg; } catch { errorMsg = res.error.message || errorMsg; }
          throw new Error(errorMsg);
        }
        if (res.data?.error) throw new Error(res.data.error);

        // NOTE: We intentionally do NOT call `createInvoice` here for non-corporate
        // manual bookings. The DB trigger `auto_create_invoice_after_revenue` on
        // `revenue_transactions` automatically generates the tax invoice for the
        // guest_booking RTX that calendar-sync just inserted (idempotent by
        // revenue_transaction_id). Calling createInvoice on the client used to
        // generate a *second* orphan revenue transaction + duplicate invoice
        // (see Sreekesh Pai / Jonas double-invoice incidents). Corporate
        // bookings are deferred and get a consolidated monthly invoice; no per-
        // session invoice is needed here either.

      }

      // Invalidate all related queries
      queryClient.invalidateQueries({ queryKey: ["all_bookings"] });
      queryClient.invalidateQueries({ queryKey: ["admin_all_users"] });
      queryClient.invalidateQueries({ queryKey: ["admin_user_booking_history"] });
      queryClient.invalidateQueries({ queryKey: ["member360"] });
      queryClient.invalidateQueries({ queryKey: ["hours-booking-review"] });
      queryClient.invalidateQueries({ queryKey: ["my_bookings"] });
      queryClient.invalidateQueries({ queryKey: ["available_slots"] });
      queryClient.invalidateQueries({ queryKey: ["member_hours"] });
      queryClient.invalidateQueries({ queryKey: ["user_hours_balance"] });
      queryClient.invalidateQueries({ queryKey: ["hours_transactions"] });
      queryClient.invalidateQueries({ queryKey: ["revenue_transactions"] });
      queryClient.invalidateQueries({ queryKey: ["revenue_summary"] });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["advance_balance"] });
      queryClient.invalidateQueries({ queryKey: ["member_credit"] });
      queryClient.invalidateQueries({ queryKey: ["advance_transactions"] });

      setBookingComplete(true);
      toast({ title: "Manual Booking Created!", description: isCorporate ? `Booking deferred to ${corporateAccount?.name} monthly invoice.` : paymentMode === "hours" ? `${hoursNeeded}h deducted from ${customerName}'s balance.` : `Payment via ${selectedPaymentMethod} recorded.` });
    } catch (err: any) {
      toast({ title: "Booking Failed", description: err.message, variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };

  const resetForm = () => {
    setStep("customer");
    setCustomerMode("existing");
    setSearchQuery("");
    setSearchResults([]);
    setSelectedProfile(null);
    setHoursBalance(null);
    setGuestName("");
    setGuestEmail("");
    setGuestPhone("");
    setSelectedCity(globalCity || "");
    setSelectedBayId("");
    setSelectedDate(undefined);
    setStartHour("10");
    setStartMinute("00");
    setDuration(60);
    setNumPlayers(1);
    setSessionType("practice");
    setPaymentMode("manual");
    setSelectedPaymentMethod("");
    setPaymentReference("");
    setBookingComplete(false);
    setIsProcessing(false);
    setAdvanceDrawdown(0);
    setShowExtended(false);
  };

  const handleClose = () => {
    resetForm();
    onOpenChange(false);
  };

  if (bookingComplete) {
    return (
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="max-w-md">
          <div className="p-4 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
              <CheckCircle2 className="h-8 w-8 text-primary" />
            </div>
            <h2 className="text-xl font-bold text-foreground">Booking Created!</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {customerName}'s session at {currentBay?.name} has been confirmed.
            </p>
            <div className="mt-4 space-y-1.5 text-sm text-left rounded-lg bg-muted/50 p-4">
              <p><span className="font-medium">Customer:</span> {customerName}</p>
              <p><span className="font-medium">City:</span> {selectedCity}</p>
              <p><span className="font-medium">Bay:</span> {currentBay?.name}</p>
              <p><span className="font-medium">Date:</span> {selectedDate && format(selectedDate, "PPP")}</p>
              <p><span className="font-medium">Time:</span> {startTime && format(new Date(startTime), "h:mm a")} – {endTime && format(new Date(endTime), "h:mm a")}</p>
              <p className="break-words"><span className="font-medium">Payment:</span> {isCorporate ? `Deferred — ${corporateAccount?.name}` : paymentMode === "hours" ? `${hoursNeeded}h from balance` : `₹${totalCost.toLocaleString()} via ${selectedPaymentMethod}`}</p>
            </div>
            <div className="flex gap-2 mt-4">
              <Button className="flex-1" variant="outline" onClick={handleClose}>Close</Button>
              <Button className="flex-1" onClick={resetForm}>Book Another</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto overflow-x-hidden">
        <DialogHeader>
          <DialogTitle>{isParticipantMode ? "Add Participant" : "Manual Booking"}</DialogTitle>
          {isParticipantMode && participantOf && (
            <p className="text-xs text-muted-foreground mt-1">
              Joining: {participantOf.display_name || "Booking"} · {participantOf.city}
              {participantOf.bay_name ? ` · ${participantOf.bay_name}` : ""} · {format(new Date(participantOf.start_time), "PP h:mm a")}
            </p>
          )}
        </DialogHeader>


        {/* Step Indicator */}
        <div className="flex items-center gap-1.5 mb-4">
          {(["customer", "slot", "payment"] as Step[]).map((s, i) => (
            <div key={s} className="flex items-center gap-1.5">
              {i > 0 && <div className="h-px w-6 bg-border" />}
              <div className={cn(
                "flex h-7 w-7 items-center justify-center rounded-full text-xs font-medium",
                step === s ? "bg-primary text-primary-foreground" :
                  (["customer", "slot", "payment"].indexOf(step) > i) ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"
              )}>
                {i + 1}
              </div>
              <span className={cn("text-xs", step === s ? "font-medium text-foreground" : "text-muted-foreground")}>
                {s === "customer" ? "Customer" : s === "slot" ? "Slot" : "Payment"}
              </span>
            </div>
          ))}
        </div>

        {/* STEP 1: Customer */}
        {step === "customer" && (
          <div className="space-y-4">
            <div className="flex gap-2">
              <Button variant={customerMode === "existing" ? "default" : "outline"} size="sm" onClick={() => setCustomerMode("existing")}>
                <Search className="h-3.5 w-3.5 mr-1" /> Existing Member
              </Button>
              <Button variant={customerMode === "new" ? "default" : "outline"} size="sm" onClick={() => { setCustomerMode("new"); setSelectedProfile(null); }}>
                <User className="h-3.5 w-3.5 mr-1" /> New Guest
              </Button>
            </div>

            {customerMode === "existing" && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <Input
                    placeholder="Search by name, email, or phone..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  />
                  <Button variant="outline" size="icon" onClick={handleSearch} disabled={isSearching}>
                    {isSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  </Button>
                </div>

                {searchResults.length > 0 && (
                  <div className="border rounded-lg divide-y max-h-48 overflow-y-auto">
                    {searchResults.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => setSelectedProfile(p)}
                        className={cn(
                          "w-full p-3 text-left text-sm hover:bg-muted/50 transition-colors",
                          selectedProfile?.id === p.id && "bg-primary/5 border-l-2 border-l-primary"
                        )}
                      >
                        <div className="font-medium">{p.display_name || "Unnamed"}</div>
                        <div className="text-xs text-muted-foreground">
                          {p.email} {p.phone && `· ${p.phone}`}
                          {p.league_tag && (
                            <Badge variant="secondary" className="ml-2 text-[10px]">{p.league_tag}</Badge>
                          )}
                          <Badge variant="outline" className="ml-2 text-[10px]">{p.user_type}</Badge>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {selectedProfile && (
                  <Card className="border-primary/30">
                    <CardContent className="p-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-sm">{selectedProfile.display_name}</p>
                          <p className="text-xs text-muted-foreground">{selectedProfile.email}</p>
                        </div>
                        <div className="flex gap-1.5">
                          {hoursBalance !== null && (
                            <Badge variant="secondary" className="text-xs">
                              <Hourglass className="h-3 w-3 mr-1" /> {hoursBalance.toFixed(1)}h
                            </Badge>
                          )}
                          {advanceBalance != null && advanceBalance > 0 && (
                            <Badge variant="outline" className="text-xs text-primary border-primary/30">
                              <Wallet className="h-3 w-3 mr-1" /> ₹{advanceBalance.toLocaleString()}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}

            {customerMode === "new" && (
              <div className="space-y-3">
                <div>
                  <Label>Full Name *</Label>
                  <Input value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Customer name" className="mt-1" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Email</Label>
                    <Input type="email" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} placeholder="email@example.com" className="mt-1" />
                  </div>
                  <div>
                    <Label>Phone</Label>
                    <div className="mt-1"><PhoneInput value={guestPhone} onChange={setGuestPhone} /></div>
                  </div>
                </div>
              </div>
            )}

            <Button className="w-full" disabled={!canProceedFromCustomer} onClick={() => setStep("slot")}>
              Next: {isParticipantMode ? "Review Slot" : "Select Slot"} <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        )}

        {/* STEP 2: Slot Selection */}
        {step === "slot" && (
          <div className="space-y-4">
            <Button variant="ghost" size="sm" onClick={() => setStep("customer")}>
              <ArrowLeft className="mr-2 h-4 w-4" /> Back
            </Button>

            {isParticipantMode && (
              <div className="rounded-md border border-primary/30 bg-primary/5 p-2.5 text-xs text-primary">
                Slot is locked to the parent booking. No calendar event or conflict check — this rides on the existing session.
              </div>
            )}

            <fieldset disabled={isParticipantMode} className={cn(isParticipantMode && "opacity-70 pointer-events-none")}>



            {/* City */}
            <div>
              <Label className="flex items-center gap-1.5 mb-1.5"><MapPin className="h-3.5 w-3.5" /> City</Label>
              <Select value={selectedCity} onValueChange={(v) => { setSelectedCity(v); setSelectedBayId(""); }}>
                <SelectTrigger><SelectValue placeholder="Select city" /></SelectTrigger>
                <SelectContent>
                  {availableCities.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {/* Bay */}
            {selectedCity && cityBays.length > 1 && (
              <div>
                <Label className="flex items-center gap-1.5 mb-1.5"><LayoutGrid className="h-3.5 w-3.5" /> Bay</Label>
                <Select value={effectiveBayId} onValueChange={setSelectedBayId}>
                  <SelectTrigger><SelectValue placeholder="Select bay" /></SelectTrigger>
                  <SelectContent>
                    {cityBays.map((b: any) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Date */}
            <div>
              <Label className="flex items-center gap-1.5 mb-1.5"><CalendarIcon className="h-3.5 w-3.5" /> Date</Label>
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
                    onSelect={setSelectedDate}
                    disabled={(date) => date > maxDate}
                    modifiers={{ past: (date) => date < today }}
                    modifiersClassNames={{ past: "text-muted-foreground opacity-50" }}
                    initialFocus
                    className="p-3 pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
              {selectedDate && selectedDate < today && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1.5 flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> Backdated entry — accounting only. No calendar sync, no notifications.
                </p>
              )}
            </div>

            {/* Start Time */}
            <div>
              <Label className="flex items-center gap-1.5 mb-1.5"><Clock className="h-3.5 w-3.5" /> Start Time</Label>
              <div className="flex gap-2">
                <Select value={startHour} onValueChange={setStartHour}>
                  <SelectTrigger className="w-[100px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {hours.map((h) => <SelectItem key={h} value={h}>{h}:00</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={startMinute} onValueChange={setStartMinute}>
                  <SelectTrigger className="w-[80px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {minutes.map((m) => <SelectItem key={m} value={m}>:{m}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Extended hours toggle (existing members only, when bay supports it) */}
            {currentBay?.extended_hours_enabled && customerMode === "existing" && (
              <div className="flex items-start justify-between gap-3 rounded-lg border border-border bg-muted/30 p-2.5">
                <div className="space-y-0.5">
                  <Label htmlFor="ext-hours" className="text-xs font-medium flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" /> Show extended hours
                  </Label>
                  <p className="text-[10px] text-muted-foreground">
                    {canUseExtended
                      ? `Includes ${currentBay.extended_open_time?.slice(0, 5)}–${currentBay.extended_close_time?.slice(0, 5)} window.`
                      : "Customer does not have extended-hours access."}
                  </p>
                </div>
                <Switch
                  id="ext-hours"
                  checked={effectiveShowExtended}
                  disabled={!canUseExtended}
                  onCheckedChange={setShowExtended}
                />
              </div>
            )}

            {/* Calendar Availability Grid */}
            {currentBay && selectedDate && (
              <div>
                <Label className="flex items-center gap-1.5 mb-1.5">
                  <CalendarIcon className="h-3.5 w-3.5" /> Slot Availability
                </Label>
                {slotsLoading ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading slots…
                  </div>
                ) : availableSlots && availableSlots.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {availableSlots.map((slot) => {
                      const slotD = new Date(slot.time);
                      const isSelected = String(slotD.getHours()).padStart(2, "0") === startHour && String(slotD.getMinutes()).padStart(2, "0") === startMinute;
                      const isPast = slotD.getTime() < Date.now();
                      return (
                        <button
                          key={slot.time}
                          type="button"
                          onClick={() => slot.available && handleSlotClick(slot.time)}
                          title={isPast ? "Backdated walk-in — no calendar sync, no email" : undefined}
                          className={cn(
                            "px-2 py-1 rounded-md text-xs font-medium border transition-colors",
                            !slot.available
                              ? "bg-muted text-muted-foreground border-transparent cursor-not-allowed line-through opacity-60"
                              : isSelected
                                ? isPast
                                  ? "bg-amber-500 text-white border-amber-600"
                                  : "bg-primary text-primary-foreground border-primary"
                                : isPast
                                  ? "bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800/60"
                                  : "bg-background text-foreground border-border hover:bg-accent hover:text-accent-foreground"
                          )}
                          disabled={!slot.available}
                        >
                          {`${String(slotD.getHours()).padStart(2, "0")}:${String(slotD.getMinutes()).padStart(2, "0")}`}
                          {isPast && slot.available ? <span className="ml-1 opacity-70">· past</span> : null}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">No calendar data available. You can still enter a time manually.</p>
                )}
                <p className="text-[10px] text-muted-foreground mt-1">Tap an available slot to auto-fill start time, or enter manually above.</p>
              </div>
            )}

            {/* Backdated walk-in notice (selected start time is in the past) */}
            {selectedDate && startHour && startMinute && (() => {
              const sel = new Date(selectedDate);
              sel.setHours(parseInt(startHour), parseInt(startMinute), 0, 0);
              const isPastSelection = sel.getTime() < Date.now();
              // Suppress when the date picker's own past-date notice is already showing.
              const dateAlreadyPast = selectedDate < today;
              return isPastSelection && !dateAlreadyPast ? (
                <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800/60 p-2.5 text-xs">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span className="text-amber-900 dark:text-amber-200">
                    Backdated walk-in — accounting only. No calendar event, no confirmation email.
                  </span>
                </div>
              ) : null;
            })()}

            {/* Conflict Warning */}
            {hasConflict && (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-sm">
                <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                <span className="text-destructive">
                  This time overlaps with an existing calendar event. The booking can still be created as an override.
                </span>
              </div>
            )}

            {/* Duration */}
            <div>
              <Label className="flex items-center gap-1.5 mb-1.5"><Clock className="h-3.5 w-3.5" /> Duration</Label>
              <Select value={String(duration)} onValueChange={(v) => setDuration(Number(v))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {isCorporate && <SelectItem value="30">30 minutes</SelectItem>}
                  <SelectItem value="60">1 hour</SelectItem>
                  <SelectItem value="90">1.5 hours</SelectItem>
                  <SelectItem value="120">2 hours</SelectItem>
                  <SelectItem value="150">2.5 hours</SelectItem>
                  <SelectItem value="180">3 hours</SelectItem>
                </SelectContent>
              </Select>
              {isCorporate && (
                <p className="text-[11px] text-muted-foreground mt-1">
                  Corporate accounts can book 30-minute slots.
                </p>
              )}
            </div>

            {/* Players & Session Type */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="flex items-center gap-1.5 mb-1.5"><Users className="h-3.5 w-3.5" /> {isParticipantMode ? "Additional people" : "Players"}</Label>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="icon" className="h-8 w-8" disabled={numPlayers <= 1} onClick={() => setNumPlayers((p) => Math.max(1, p - 1))}>−</Button>
                  <span className="w-8 text-center font-medium">{numPlayers}</span>
                  <Button variant="outline" size="icon" className="h-8 w-8" disabled={numPlayers >= 6} onClick={() => setNumPlayers((p) => Math.min(6, p + 1))}>+</Button>
                </div>
              </div>
              <div>
                <Label className="mb-1.5 block">Session Type</Label>
                <Select value={sessionType} onValueChange={setSessionType}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="practice">Practice</SelectItem>
                    <SelectItem value="coaching">Coaching</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {isCorporate ? (
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-2.5 text-sm flex items-center gap-2">
                <Building2 className="h-4 w-4 text-primary shrink-0" />
                <span><span className="font-medium">Deferred billing</span> — added to {corporateAccount?.name}'s monthly invoice.</span>
              </div>
            ) : currentPrice && paymentMode !== "hours" && (
              <p className="text-sm text-muted-foreground">
                ₹{currentPrice.price_per_hour}/hr · Total: <span className="font-medium text-foreground">₹{totalCost.toLocaleString()}</span>
              </p>
            )}
            </fieldset>


            <Button className="w-full" disabled={!canProceedFromSlot} onClick={() => setStep("payment")}>
              Next: Payment <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        )}


        {/* STEP 3: Payment */}
        {step === "payment" && (
          <div className="space-y-4">
            <Button variant="ghost" size="sm" onClick={() => setStep("slot")}>
              <ArrowLeft className="mr-2 h-4 w-4" /> Back
            </Button>

            {/* Summary */}
            <Card>
              <CardContent className="p-3 space-y-1.5 text-sm">
                <div className="flex justify-between gap-3 min-w-0"><span className="text-muted-foreground shrink-0">Customer</span><span className="font-medium truncate text-right">{customerName}</span></div>
                <div className="flex justify-between gap-3 min-w-0"><span className="text-muted-foreground shrink-0">Bay</span><span className="font-medium truncate text-right">{currentBay?.name}</span></div>
                <div className="flex justify-between gap-3 min-w-0"><span className="text-muted-foreground shrink-0">Date</span><span className="font-medium truncate text-right">{selectedDate && format(selectedDate, "PPP")}</span></div>
                <div className="flex justify-between gap-3 min-w-0"><span className="text-muted-foreground shrink-0">Time</span><span className="font-medium truncate text-right">{startTime && format(new Date(startTime), "h:mm a")} – {endTime && format(new Date(endTime), "h:mm a")}</span></div>
                <div className="flex justify-between gap-3 min-w-0"><span className="text-muted-foreground shrink-0">Duration</span><span className="font-medium text-right">{duration} min</span></div>
                {!isCorporate && currentPrice && (
                  <div className="flex justify-between border-t pt-1.5 mt-1.5">
                    <span className="font-medium">Total</span>
                    <span className="font-bold text-primary">₹{totalCost.toLocaleString()}</span>
                  </div>
                )}
              </CardContent>
            </Card>

            {billingError && <p className="text-sm text-destructive">Could not load corporate memberships. Reopen this booking to retry.</p>}
            {isCorporate && corporateAccounts.length > 1 && <div className="space-y-2">
              <Label>Bill to corporate account</Label>
              <Select value={selectedCorporateId} onValueChange={setSelectedCorporateId}>
                <SelectTrigger><SelectValue placeholder="Select corporate account" /></SelectTrigger>
                <SelectContent>{corporateAccounts.map(a => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>}
            {/* Corporate banner — replaces payment selection entirely */}
            {isCorporate && (
              <Card className="border-primary/30 bg-primary/5">
                <CardContent className="p-3 space-y-1.5 text-sm min-w-0">
                  <div className="flex items-start gap-2 font-medium min-w-0">
                    <Building2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span className="break-words min-w-0">Corporate Account: {corporateAccount?.name}</span>
                  </div>
                  <p className="text-xs text-muted-foreground break-words">
                    {isBackdated
                      ? `Backdated entry for accounting only. Will be added to this corporate's monthly consolidated invoice. No calendar event, no notifications.`
                      : `This session will be added to this corporate's monthly consolidated invoice. No payment is collected now.`}
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Payment Mode Toggle (hidden for corporate) */}
            {!isCorporate && (
              <div className="flex gap-2">
                <Button
                  variant={paymentMode === "manual" ? "default" : "outline"}
                  size="sm"
                  className="flex-1"
                  onClick={() => setPaymentMode("manual")}
                >
                  <Banknote className="h-3.5 w-3.5 mr-1" /> Manual Payment
                </Button>
                {customerMode === "existing" && hoursBalance !== null && hoursBalance > 0 && (
                  <Button
                    variant={paymentMode === "hours" ? "default" : "outline"}
                    size="sm"
                    className="flex-1"
                    onClick={() => setPaymentMode("hours")}
                  >
                    <Hourglass className="h-3.5 w-3.5 mr-1" /> Use Hours ({hoursBalance.toFixed(1)}h)
                  </Button>
                )}
              </div>
            )}

            {paymentMode === "hours" && (
              <Card className={cn("border", canPayWithHours ? "border-primary/30" : "border-destructive/30")}>
                <CardContent className="p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span>Hours needed</span>
                    <span className="font-medium">{hoursNeeded}h</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span>Balance</span>
                    <span className="font-medium">{hoursBalance?.toFixed(1)}h</span>
                  </div>
                  {!canPayWithHours && (
                    <p className="text-xs text-destructive mt-2">
                      {hoursAccepted ? "Insufficient hours balance. Switch to manual payment." : "This bay doesn't accept member hours for practice. Switch to manual payment."}
                    </p>
                  )}
                </CardContent>
              </Card>
            )}

            {!isCorporate && paymentMode === "manual" && (
              <>
                <div className="space-y-2">
                  {(offlineMethods ?? []).map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setSelectedPaymentMethod(m.label)}
                      className={cn(
                        "w-full flex items-center gap-3 rounded-lg border p-2.5 text-left transition-colors",
                        selectedPaymentMethod === m.label
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "border-border hover:bg-muted/50"
                      )}
                    >
                      <Banknote className="h-4 w-4 text-muted-foreground shrink-0" />
                      <span className="text-sm font-medium">{m.label}</span>
                    </button>
                  ))}
                </div>
                {selectedPaymentMethod && selectedPaymentMethod.toLowerCase() !== "cash" && (
                  <div>
                    <Label>Payment Reference (optional)</Label>
                    <Input
                      className="mt-1"
                      placeholder="e.g. UPI Ref, Card Auth Code"
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                    />
                  </div>
                )}

                {/* Advance Balance Drawdown */}
                {customerUserId && advanceBalance != null && advanceBalance > 0 && (
                  <Card className="border-primary/30">
                    <CardContent className="p-3 space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-1.5"><Wallet className="h-3.5 w-3.5 text-primary" /> Advance Balance</span>
                        <span className="font-medium text-primary">₹{advanceBalance.toLocaleString()}</span>
                      </div>
                      <div>
                        <Label className="text-xs">Apply from advance</Label>
                        <Input
                          type="number"
                          min={0}
                          max={Math.min(advanceBalance, totalCost)}
                          step={0.01}
                          value={advanceDrawdown || ""}
                          onChange={(e) => setAdvanceDrawdown(Math.min(Number(e.target.value) || 0, advanceBalance, totalCost))}
                          className="mt-1"
                          placeholder="0"
                        />
                      </div>
                      {advanceDrawdown > 0 && (
                        <p className="text-xs text-muted-foreground">
                          Net payable: <span className="font-medium text-foreground">₹{(totalCost - advanceDrawdown).toLocaleString()}</span>
                        </p>
                      )}
                    </CardContent>
                  </Card>
                )}
              </>
            )}

            <Button className="w-full whitespace-normal h-auto py-3 text-center" size="lg" disabled={isProcessing || !canConfirm} onClick={handleConfirmBooking}>
              {isProcessing ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Creating Booking...</>
              ) : isCorporate ? (
                `Confirm · Defer to monthly invoice`
              ) : paymentMode === "hours" ? (
                `Confirm · Deduct ${hoursNeeded}h`
              ) : (
                `Confirm · ₹${totalCost.toLocaleString()} via ${selectedPaymentMethod}`
              )}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
