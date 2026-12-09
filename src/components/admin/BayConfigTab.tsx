import { useCallback, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAdmin } from "@/hooks/useAdmin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { MapPin, Plus, Pencil, Trash2, Loader2, LayoutGrid, Percent } from "lucide-react";
import { WeeklyOffEditor, HolidayEditor, PeakHoursEditor, DayHoursOverrideEditor } from "./BayScheduleEditors";
import { AvailabilitySourceEditor } from "./AvailabilitySourceEditor";
import { BAY_TYPE_LABELS, type BayType } from "@/lib/bay-types";
import { dayHoursError, type PendingDayHours } from "@/lib/day-hours";
import { saveBayHoursOverride } from "@/hooks/useBayHoursOverrides";
import { getDayName } from "@/lib/bay-schedule-utils";
import { useEffect } from "react";

function CancellationFeeEditor({ city }: { city: string }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [value, setValue] = useState<string>("");
  const [initial, setInitial] = useState<string>("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("bay_config")
        .select("cancellation_fee_pct")
        .eq("city", city)
        .maybeSingle();
      const v = String((data as any)?.cancellation_fee_pct ?? 10);
      setValue(v);
      setInitial(v);
    })();
  }, [city]);

  const save = async () => {
    const num = Number(value);
    if (Number.isNaN(num) || num < 0 || num > 100) {
      toast({ title: "Invalid value", description: "Must be between 0 and 100.", variant: "destructive" });
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from("bay_config")
      .update({ cancellation_fee_pct: num } as never)
      .eq("city", city);
    setSaving(false);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    setInitial(String(num));
    queryClient.invalidateQueries({ queryKey: ["bay_config"] });
    toast({ title: "Cancellation fee updated", description: `${city}: ${num}%` });
  };

  const dirty = value !== initial;
  return (
    <div className="rounded-md border border-border p-3 space-y-2">
      <div className="flex items-center gap-2">
        <Percent className="h-4 w-4 text-muted-foreground" />
        <Label className="text-sm">Cancellation Fee (%)</Label>
      </div>
      <p className="text-xs text-muted-foreground">
        Applied when a paid booking is cancelled and refunded to original payment method. Credit Note / Customer Advance is always full amount (no fee).
      </p>
      <div className="flex items-center gap-2">
        <Input
          type="number"
          min="0"
          max="100"
          step="0.5"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="max-w-[120px]"
        />
        <span className="text-sm text-muted-foreground">%</span>
        <Button size="sm" onClick={save} disabled={!dirty || saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
        </Button>
      </div>
    </div>
  );
}

/** Per-city switch: remove a membership's unused hours once its validity ends. Off keeps them. */
function MembershipHoursExpiryEditor({ city }: { city: string }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: enabled, isLoading } = useQuery({
    queryKey: ["bay_config", "membership_hours_auto_expire", city],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bay_config")
        .select("membership_hours_auto_expire")
        .eq("city", city)
        .maybeSingle();
      if (error) throw error;
      return data?.membership_hours_auto_expire ?? false;
    },
  });
  const [saving, setSaving] = useState(false);

  const save = async (value: boolean) => {
    setSaving(true);
    const { data, error } = await supabase
      .from("bay_config")
      .update({ membership_hours_auto_expire: value })
      .eq("city", city)
      .select("membership_hours_auto_expire");
    setSaving(false);
    if (error || !data || data.length === 0) {
      toast({ title: "Not saved", description: error?.message ?? "This setting could not be saved for this city.", variant: "destructive" });
      return;
    }
    queryClient.invalidateQueries({ queryKey: ["bay_config"] });
    toast({ title: value ? "Membership hours will expire" : "Membership hours will be kept", description: city });
  };

  return (
    <div className="rounded-md border border-border p-3 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <Label className="text-sm" htmlFor={`membership-expiry-${city}`}>Expire unused membership hours</Label>
        <Switch
          id={`membership-expiry-${city}`}
          checked={!!enabled}
          disabled={isLoading || saving}
          onCheckedChange={save}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        When on, hours a member has not used are removed the day after their membership ends. When off, those hours stay
        on their balance. Applies to memberships ending after you change it.
      </p>
    </div>
  );
}
import { getDayShort } from "@/lib/bay-schedule-utils";
import { useBays } from "@/hooks/useBookings";
import { CURRENCIES, getCurrencySymbol } from "@/lib/currencies";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

