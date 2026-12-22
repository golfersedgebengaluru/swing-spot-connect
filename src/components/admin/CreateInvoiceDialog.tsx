import { membershipEndDate } from "@/lib/membership-recognition";
import { useState, useMemo, useEffect } from "react";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Plus, Trash2, Loader2, Search, CheckCircle, XCircle, CalendarIcon, Wallet } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useCreateInvoice, useGstProfile } from "@/hooks/useInvoices";
import { useOfflinePaymentMethods } from "@/hooks/useOfflinePaymentMethods";
import { useInvoiceBookingMatches } from "@/hooks/useInvoiceBookingMatches";
import { useDefaultCurrency } from "@/hooks/useCurrency";
import { useAdvanceBalance, useDrawdownAdvance } from "@/hooks/useAdvanceAccount";
import { invoiceLinesMissingTaxCode } from "@/lib/tax-codes";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { validateGSTIN, getGstType, calculateLineItems, type GstLineItem } from "@/lib/gst-utils";
import { isProfileGstRegistered } from "@/lib/gst-utils";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  city?: string;
}

function useProductCatalogue() {
  return useQuery({
    queryKey: ["products", "catalogue"],
    queryFn: async () => {
      const { data, error } = await supabase.from("products_public").select("*").order("sort_order");
      if (error) throw error;
      return data ?? [];
    },
  });
}

function useProfileSearch(search: string) {
  return useQuery({
    queryKey: ["profile_search", search],
    enabled: search.length >= 2,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, user_id, display_name, email, phone")
        .or(`display_name.ilike.%${search}%,email.ilike.%${search}%`)
        .limit(10);
      if (error) throw error;
      return data ?? [];
    },
  });
}