interface BayForm {
  id?: string;
  city: string;
  name: string;
  calendar_email: string;
  open_time: string;
  close_time: string;
  is_active: boolean;
  sort_order: number;
  coaching_mode: string;
  coaching_hours: number;
  coaching_cancellation_refund_hours: number;
  currency: string;
  extended_hours_enabled: boolean;
  extended_open_time: string;
  extended_close_time: string;
  bay_type: BayType;
  member_hours_enabled: boolean;
  member_hours_rate: number;
}

const emptyForm: BayForm = {
  city: "",
  name: "",
  calendar_email: "",
  open_time: "09:00",
  close_time: "22:00",
  is_active: true,
  sort_order: 0,
  coaching_mode: "instant",
  coaching_hours: 1,
  coaching_cancellation_refund_hours: 0,
  currency: "INR",
  extended_hours_enabled: false,
  extended_open_time: "07:00",
  extended_close_time: "23:00",
  bay_type: "standard",
  member_hours_enabled: true,
  member_hours_rate: 1,
};

export function BayConfigTab() {
  // `calendar_email` column SELECT is revoked from anon/authenticated.
  // We read non-sensitive bay columns directly and merge calendar_email
  // via a SECURITY DEFINER RPC that is gated by admin/site_admin role.
  const { data: allBays, isLoading } = useQuery({
    queryKey: ["bays", "admin-with-calendar"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bays")
        .select("id, city, name, sort_order, is_active, open_time, close_time, coaching_mode, coaching_hours, coaching_cancellation_refund_hours, currency, peak_start, peak_end, weekly_off_days, extended_open_time, extended_close_time, extended_hours_enabled, bay_type, member_hours_enabled, member_hours_rate, created_at, updated_at, hours_overrides:bay_hours_overrides(day_of_week, open_time, close_time)")
        .order("city")
        .order("sort_order");
      if (error) throw error;

      // Merge calendar_email for admins (RPC returns rows the caller may see).
      const { data: emails } = await supabase.rpc("admin_get_bay_calendar_emails" as never);
      const emailMap = new Map<string, string>(
        ((emails as { bay_id: string; calendar_email: string | null }[] | null) ?? [])
          .filter((r) => !!r.calendar_email)
          .map((r) => [r.bay_id, r.calendar_email as string])
      );
      return (data ?? []).map((b) => ({ ...b, calendar_email: emailMap.get(b.id) ?? "" }));
    },
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { isAdmin, assignedCities } = useAdmin();
  const [editing, setEditing] = useState<BayForm | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [newCity, setNewCity] = useState("");
  // Day-specific hours typed in the dialog but not yet added with "Add".
  const [pendingDayHours, setPendingDayHours] = useState<PendingDayHours | null>(null);
  const [dayHoursResetKey, setDayHoursResetKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const onPendingDayHours = useCallback((p: PendingDayHours | null) => setPendingDayHours(p), []);

  // Site admins only see their assigned cities
  const bays = isAdmin
    ? (allBays ?? [])
    : (allBays ?? []).filter((b: any) => assignedCities.includes(b.city));

  // Group bays by city
  const cities = (Array.from(new Set(bays.map((b: any) => b.city))) as string[]).sort();

  const handleSave = async () => {
    if (!editing) return;
    // Validate cancellation refund hours
    if (editing.coaching_cancellation_refund_hours > editing.coaching_hours) {
      toast({ title: "Validation Error", description: "Cancellation refund hours cannot exceed coaching hours per session.", variant: "destructive" });
      return;
    }
    if (!(editing.member_hours_rate > 0 && editing.member_hours_rate <= 10)) {
      toast({ title: "Validation Error", description: "Hours used per hour booked must be between 0.5 and 10.", variant: "destructive" });
      return;
    }
    // Validate extended hours window is non-empty when enabled
    if (editing.extended_hours_enabled) {
      if (!editing.extended_open_time || !editing.extended_close_time) {
        toast({ title: "Validation Error", description: "Extended hours require both start and end times.", variant: "destructive" });
        return;
      }
      if (editing.extended_open_time >= editing.extended_close_time) {
        toast({ title: "Validation Error", description: "Extended end time must be after start time.", variant: "destructive" });
        return;
      }
    }
    if (editing.open_time >= editing.close_time) {
      toast({ title: "Validation Error", description: "Closing time must be after opening time.", variant: "destructive" });
      return;
    }
    const dayHours = editing.id ? pendingDayHours : null;
    if (dayHours) {
      const err = dayHoursError(dayHours, editing.open_time, editing.close_time);
      if (err) {
        toast({ title: `${getDayName(dayHours.day_of_week)} hours not saved`, description: err, variant: "destructive" });
        return;
      }
    }
    const payload: Record<string, unknown> = {
      city: editing.city,
      name: editing.name,
      calendar_email: editing.calendar_email || null,
      open_time: editing.open_time,
      close_time: editing.close_time,
      is_active: editing.is_active,
      sort_order: editing.sort_order,
      coaching_mode: editing.coaching_mode,
      coaching_hours: editing.coaching_hours,
      coaching_cancellation_refund_hours: editing.coaching_cancellation_refund_hours,
      currency: editing.currency?.trim() || "INR",
      extended_hours_enabled: editing.extended_hours_enabled,
      extended_open_time: editing.extended_hours_enabled ? editing.extended_open_time : null,
      extended_close_time: editing.extended_hours_enabled ? editing.extended_close_time : null,
      bay_type: editing.bay_type,
      member_hours_enabled: editing.member_hours_enabled,
      member_hours_rate: editing.member_hours_rate,
    };

    setSaving(true);
    try {
      if (editing.id) {
        const { data, error } = await supabase.from("bays").update(payload as never).eq("id", editing.id).select("id");
        // A write blocked by permissions returns no row and no error; never report it as saved.
        if (error || !data || data.length === 0) {
          toast({ title: "Bay not saved", description: error?.message ?? "You don't have permission to change this bay.", variant: "destructive" });
          return;
        }
        if (dayHours) {
          try {
            await saveBayHoursOverride({ bay_id: editing.id, ...dayHours });
            setDayHoursResetKey((k) => k + 1);
          } catch (e) {
            queryClient.invalidateQueries({ queryKey: ["bays"] });
            toast({ title: `Bay saved, but ${getDayName(dayHours.day_of_week)} hours were not`, description: (e as Error).message, variant: "destructive" });
            return;
          }
          queryClient.invalidateQueries({ queryKey: ["bay_hours_overrides"] });
        }
        toast({
          title: "Bay updated",
          description: dayHours
            ? `${getDayName(dayHours.day_of_week)} hours: ${dayHours.open_time ?? "default"} – ${dayHours.close_time ?? "default"}`
            : undefined,
        });
      } else {
        const { error } = await supabase.from("bays").insert(payload as never);
        if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
        toast({ title: "Bay created" });
      }
    } finally {
      setSaving(false);
    }
    queryClient.invalidateQueries({ queryKey: ["bays"] });
    queryClient.invalidateQueries({ queryKey: ["bay_config"] });
    setEditing(null);
    setIsNew(false);
    setPendingDayHours(null);
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("bays").delete().eq("id", id);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Bay deleted" });
    queryClient.invalidateQueries({ queryKey: ["bays"] });
  };

  const handleAddBay = (city: string) => {
    const cityBays = (bays ?? []).filter((b: any) => b.city === city);
    const existingCurrency = cityBays[0]?.currency?.trim() || "INR";
    setEditing({
      ...emptyForm,
      city,
      name: `${city} Bay #${cityBays.length + 1}`,
      sort_order: cityBays.length,
      currency: existingCurrency,
    });
    setIsNew(true);
  };

  const handleAddCity = () => {
    if (!newCity.trim()) return;
    setEditing({
      ...emptyForm,
      city: newCity.trim(),
      name: `${newCity.trim()} Bay #1`,
    });
    setIsNew(true);
    setNewCity("");
  };

  if (isLoading) return <Loader2 className="mx-auto h-8 w-8 animate-spin" />;

  return (
    <div className="space-y-6">
      {/* Add new city */}
      <Card className="shadow-elegant">
        <CardContent className="flex items-end gap-3 p-4">
          <div className="flex-1">
            <Label>Add New Location</Label>
            <Input
              value={newCity}
              onChange={(e) => setNewCity(e.target.value)}
              placeholder="e.g. Hyderabad"
              className="mt-1"
            />
          </div>
          <Button onClick={handleAddCity} disabled={!newCity.trim()}>
            <Plus className="mr-2 h-4 w-4" /> Add Location
          </Button>
        </CardContent>
      </Card>

      {/* Bays grouped by city */}
      {cities.map((city) => {
        const cityBays = (bays ?? []).filter((b: any) => b.city === city);
        return (
          <Card key={city} className="shadow-elegant">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                   <MapPin className="h-5 w-5" /> {city}
                   <Badge variant="secondary">{cityBays.length} bay{cityBays.length !== 1 ? "s" : ""}</Badge>
                   <Badge variant="outline">
                     {getCurrencySymbol(cityBays[0]?.currency?.trim() || "INR")} {cityBays[0]?.currency?.trim() || "INR"}
                   </Badge>
                 </span>
                <Button variant="outline" size="sm" onClick={() => handleAddBay(city)}>
                  <Plus className="mr-1 h-4 w-4" /> Add Bay
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {cityBays.map((bay: any) => (
                <div
                  key={bay.id}
                  className="flex items-center justify-between rounded-lg border border-border p-3"
                >
                  <div className="flex items-center gap-3">
                    <LayoutGrid className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground">{bay.name}</span>
                        <Badge variant={bay.is_active ? "default" : "outline"} className={bay.is_active ? "bg-emerald-500/15 text-emerald-600 border-emerald-200" : ""}>
                          {bay.is_active ? "Active" : "Inactive"}
                        </Badge>
                        <Badge variant="outline" className={bay.coaching_mode === "approval_required" ? "text-amber-600 border-amber-300" : "text-muted-foreground"}>
                          {bay.coaching_mode === "approval_required" ? "Coaching: Approval" : "Coaching: Instant"}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {BAY_TYPE_LABELS[bay.bay_type === "bunker" ? "bunker" : "standard"]} · {bay.open_time} – {bay.close_time} · {bay.calendar_email || "No calendar"} · Coaching: {bay.coaching_hours}h
                        {bay.member_hours_enabled === false ? " · No member hours" : Number(bay.member_hours_rate ?? 1) !== 1 ? ` · ${bay.member_hours_rate}h per hour booked` : ""}
                        {bay.weekly_off_days?.length > 0 && (
                          <> · Off: {bay.weekly_off_days.map((d: number) => getDayShort(d)).join(", ")}</>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" onClick={() => { setEditing({ ...bay }); setIsNew(false); }}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(bay.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}

              {/* City-level schedule management */}
              <Separator className="my-4" />
              <AvailabilitySourceEditor city={city} />
              <CancellationFeeEditor city={city} />
              <MembershipHoursExpiryEditor city={city} />
              <HolidayEditor city={city} />
            </CardContent>
          </Card>
        );
      })}

      {/* Edit/Create dialog */}
      <Dialog open={!!editing} onOpenChange={(open) => { if (!open) { setEditing(null); setIsNew(false); setPendingDayHours(null); } }}>
        <DialogContent className="sm:max-w-md max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>{isNew ? "Add Bay" : "Edit Bay"} — {editing?.city}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4 overflow-y-auto pr-2 flex-1">
              <div>
                <Label>Bay Name</Label>
                <Input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Bay #1" />
              </div>
              <div>
                <Label>Bay Type</Label>
                <Select value={editing.bay_type} onValueChange={(v) => setEditing({ ...editing, bay_type: v as BayType })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="standard">{BAY_TYPE_LABELS.standard}</SelectItem>
                    <SelectItem value="bunker">{BAY_TYPE_LABELS.bunker}</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">Customers pick a bay type; any free bay of that type is booked. Each type has its own prices.</p>
              </div>
              <div className="rounded-md border border-border p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-sm">Members can use hours here</Label>
                    <p className="text-xs text-muted-foreground">When off, members pay for this bay instead of using their hours.</p>
                  </div>
                  <Switch
                    checked={editing.member_hours_enabled}
                    onCheckedChange={(v) => setEditing({ ...editing, member_hours_enabled: v })}
                  />
                </div>
                {editing.member_hours_enabled && (
                  <div>
                    <Label className="text-xs">Hours used per hour booked</Label>
                    <Input
                      type="number" step="0.5" min="0.5" max="10"
                      value={editing.member_hours_rate || ""}
                      onChange={(e) => setEditing({ ...editing, member_hours_rate: Number(e.target.value) })}
                    />
                    <p className="text-xs text-muted-foreground mt-1">For example 1.5 means a 1-hour booking uses 1.5 member hours.</p>
                  </div>
                )}
              </div>
              <div>
                <Label>Google Calendar Email</Label>
                <Input value={editing.calendar_email} onChange={(e) => setEditing({ ...editing, calendar_email: e.target.value })} placeholder="calendar@gmail.com" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Opening Time</Label>
                  <Input type="time" value={editing.open_time} onChange={(e) => setEditing({ ...editing, open_time: e.target.value })} />
                </div>
                <div>
                  <Label>Closing Time</Label>
                  <Input type="time" value={editing.close_time} onChange={(e) => setEditing({ ...editing, close_time: e.target.value })} />
                </div>
              </div>
              {/* Extended Hours */}
              <div className="rounded-md border border-border p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-sm">Extended Hours</Label>
                    <p className="text-xs text-muted-foreground">Allow bookings outside normal opening hours for users with extended access.</p>
                  </div>
                  <Switch
                    checked={editing.extended_hours_enabled}
                    onCheckedChange={(v) => setEditing({ ...editing, extended_hours_enabled: v })}
                  />
                </div>
                {editing.extended_hours_enabled && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-xs">Extended Start</Label>
                      <Input type="time" value={editing.extended_open_time} onChange={(e) => setEditing({ ...editing, extended_open_time: e.target.value })} />
                    </div>
                    <div>
                      <Label className="text-xs">Extended End</Label>
                      <Input type="time" value={editing.extended_close_time} onChange={(e) => setEditing({ ...editing, extended_close_time: e.target.value })} />
                    </div>
                  </div>
                )}
              </div>
              <div>
                <Label>Coaching Mode</Label>
                <Select value={editing.coaching_mode} onValueChange={(v) => setEditing({ ...editing, coaching_mode: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="instant">Instant Coaching</SelectItem>
                    <SelectItem value="approval_required">Admin Approval Required</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Currency</Label>
                <Select value={editing.currency?.trim() || "INR"} onValueChange={(v) => setEditing({ ...editing, currency: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.symbol} {c.code} — {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Coaching Hours per Session</Label>
                <Input type="number" step="0.5" min="0.5" value={editing.coaching_hours || ""} onChange={(e) => setEditing({ ...editing, coaching_hours: Number(e.target.value) })} />
                <p className="text-xs text-muted-foreground mt-1">Hours deducted for coaching sessions</p>
              </div>
              <div>
                <Label>Coaching Cancellation Refund Hours</Label>
                <Input
                  type="number"
                  step="0.5"
                  min="0"
                  max={editing.coaching_hours}
                  value={editing.coaching_cancellation_refund_hours || ""}
                  onChange={(e) => setEditing({ ...editing, coaching_cancellation_refund_hours: Math.min(Number(e.target.value), editing.coaching_hours) })}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Hours refunded when an approved coaching session is cancelled (max: {editing.coaching_hours}h). Set to 0 for no refund.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Sort Order</Label>
                  <Input type="number" value={editing.sort_order || ""} onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) })} />
                </div>
                <div className="flex items-center gap-2 pt-6">
                  <Switch checked={editing.is_active} onCheckedChange={(v) => setEditing({ ...editing, is_active: v })} />
                  <Label>Active</Label>
                </div>
              </div>
              {/* Schedule Editors (only for existing bays) */}
              {editing.id && (
                <>
                  <Separator />
                  <WeeklyOffEditor bayId={editing.id} weeklyOffDays={(editing as any).weekly_off_days ?? []} />
                  <Separator />
                  <DayHoursOverrideEditor
                    bayId={editing.id}
                    bayOpen={editing.open_time}
                    bayClose={editing.close_time}
                    onPendingChange={onPendingDayHours}
                    resetKey={dayHoursResetKey}
                  />
                  <Separator />
                  <PeakHoursEditor bayId={editing.id} />
                </>
              )}

              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={() => { setEditing(null); setIsNew(false); setPendingDayHours(null); }}>Cancel</Button>
                <Button onClick={handleSave} disabled={!editing.name || !editing.city || saving}>
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