function useBaysForCity(city?: string) {
  return useQuery({
    queryKey: ["bays", city],
    enabled: !!city,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bays")
        .select("id, name, city")
        .eq("city", city!)
        .eq("is_active", true)
        .order("sort_order");
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function CreateInvoiceDialog({ open, onOpenChange, city }: Props) {
  const { toast } = useToast();
  const currency = useDefaultCurrency();
  const { data: profile } = useGstProfile(city);
  const { data: paymentMethods } = useOfflinePaymentMethods();
  const { data: catalogue } = useProductCatalogue();
  const { data: bays } = useBaysForCity(city);
  const createInvoice = useCreateInvoice();

  // Coach name required setting
  const { data: coachNameRequiredConfig } = useQuery({
    queryKey: ["admin_config", "coach_name_required"],
    queryFn: async () => {
      const { data } = await supabase
        .from("admin_config")
        .select("value")
        .eq("key", "coach_name_required")
        .maybeSingle();
      return data?.value === "true";
    },
  });
  const isCoachNameRequired = coachNameRequiredConfig ?? false;

  // Invoice category
  const [invoiceCategory, setInvoiceCategory] = useState<"purchase" | "booking">("purchase");

  // Booking fields
  const [bookingDate, setBookingDate] = useState<Date | undefined>(undefined);
  const [bookingStartTime, setBookingStartTime] = useState("10:00");
  const [bookingEndTime, setBookingEndTime] = useState("11:00");
  const [bookingBayId, setBookingBayId] = useState("");
  const [sessionType, setSessionType] = useState("practice");
  const [coachName, setCoachName] = useState("");

  // Invoice date & due date
  const [invoiceDate, setInvoiceDate] = useState<Date>(new Date());
  const [notes, setNotes] = useState("");
  const [dueDate, setDueDate] = useState<Date | undefined>(undefined);
  const [paymentReference, setPaymentReference] = useState("");
  const [addToUserList, setAddToUserList] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState<"paid" | "partial">("paid");
  const [amountPaid, setAmountPaid] = useState<number>(0);

  // Customer
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerUserId, setCustomerUserId] = useState<string | null>(null);
  const [customerProfileId, setCustomerProfileId] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerGstin, setCustomerGstin] = useState("");
  const [gstinValidation, setGstinValidation] = useState<boolean | null>(null);

  const { data: searchResults } = useProfileSearch(customerSearch);

  // Advance balance
  const effectiveCustomerId = customerUserId || customerProfileId;
  const bookingScope = JSON.stringify([city, customerUserId, customerProfileId, bookingBayId, bookingDate, bookingStartTime, bookingEndTime]);
  const [bookingLink, setBookingLink] = useState<{ scope: string; id: string } | null>(null);
  useEffect(() => { setBookingLink(null); }, [bookingScope]);
  const bookingMatches = useInvoiceBookingMatches({
    enabled: open && invoiceCategory === "booking", city, userId: customerUserId, profileId: customerProfileId,
    bayId: bookingBayId, date: bookingDate ? format(bookingDate, "yyyy-MM-dd") : undefined,
    start: bookingStartTime, end: bookingEndTime,
  });
  const existingBookingId = bookingLink?.scope === bookingScope && bookingMatches.data?.some((b) => b.id === bookingLink.id)
    ? bookingLink.id : undefined;
  const { data: advanceBalance } = useAdvanceBalance(effectiveCustomerId);
  const drawdownAdvance = useDrawdownAdvance();
  const [advanceDrawdown, setAdvanceDrawdown] = useState<number>(0);

  // Line items
  const [lineItems, setLineItems] = useState<GstLineItem[]>([]);
  const [catalogueSearch, setCatalogueSearch] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");

  // Discount
  const [discountType, setDiscountType] = useState<"none" | "percentage" | "amount">("none");
  const [discountValue, setDiscountValue] = useState<number>(0);


  const filteredCatalogue = useMemo(() => {
    if (!catalogue || !catalogueSearch) return [];
    const q = catalogueSearch.toLowerCase();
    return catalogue.filter((p: any) =>
      p.name.toLowerCase().includes(q) ||
      (p.hsn_code && p.hsn_code.toLowerCase().includes(q)) ||
      (p.sac_code && p.sac_code.toLowerCase().includes(q))
    ).slice(0, 8);
  }, [catalogue, catalogueSearch]);

  const selectCustomer = (user: any) => {
    setCustomerUserId(user.user_id || null);
    setCustomerProfileId(user.id || null);
    setCustomerName(user.display_name || "");
    setCustomerEmail(user.email || "");
    setCustomerPhone(user.phone || "");
    setCustomerSearch("");
  };

  const handleGstinChange = (val: string) => {
    const upper = val.toUpperCase();
    setCustomerGstin(upper);
    if (upper.length === 15) {
      const result = validateGSTIN(upper);
      setGstinValidation(result.valid);
    } else {
      setGstinValidation(null);
    }
  };

  const addLineItem = (product: any) => {
    setLineItems((prev) => [
      ...prev,
      {
        itemName: product.name,
        itemType: product.item_type || "product",
        hsnCode: product.hsn_code || undefined,
        sacCode: product.sac_code || undefined,
        quantity: 1,
        unitPrice: Number(product.price),
        gstRate: Number(product.gst_rate) || 0,
        productId: product.id,
        ...(product.membership_validity_months
          ? { membershipMonths: Number(product.membership_validity_months), membershipStartsOn: format(invoiceDate, "yyyy-MM-dd") }
          : {}),
      },
    ]);
    setCatalogueSearch("");
  };

  const updateLineItem = (idx: number, field: keyof GstLineItem, value: any) => {
    setLineItems((prev) => prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item)));
  };

  const removeLineItem = (idx: number) => {
    setLineItems((prev) => prev.filter((_, i) => i !== idx));
  };

  // GST calculation with discount applied proportionally to each line's inclusive price
  // An unregistered city (Invoice Profile → GST Registered = off) must not
  // charge any tax: it issues a Bill of Supply, not a Tax Invoice.
  const gstRegistered = isProfileGstRegistered(profile);
  const gstType = getGstType(profile?.state_code || "", customerGstin || undefined);
  const grossInclusive = useMemo(
    () => lineItems.reduce((s, li) => s + (Number(li.quantity) || 0) * (Number(li.unitPrice) || 0), 0),
    [lineItems]
  );
  const discountAmount = useMemo(() => {
    if (discountType === "none" || !discountValue || discountValue <= 0) return 0;
    if (discountType === "percentage") {
      const pct = Math.min(Math.max(discountValue, 0), 100);
      return Math.round(grossInclusive * (pct / 100) * 100) / 100;
    }
    return Math.round(Math.min(discountValue, grossInclusive) * 100) / 100;
  }, [discountType, discountValue, grossInclusive]);
  const discountedLineItems = useMemo(() => {
    if (discountAmount <= 0 || grossInclusive <= 0) return lineItems;
    const factor = 1 - discountAmount / grossInclusive;
    return lineItems.map((li) => ({
      ...li,
      unitPrice: Math.round(Number(li.unitPrice) * factor * 100) / 100,
    }));
  }, [lineItems, discountAmount, grossInclusive]);
  const taxableLineItems = useMemo(
    () => (gstRegistered ? discountedLineItems : discountedLineItems.map((li) => ({ ...li, gstRate: 0 }))),
    [discountedLineItems, gstRegistered]
  );
  const calculated = calculateLineItems(taxableLineItems, gstType);


  const handleSubmit = async () => {
    if (!customerName) {
      toast({ title: "Missing customer name", variant: "destructive" });
      return;
    }
    if (lineItems.length === 0) {
      toast({ title: "Add at least one line item", variant: "destructive" });
      return;
    }
    if (lineItems.some((li) => !li.productId)) {
      toast({
        title: "Every line item must be linked to a product",
        description: "Pick each item from the catalogue search — free-text lines are not allowed on GST invoices.",
        variant: "destructive",
      });
      return;
    }
    // A taxable line with no HSN/SAC code cannot be reported in GSTR-1.
    if (gstRegistered) {
      const uncoded = invoiceLinesMissingTaxCode(lineItems);
      if (uncoded.length > 0) {
        toast({
          title: "Missing HSN/SAC code",
          description: `Add a tax code to these items in the catalogue first: ${uncoded.join(", ")}.`,
          variant: "destructive",
        });
        return;
      }
    }
    const membershipLines = lineItems.filter((li) => li.membershipMonths);
    if (membershipLines.length > 0) {
      if (!customerUserId && !customerProfileId) {
        toast({ title: "Choose the customer", description: "A membership must belong to a customer from the list so their hours can be added.", variant: "destructive" });
        return;
      }
      const invoiceDay = format(invoiceDate, "yyyy-MM-dd");
      if (membershipLines.some((li) => !li.membershipStartsOn || li.membershipStartsOn < invoiceDay)) {
        toast({ title: "Check the membership start date", description: "It cannot be before the invoice date.", variant: "destructive" });
        return;
      }
    }
    if (!paymentMethod) {
      toast({ title: "Select a payment method", variant: "destructive" });
      return;
    }
    if (invoiceCategory === "booking" && !bookingDate) {
      toast({ title: "Select a booking date", variant: "destructive" });
      return;
    }
    if (invoiceCategory === "booking" && sessionType === "coaching" && isCoachNameRequired && !coachName.trim()) {
      toast({ title: "Coach name is required", description: "This setting is enabled in invoice settings.", variant: "destructive" });
      return;
    }

    try {
      if (invoiceCategory === "booking" && bookingMatches.data?.length && !existingBookingId) {
        toast({ title: "Select the existing booking", description: "Link this add-on invoice to the booking shown in Booking Details.", variant: "destructive" });
        return;
      }
      const invoice = await createInvoice.mutateAsync({
        customerUserId: customerUserId || customerProfileId || undefined,
        customerName,
        customerEmail: customerEmail || undefined,
        customerPhone: customerPhone || undefined,
        customerGstin: customerGstin || undefined,
        lineItems: calculated.lines,
        subtotal: calculated.subtotal,
        cgstTotal: calculated.cgstTotal,
        sgstTotal: calculated.sgstTotal,
        igstTotal: calculated.igstTotal,
        total: calculated.total,
        paymentMethod,
        city,
        invoiceDate: format(invoiceDate, "yyyy-MM-dd"),
        notes: notes || undefined,
        dueDate: dueDate ? format(dueDate, "yyyy-MM-dd") : undefined,
        invoiceCategory,
        paymentReference: paymentReference || undefined,
        amountPaid: paymentStatus === "paid" ? calculated.total : amountPaid,
        paymentStatus,
        addToUserList: invoiceCategory === "booking" ? true : addToUserList,
        discountType: discountType === "none" ? null : discountType,
        discountValue: discountType === "none" ? 0 : discountValue,
        discountAmount,
        // Booking-specific
        bookingDate: bookingDate ? format(bookingDate, "yyyy-MM-dd") : undefined,
        bookingStartTime: invoiceCategory === "booking" ? bookingStartTime : undefined,
        bookingEndTime: invoiceCategory === "booking" ? bookingEndTime : undefined,
        bookingBayId: invoiceCategory === "booking" && bookingBayId ? bookingBayId : undefined,
        bookingSessionType: invoiceCategory === "booking" ? sessionType : undefined,
        bookingCoachName: invoiceCategory === "booking" && sessionType === "coaching" ? coachName : undefined,
        bookingUserId: customerUserId || customerProfileId || undefined,
        existingBookingId: invoiceCategory === "booking" ? existingBookingId : undefined,
      });

      // Process advance drawdown if applicable
      if (advanceDrawdown > 0 && effectiveCustomerId && city) {
        await drawdownAdvance.mutateAsync({
          customerId: effectiveCustomerId,
          amount: advanceDrawdown,
          sourceId: invoice.id,
          description: `Drawdown against invoice ${invoice.invoice_number}`,
          city,
        });
      }

      toast({ title: "Invoice created" });
      onOpenChange(false);
      resetForm();
    } catch (err: any) {
      if (invoiceCategory === "booking") void bookingMatches.refetch();
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const resetForm = () => {
    setInvoiceCategory("purchase");
    setCustomerUserId(null);
    setCustomerProfileId(null);
    setCustomerName("");
    setCustomerEmail("");
    setCustomerPhone("");
    setCustomerGstin("");
    setGstinValidation(null);
    setLineItems([]);
    setPaymentMethod("");
    setCustomerSearch("");
    setInvoiceDate(new Date());
    setNotes("");
    setDueDate(undefined);
    setPaymentReference("");
    setAddToUserList(false);
    setPaymentStatus("paid");
    setAmountPaid(0);
    setBookingDate(undefined);
    setBookingStartTime("10:00");
    setBookingEndTime("11:00");
    setBookingBayId("");
    setBookingLink(null);
    setSessionType("practice");
    setCoachName("");
    setAdvanceDrawdown(0);
    setDiscountType("none");
    setDiscountValue(0);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) resetForm(); }}>
      <DialogContent className="min-w-0 max-h-[85dvh] overflow-y-auto sm:max-w-2xl [&>div]:min-w-0">
        <DialogHeader>
          <DialogTitle>Create Invoice</DialogTitle>
        </DialogHeader>

        <div className="min-w-0 space-y-6 [&_input]:min-w-0 [&_.grid>div]:min-w-0">
          {/* ── Invoice Date & Category ── */}
          <div className="grid min-w-0 grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium">Invoice Date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn("w-full justify-start text-left font-normal")}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {format(invoiceDate, "PPP")}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={invoiceDate}
                    onSelect={(d) => d && setInvoiceDate(d)}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium">Invoice Category</Label>
            <div className="flex gap-2">
              <Button
                type="button"
                variant={invoiceCategory === "purchase" ? "default" : "outline"}
                size="sm"
                onClick={() => setInvoiceCategory("purchase")}
              >
                Purchase
              </Button>
              <Button
                type="button"
                variant={invoiceCategory === "booking" ? "default" : "outline"}
                size="sm"
                onClick={() => setInvoiceCategory("booking")}
              >
                Booking
              </Button>
            </div>
            </div>
          </div>

          {/* ── Booking Details (only for booking) ── */}
          {invoiceCategory === "booking" && (
            <>
              <Separator />
              <div className="space-y-3">
                <h3 className="text-sm font-medium text-foreground">Booking Details</h3>
                <div className="grid min-w-0 grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Booking Date *</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full mt-1 justify-start text-left font-normal",
                            !bookingDate && "text-muted-foreground"
                          )}
                        >
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {bookingDate ? format(bookingDate, "PPP") : "Pick a date"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={bookingDate}
                          onSelect={setBookingDate}
                          initialFocus
                          className={cn("p-3 pointer-events-auto")}
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                  <div>
                    <Label className="text-xs">Session Type</Label>
                    <Select value={sessionType} onValueChange={setSessionType}>
                      <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="practice">Practice</SelectItem>
                        <SelectItem value="coaching">Coaching</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs">Start Time</Label>
                    <Input aria-label="Start Time" type="time" value={bookingStartTime} onChange={(e) => setBookingStartTime(e.target.value)} className="mt-1" />
                  </div>
                  <div>
                    <Label className="text-xs">End Time</Label>
                    <Input aria-label="End Time" type="time" value={bookingEndTime} onChange={(e) => setBookingEndTime(e.target.value)} className="mt-1" />
                  </div>
                  {sessionType === "coaching" && (
                    <div className="sm:col-span-2">
                      <Label className="text-xs">Coach Name {isCoachNameRequired ? "*" : "(optional)"}</Label>
                      <Input
                        placeholder="Enter coach name"
                        value={coachName}
                        onChange={(e) => setCoachName(e.target.value)}
                        className="mt-1"
                      />
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <Label className="text-xs">Bay (optional)</Label>
                    <Select value={bookingBayId} onValueChange={setBookingBayId}>
                      <SelectTrigger className="mt-1"><SelectValue placeholder="Select bay" /></SelectTrigger>
                      <SelectContent>
                        {(bays ?? []).map((b: any) => (
                          <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {bookingMatches.isFetching && <p className="text-sm text-muted-foreground">Checking for an existing booking…</p>}
                {bookingMatches.isError && (
                  <div className="text-sm text-destructive">
                    Could not check existing bookings.
                    <Button type="button" variant="outline" size="sm" onClick={() => void bookingMatches.refetch()}>Retry booking check</Button>
                  </div>
                )}
                {!!bookingMatches.data?.length && (
                  <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
                    <h4 className="text-sm font-medium">Existing booking for this timeslot</h4>
                    <p className="text-sm text-muted-foreground">Link this invoice for add-on coaching or services. The original booking, invoice and hours stay unchanged; no extra visit is created.</p>
                    {bookingMatches.data.map((booking) => (
                      <div key={booking.id} className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm">{format(new Date(booking.start_time), "d MMM yyyy, HH:mm")}–{format(new Date(booking.end_time), "HH:mm")} · {booking.session_type}</span>
                        <Button type="button" size="sm" variant={existingBookingId === booking.id ? "default" : "outline"}
                          onClick={() => setBookingLink({ scope: bookingScope, id: booking.id })}>
                          {existingBookingId === booking.id ? "Booking linked" : "Link to this booking"}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          <Separator />

          {/* ── Customer ── */}
          <div className="space-y-3">
            <h3 className="text-sm font-medium text-foreground">Customer</h3>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search registered users…"
                className="pl-8"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
              />
              {searchResults && searchResults.length > 0 && customerSearch.length >= 2 && (
                <div className="absolute z-10 mt-1 w-full rounded-md border border-border bg-background shadow-lg max-h-48 overflow-y-auto">
                  {searchResults.map((u: any) => (
                    <button
                      key={u.id}
                      className="w-full text-left px-3 py-2 hover:bg-muted text-sm"
                      onClick={() => selectCustomer(u)}
                    >
                      <span className="font-medium">{u.display_name}</span>
                      <span className="text-muted-foreground ml-2">{u.email}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="grid min-w-0 grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Name *</Label>
                <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Email</Label>
                <Input value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Phone</Label>
                <Input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">GSTIN (optional)</Label>
                <div className="relative mt-1">
                  <Input value={customerGstin} onChange={(e) => handleGstinChange(e.target.value)} maxLength={15} placeholder="22AAAAA0000A1Z5" className="pr-8" />
                  {gstinValidation !== null && (
                    gstinValidation
                      ? <CheckCircle className="absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-green-600" />
                      : <XCircle className="absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-destructive" />
                  )}
                </div>
              </div>
            </div>
            {!gstRegistered ? (
              <Badge variant="outline" className="text-xs">
                Not GST registered — Bill of Supply, no tax charged
              </Badge>
            ) : customerGstin && gstinValidation ? (
              <Badge variant="outline" className="text-xs">
                {gstType === "igst" ? "IGST (Inter-state)" : "CGST + SGST (Intra-state)"}
              </Badge>
            ) : null}
            {/* Auto-add to user list */}
            {!customerUserId && !customerProfileId && customerName && (
              invoiceCategory === "booking" ? (
                <p className="text-xs text-muted-foreground">
                  ✓ New customer will be automatically added to the user list.
                </p>
              ) : (
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="addToUserList"
                    checked={addToUserList}
                    onCheckedChange={(v) => setAddToUserList(v === true)}
                  />
                  <Label htmlFor="addToUserList" className="text-sm font-normal cursor-pointer">
                    Add this customer to the user list
                  </Label>
                </div>
              )
            )}
          </div>

          <Separator />

          {/* ── Line Items ── */}
          <div className="space-y-3">
            <h3 className="text-sm font-medium text-foreground">Line Items</h3>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search product/service catalogue…"
                className="pl-8"
                value={catalogueSearch}
                onChange={(e) => setCatalogueSearch(e.target.value)}
              />
              {filteredCatalogue.length > 0 && (
                <div className="absolute z-10 mt-1 w-full rounded-md border border-border bg-background shadow-lg max-h-48 overflow-y-auto">
                  {filteredCatalogue.map((p: any) => (
                    <button
                      key={p.id}
                      className="w-full text-left px-3 py-2 hover:bg-muted text-sm flex items-center justify-between"
                      onClick={() => addLineItem(p)}
                    >
                      <div>
                        <span className="font-medium">{p.name}</span>
                        <span className="text-muted-foreground ml-2 text-xs">
                          {(p as any).item_type === "service" ? `SAC: ${(p as any).sac_code || "—"}` : `HSN: ${(p as any).hsn_code || "—"}`}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {currency.format(Number(p.price))} · GST {(p as any).gst_rate ?? 0}%
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {lineItems.length > 0 && (
              <div className="min-w-0 max-w-full overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-muted/50 border-b border-border">
                      <th className="text-left py-2 px-2 font-medium text-muted-foreground">Item</th>
                      <th className="text-left py-2 px-2 font-medium text-muted-foreground w-20">Code</th>
                      <th className="text-right py-2 px-2 font-medium text-muted-foreground w-16">Qty</th>
                      <th className="text-right py-2 px-2 font-medium text-muted-foreground w-24">Price (incl.)</th>
                      <th className="text-right py-2 px-2 font-medium text-muted-foreground w-16">GST%</th>
                      <th className="text-right py-2 px-2 font-medium text-muted-foreground w-24">Total</th>
                      <th className="w-8"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {calculated.lines.map((item, idx) => (
                      <tr key={idx} className="border-b border-border/50">
                        <td className="py-2 px-2">
                          <div className="flex items-center gap-1">
                            <Badge variant="outline" className="text-[10px]">
                              {item.itemType === "service" ? "SVC" : "PRD"}
                            </Badge>
                            <span className="truncate max-w-[150px]">{item.itemName}</span>
                          </div>
                          {item.membershipMonths ? (
                            <label className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                              Starts
                              <Input
                                type="date"
                                aria-label={`${item.itemName} start date`}
                                className="h-6 w-32 px-1 text-[11px]"
                                min={format(invoiceDate, "yyyy-MM-dd")}
                                value={lineItems[idx].membershipStartsOn ?? ""}
                                onChange={(e) => updateLineItem(idx, "membershipStartsOn", e.target.value)}
                              />
                              · {item.membershipMonths} mo
                              {lineItems[idx].membershipStartsOn && <span> · Ends {membershipEndDate(lineItems[idx].membershipStartsOn!,item.membershipMonths)}</span>}
                            </label>
                          ) : null}
                        </td>
                        <td className="py-2 px-2 text-xs text-muted-foreground">
                          {item.itemType === "service" ? item.sacCode : item.hsnCode}
                        </td>
                        <td className="py-2 px-2">
                          <Input
                            type="number"
                            min={1}
                            className="w-16 h-7 text-right text-xs"
                            value={lineItems[idx].quantity || ""}
                            onChange={(e) => updateLineItem(idx, "quantity", e.target.value === "" ? 0 : Number(e.target.value))}
                            onBlur={() => { if (!lineItems[idx].quantity) updateLineItem(idx, "quantity", 1); }}
                          />
                        </td>
                        <td className="py-2 px-2">
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            className="w-24 h-7 text-right text-xs"
                            value={lineItems[idx].unitPrice || ""}
                            onChange={(e) => updateLineItem(idx, "unitPrice", e.target.value === "" ? 0 : Number(e.target.value))}
                          />
                        </td>
                        <td className="py-2 px-2 text-right text-xs">{item.gstRate}%</td>
                        <td className="py-2 px-2 text-right font-medium text-xs">{currency.format(item.lineTotal)}</td>
                        <td className="py-2 px-1">
                          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => removeLineItem(idx)}>
                            <Trash2 className="h-3 w-3 text-destructive" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* ── Discount ── */}
          {lineItems.length > 0 && (
            <div className="space-y-2">
              <Label className="text-sm font-medium">Discount</Label>
              <div className="grid min-w-0 grid-cols-1 sm:grid-cols-[160px_minmax(0,1fr)] gap-3">
                <Select value={discountType} onValueChange={(v) => setDiscountType(v as any)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No discount</SelectItem>
                    <SelectItem value="percentage">Percentage (%)</SelectItem>
                    <SelectItem value="amount">Amount ({currency.symbol ?? ""})</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  disabled={discountType === "none"}
                  value={discountValue || ""}
                  onChange={(e) => setDiscountValue(e.target.value === "" ? 0 : Number(e.target.value))}
                  placeholder={discountType === "percentage" ? "e.g. 10 for 10%" : "e.g. 500"}
                />
              </div>
              {discountAmount > 0 && (
                <p className="text-xs text-muted-foreground">
                  Discount applied proportionally across line items; GST is recomputed on the discounted amount.
                </p>
              )}
            </div>
          )}

          {/* ── Summary ── */}
          {lineItems.length > 0 && (
            <Card className="bg-muted/30">
              <CardContent className="p-4 space-y-1.5 text-sm">
                {discountAmount > 0 && (
                  <>
                    <div className="flex justify-between"><span className="text-muted-foreground">Gross (incl. GST)</span><span>{currency.format(grossInclusive)}</span></div>
                    <div className="flex justify-between text-destructive"><span>Discount{discountType === "percentage" ? ` (${discountValue}%)` : ""}</span><span>− {currency.format(discountAmount)}</span></div>
                  </>
                )}
                <div className="flex justify-between"><span className="text-muted-foreground">Taxable Amount</span><span>{currency.format(calculated.subtotal)}</span></div>
                {!gstRegistered ? null : gstType === "cgst_sgst" ? (
                  <>
                    <div className="flex justify-between"><span className="text-muted-foreground">CGST</span><span>{currency.format(calculated.cgstTotal)}</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">SGST</span><span>{currency.format(calculated.sgstTotal)}</span></div>
                  </>
                ) : (
                  <div className="flex justify-between"><span className="text-muted-foreground">IGST</span><span>{currency.format(calculated.igstTotal)}</span></div>
                )}
                <Separator />
                <div className="flex justify-between font-semibold text-base">
                  <span>{gstRegistered ? "Total (incl. GST)" : "Total"}</span><span>{currency.format(calculated.total)}</span>
                </div>
              </CardContent>
            </Card>
          )}


          {/* ── Advance Balance Drawdown ── */}
          {effectiveCustomerId && (advanceBalance ?? 0) > 0 && calculated.total > 0 && (
            <Card className="border-primary/30 bg-primary/5">
              <CardContent className="pt-4 pb-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <Wallet className="h-4 w-4 text-primary" />
                    Customer Advance Balance: {currency.format(advanceBalance ?? 0)}
                  </div>
                </div>
                <div className="grid min-w-0 grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <Label className="text-xs">Draw down from advance</Label>
                    <Input
                      type="number"
                      min={0}
                      max={Math.min(advanceBalance ?? 0, calculated.total)}
                      step="0.01"
                      value={advanceDrawdown || ""}
                      onChange={(e) => setAdvanceDrawdown(Math.min(Number(e.target.value) || 0, advanceBalance ?? 0, calculated.total))}
                      className="mt-1"
                      placeholder="0.00"
                    />
                  </div>
                  <div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setAdvanceDrawdown(Math.min(advanceBalance ?? 0, calculated.total))}
                    >
                      Use Full Balance
                    </Button>
                  </div>
                </div>
                {advanceDrawdown > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Amount to collect: {currency.format(Math.max(calculated.total - advanceDrawdown, 0))}
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {/* ── Payment Method & Status ── */}
          <div className="grid min-w-0 grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label>Payment Method</Label>
              <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Select method" /></SelectTrigger>
                <SelectContent>
                  {(paymentMethods ?? []).filter((m: any) => m.is_active).map((m: any) => (
                    <SelectItem key={m.id} value={m.label}>{m.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Payment Reference</Label>
              <Input
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="Transaction ID, cheque #, etc."
                className="mt-1"
              />
            </div>
          </div>

          {/* ── Payment Status ── */}
          <div className="space-y-3">
            <Label>Payment Status</Label>
            <div className="flex gap-2">
              <Button
                type="button"
                variant={paymentStatus === "paid" ? "default" : "outline"}
                size="sm"
                onClick={() => setPaymentStatus("paid")}
              >
                Fully Paid
              </Button>
              <Button
                type="button"
                variant={paymentStatus === "partial" ? "default" : "outline"}
                size="sm"
                onClick={() => setPaymentStatus("partial")}
              >
                Amount Due
              </Button>
            </div>
            {paymentStatus === "partial" && (
              <div className="grid min-w-0 grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Amount Paid</Label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={amountPaid || ""}
                    onChange={(e) => setAmountPaid(e.target.value === "" ? 0 : Number(e.target.value))}
                    className="mt-1"
                  />
                </div>
                <div className="flex flex-col justify-end">
                  <p className="text-sm font-medium text-destructive">
                    Balance Due: {currency.format(Math.max(calculated.total - amountPaid, 0))}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="grid min-w-0 grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label>Due Date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full mt-1 justify-start text-left font-normal",
                      !dueDate && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dueDate ? format(dueDate, "PPP") : "Immediate (today)"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={dueDate}
                    onSelect={setDueDate}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>

          {/* ── Notes ── */}
          <div>
            <Label>Notes / Comments</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any additional notes for this invoice…"
              className="mt-1"
              rows={2}
            />
          </div>

          {/* ── Submit ── */}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => { onOpenChange(false); resetForm(); }}>Cancel</Button>
            <Button onClick={handleSubmit} disabled={createInvoice.isPending}>
              {createInvoice.isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Creating…</> : "Create Invoice"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
