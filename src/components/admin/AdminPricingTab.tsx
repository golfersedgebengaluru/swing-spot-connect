import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Save, IndianRupee, Package, Link2, Plus, Trash2, Trophy, CalendarIcon } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useBayPricing, useUpsertBayPricing, useDeleteBayPricing, useHourPackages, useUpdateHourPackage, useWeekendRateDates, useUpdateWeekendRatePeak, useAddWeekendRateDate, useDeleteWeekendRateDate } from "@/hooks/usePricing";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useBays, useAllCities, useBayConfig } from "@/hooks/useBookings";
import { useAdminCity } from "@/contexts/AdminCityContext";
import { useAllProducts } from "@/hooks/useProducts";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { ScrollableTable } from "@/components/ui/scrollable-table";
import { BAY_TYPE_LABELS, bayTypeOf, type BayType } from "@/lib/bay-types";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format } from "date-fns";

const DAY_TYPES = [
  { key: "weekday", label: "Weekday" },
  { key: "weekend", label: "Weekend" },
];

function BayPricingSection() {
  const { toast } = useToast();
  const { data: pricing, isLoading } = useBayPricing();
  const { data: bays } = useBays();
  const { data: bayConfigs } = useBayConfig();
  const { data: allProducts } = useAllProducts();
  const upsert = useUpsertBayPricing();
  const deletePricing = useDeleteBayPricing();
  const updateWeekendPeak = useUpdateWeekendRatePeak();
  const addWeekendDate = useAddWeekendRateDate();
  const deleteWeekendDate = useDeleteWeekendRateDate();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [serviceEdits, setServiceEdits] = useState<Record<string, string | null>>({});
  const [selectedCity, setSelectedCity] = useState<string>("");
  const { selectedCity: globalCity } = useAdminCity();
  const [showAdd, setShowAdd] = useState(false);
  const [newSessionKey, setNewSessionKey] = useState("");
  const [newSessionLabel, setNewSessionLabel] = useState("");
  const [newRateDate, setNewRateDate] = useState<Date>();

  const services = useMemo(() =>
    (allProducts ?? []).filter((p: any) => p.item_type === "service"),
    [allProducts]
  );

  const serviceMap = useMemo(() => {
    const m: Record<string, any> = {};
    services.forEach((s: any) => { m[s.id] = s; });
    return m;
  }, [services]);

  const { data: cities = [] } = useAllCities();

  const effectiveCity = globalCity || selectedCity || cities[0] || "";
  const { data: weekendRateDates = [] } = useWeekendRateDates(effectiveCity || undefined);
  const weekendPeakEnabled = (bayConfigs ?? []).find((c: any) => c.city === effectiveCity)?.weekend_rate_peak_enabled ?? false;
  const [bayType, setBayType] = useState<BayType>("standard");
  // Bunker pricing is only offered where the city actually has a Bunker bay (or already has Bunker prices).
  const cityHasBunker = useMemo(
    () => (bays ?? []).some((b: any) => b.city === effectiveCity && bayTypeOf(b) === "bunker")
      || (pricing ?? []).some((p: any) => p.city === effectiveCity && p.bay_type === "bunker"),
    [bays, pricing, effectiveCity],
  );
  const effectiveBayType: BayType = cityHasBunker ? bayType : "standard";
  const switchBayType = (next: BayType) => { setBayType(next); setEdits({}); setServiceEdits({}); };

  // Session types are shared by every bay type in the city; prices are per bay type.
  const allCityPricing = useMemo(() =>
    (pricing ?? []).filter((p: any) => p.city === effectiveCity),
    [pricing, effectiveCity]
  );
  const cityPricing = useMemo(() =>
    allCityPricing.filter((p: any) => (p.bay_type ?? "standard") === effectiveBayType),
    [allCityPricing, effectiveBayType]
  );

  const sessionTypes = useMemo(() => {
    const seen = new Map<string, string>();
    allCityPricing.forEach((p: any) => {
      if (!seen.has(p.session_type)) seen.set(p.session_type, p.label);
    });
    return Array.from(seen.entries()).map(([key, label]) => ({ key, label }));
  }, [allCityPricing]);

  const pricingMap = useMemo(() => {
    const map: Record<string, any> = {};
    cityPricing.forEach((p: any) => {
      map[`${p.day_type}_${p.session_type}`] = p;
    });
    return map;
  }, [cityPricing]);

  const getKey = (day: string, session: string) => `${day}_${session}`;

  const getValue = (day: string, session: string) => {
    const k = getKey(day, session);
    if (edits[k] !== undefined) return edits[k];
    return pricingMap[k]?.price_per_hour?.toString() ?? "0";
  };

  const getServiceId = (session: string) => {
    const weekdayKey = `weekday_${session}`;
    if (serviceEdits[session] !== undefined) return serviceEdits[session];
    return pricingMap[weekdayKey]?.service_product_id ?? null;
  };

  const handleChange = (day: string, session: string, value: string) => {
    setEdits((prev) => ({ ...prev, [getKey(day, session)]: value }));
  };

  const handleServiceChange = (session: string, value: string) => {
    setServiceEdits((prev) => ({ ...prev, [session]: value === "none" ? null : value }));
  };

  const handleSave = async () => {
    const promises: Promise<void>[] = [];
    for (const day of DAY_TYPES) {
      for (const session of sessionTypes) {
        const k = getKey(day.key, session.key);
        const priceChanged = edits[k] !== undefined;
        const serviceChanged = serviceEdits[session.key] !== undefined;
        if (!priceChanged && !serviceChanged) continue;

        const existingRow = pricingMap[k];
        const serviceProductId = serviceEdits[session.key] !== undefined
          ? serviceEdits[session.key]
          : existingRow?.service_product_id ?? null;

        promises.push(
          upsert.mutateAsync({
            city: effectiveCity,
            bay_type: effectiveBayType,
            day_type: day.key,
            session_type: session.key,
            label: session.label,
            price_per_hour: edits[k] !== undefined ? (parseFloat(edits[k]) || 0) : (existingRow?.price_per_hour ?? 0),
            currency: "INR",
            service_product_id: serviceProductId,
          })
        );
      }
    }
    if (promises.length === 0) {
      toast({ title: "No changes", description: "Nothing to save." });
      return;
    }
    try {
      await Promise.all(promises);
      setEdits({});
      setServiceEdits({});
      toast({ title: "Saved", description: "Bay pricing updated." });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleAddSession = async () => {
    const key = newSessionKey.trim().toLowerCase().replace(/\s+/g, "_");
    const label = newSessionLabel.trim();
    if (!key || !label) {
      toast({ title: "Missing fields", description: "Both key and label are required.", variant: "destructive" });
      return;
    }
    if (sessionTypes.some((s) => s.key === key)) {
      toast({ title: "Duplicate", description: "This session type already exists.", variant: "destructive" });
      return;
    }
    try {
      await Promise.all(
        DAY_TYPES.map((d) =>
          upsert.mutateAsync({
            city: effectiveCity,
            bay_type: effectiveBayType,
            day_type: d.key,
            session_type: key,
            label,
            price_per_hour: 0,
            currency: "INR",
          })
        )
      );
      setNewSessionKey("");
      setNewSessionLabel("");
      setShowAdd(false);
      toast({ title: "Added", description: `Session type "${label}" created.` });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleDeleteSession = async (sessionKey: string) => {
    const idsToDelete = cityPricing
      .filter((p: any) => p.session_type === sessionKey)
      .map((p: any) => p.id);
    try {
      await Promise.all(idsToDelete.map((id: string) => deletePricing.mutateAsync(id)));
      toast({ title: "Deleted", description: "Session pricing removed." });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleWeekendPeakChange = async (enabled: boolean) => {
    try {
      await updateWeekendPeak.mutateAsync({ city: effectiveCity, enabled });
      toast({ title: "Weekend rate rule saved" });
    } catch (err: any) {
      toast({ title: "Rule not saved", description: err.message, variant: "destructive" });
    }
  };

  const handleAddWeekendDate = async () => {
    if (!newRateDate || !effectiveCity) return;
    const overrideDate = format(newRateDate, "yyyy-MM-dd");
    if (weekendRateDates.some((d) => d.override_date === overrideDate)) {
      toast({ title: "Date already added", description: "Choose another date.", variant: "destructive" });
      return;
    }
    try {
      await addWeekendDate.mutateAsync({ city: effectiveCity, overrideDate });
      setNewRateDate(undefined);
      toast({ title: "Weekend-rate date added" });
    } catch (err: any) {
      toast({ title: "Date not saved", description: err.message, variant: "destructive" });
    }
  };

  const handleDeleteWeekendDate = async (id: string) => {
    try {
      await deleteWeekendDate.mutateAsync(id);
      toast({ title: "Weekend-rate date removed" });
    } catch (err: any) {
      toast({ title: "Date not removed", description: err.message, variant: "destructive" });
    }
  };

  const hasChanges = Object.keys(edits).length > 0 || Object.keys(serviceEdits).length > 0;

  if (isLoading) return <Loader2 className="mx-auto h-8 w-8 animate-spin" />;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <IndianRupee className="h-4 w-4" /> Bay Session Pricing
          </CardTitle>
          <Button size="sm" variant="outline" onClick={() => setShowAdd(!showAdd)}>
            <Plus className="h-4 w-4 mr-1" /> Add Session Type
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {cities.length > 1 && (
          <div>
            <Label>City</Label>
            <Select value={effectiveCity} onValueChange={setSelectedCity}>
              <SelectTrigger className="mt-1 max-w-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {cities.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {effectiveCity && (
          <div className="rounded-lg border border-border p-4 space-y-4">
            <div>
              <h3 className="text-sm font-medium">Weekend rate rules</h3>
              <p className="text-xs text-muted-foreground mt-1">Use the existing weekend prices for peak hours or selected dates.</p>
            </div>

            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <Label htmlFor="weekend-peak-rate">Use weekend rates during peak hours</Label>
                <p className="text-xs text-muted-foreground">Weekday bookings starting in a bay&apos;s peak window use its weekend rate.</p>
              </div>
              <Switch
                id="weekend-peak-rate"
                checked={weekendPeakEnabled}
                onCheckedChange={handleWeekendPeakChange}
                disabled={updateWeekendPeak.isPending}
              />
            </div>

            <div className="space-y-2">
              <Label>Specific dates</Label>
              <p className="text-xs text-muted-foreground">These dates use weekend rates all day. They do not close bookings.</p>
              <div className="flex flex-col sm:flex-row gap-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-full sm:w-[240px] justify-start text-left font-normal">
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {newRateDate ? format(newRateDate, "PPP") : "Pick a date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={newRateDate}
                      onSelect={setNewRateDate}
                      initialFocus
                      className="p-3 pointer-events-auto"
                    />
                  </PopoverContent>
                </Popover>
                <Button size="sm" onClick={handleAddWeekendDate} disabled={!newRateDate || addWeekendDate.isPending}>
                  {addWeekendDate.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Plus className="mr-1 h-4 w-4" />}
                  Add date
                </Button>
              </div>
              {weekendRateDates.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {weekendRateDates.map((d) => (
                    <div key={d.id} className="flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm">
                      <span>{format(new Date(`${d.override_date}T12:00:00`), "d MMM yyyy")}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-5 w-5"
                        aria-label={`Remove weekend-rate date ${d.override_date}`}
                        disabled={deleteWeekendDate.isPending}
                        onClick={() => handleDeleteWeekendDate(d.id)}
                      >
                        <Trash2 className="h-3 w-3 text-destructive" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {cityHasBunker && (
          <div>
            <Label>Bay type</Label>
            <Select value={effectiveBayType} onValueChange={(v) => switchBayType(v as BayType)}>
              <SelectTrigger className="mt-1 max-w-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="standard">{BAY_TYPE_LABELS.standard}</SelectItem>
                <SelectItem value="bunker">{BAY_TYPE_LABELS.bunker}</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground mt-1">A price of 0 means customers can't pay for that option on this bay type.</p>
          </div>
        )}

        {showAdd && (
          <div className="flex flex-col sm:flex-row items-end gap-3 p-3 rounded-lg border border-dashed border-border">
            <div className="flex-1 space-y-1">
              <Label className="text-xs">Key (e.g. "family")</Label>
              <Input value={newSessionKey} onChange={(e) => setNewSessionKey(e.target.value)} placeholder="family" />
            </div>
            <div className="flex-1 space-y-1">
              <Label className="text-xs">Display Label</Label>
              <Input value={newSessionLabel} onChange={(e) => setNewSessionLabel(e.target.value)} placeholder="Family / 4+ Pax" />
            </div>
            <Button size="sm" onClick={handleAddSession} disabled={upsert.isPending}>
              {upsert.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add"}
            </Button>
          </div>
        )}

        {effectiveCity && sessionTypes.length > 0 && (
          <ScrollableTable minWidth="650px">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-2 px-3 text-muted-foreground font-medium">Session Type</th>
                  <th className="text-left py-2 px-3 text-muted-foreground font-medium">Linked Service</th>
                  {DAY_TYPES.map((d) => (
                    <th key={d.key} className="text-left py-2 px-3 text-muted-foreground font-medium">{d.label} (₹/hr)</th>
                  ))}
                  <th className="py-2 px-3 w-10"></th>
                </tr>
              </thead>
              <tbody>
                {sessionTypes.map((session) => {
                  const linkedId = getServiceId(session.key);
                  const linkedService = linkedId ? serviceMap[linkedId] : null;
                  return (
                    <tr key={session.key} className="border-b border-border/50">
                      <td className="py-2 px-3 font-medium text-foreground">
                        <div>{session.label}</div>
                        {linkedService && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            <Badge variant="outline" className="text-[10px] font-normal">SAC: {linkedService.sac_code || "—"}</Badge>
                            <Badge variant="outline" className="text-[10px] font-normal">GST: {linkedService.gst_rate}%</Badge>
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3">
                        <Select
                          value={linkedId ?? "none"}
                          onValueChange={(v) => handleServiceChange(session.key, v)}
                        >
                          <SelectTrigger className="w-44 h-8 text-xs">
                            <SelectValue placeholder="None" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">— None —</SelectItem>
                            {services.map((s: any) => (
                              <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                      {DAY_TYPES.map((day) => (
                        <td key={day.key} className="py-2 px-3">
                          <Input
                            type="number"
                            min={0}
                            className="w-28"
                            value={getValue(day.key, session.key)}
                            onChange={(e) => handleChange(day.key, session.key, e.target.value)}
                          />
                        </td>
                      ))}
                      <td className="py-2 px-3">
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive hover:text-destructive">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete "{session.label}"?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This will remove this session type's {cityHasBunker ? `${BAY_TYPE_LABELS[effectiveBayType]} ` : ""}prices in {effectiveCity}. This action cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDeleteSession(session.key)}>Delete</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollableTable>
        )}

        {effectiveCity && sessionTypes.length === 0 && (
          <p className="text-sm text-muted-foreground py-4 text-center">No session pricing configured. Click "Add Session Type" to get started.</p>
        )}

        {services.length === 0 && (
          <p className="text-xs text-muted-foreground flex items-center gap-1">
            <Link2 className="h-3 w-3" /> Add services in the Products tab (item type = Service) to link SAC codes and GST rates.
          </p>
        )}

        <Button onClick={handleSave} disabled={upsert.isPending || !hasChanges} className="w-full sm:w-auto">
          {upsert.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save Pricing
        </Button>
      </CardContent>
    </Card>
  );
}

function HourPackagesSection() {
  const { toast } = useToast();
  const { data: packages, isLoading } = useHourPackages();
  const update = useUpdateHourPackage();
  const [edits, setEdits] = useState<Record<string, any>>({});

  const getField = (pkg: any, field: string) => {
    return edits[pkg.id]?.[field] ?? pkg[field];
  };

  const handleField = (id: string, field: string, value: any) => {
    setEdits((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || {}), [field]: value },
    }));
  };

  const handleSave = async (id: string) => {
    const changes = edits[id];
    if (!changes) return;
    try {
      await update.mutateAsync({
        id,
        ...(changes.label !== undefined && { label: changes.label }),
        ...(changes.price !== undefined && { price: parseFloat(changes.price) || 0 }),
        ...(changes.is_active !== undefined && { is_active: changes.is_active }),
        ...(changes.membership_validity_months !== undefined && {
          membership_validity_months: Math.round(Number(changes.membership_validity_months)) || null,
        }),
      });
      setEdits((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      toast({ title: "Saved", description: "Hour package updated." });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  if (isLoading) return <Loader2 className="mx-auto h-8 w-8 animate-spin" />;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Package className="h-4 w-4" /> Hour Packages
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {(packages ?? []).map((pkg: any) => (
            <div
              key={pkg.id}
              className="flex flex-col sm:flex-row sm:items-end gap-3 rounded-lg border border-border/50 p-4"
            >
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-xs">{pkg.hours}h</Badge>
                  {pkg.hours === 25 && (
                    <Badge className="text-xs bg-amber-100 text-amber-800 hover:bg-amber-100">Birdie Member</Badge>
                  )}
                </div>
                <div>
                  <Label className="text-xs">Label</Label>
                  <Input
                    className="mt-0.5"
                    value={getField(pkg, "label")}
                    onChange={(e) => handleField(pkg.id, "label", e.target.value)}
                  />
                </div>
              </div>
              <div className="w-32">
                <Label className="text-xs">Price (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  className="mt-0.5"
                  value={getField(pkg, "price")}
                  onChange={(e) => handleField(pkg.id, "price", e.target.value)}
                />
              </div>
              <div className="w-32">
                <Label className="text-xs">Valid for (months)</Label>
                <Input
                  type="number"
                  min={1}
                  max={60}
                  className="mt-0.5"
                  placeholder="No expiry"
                  value={getField(pkg, "membership_validity_months") || ""}
                  onChange={(e) => handleField(pkg.id, "membership_validity_months", e.target.value)}
                />
              </div>
              <div className="flex items-center gap-2">
                <Label className="text-xs">Active</Label>
                <Switch
                  checked={getField(pkg, "is_active")}
                  onCheckedChange={(v) => handleField(pkg.id, "is_active", v)}
                />
              </div>
              <Button
                size="sm"
                onClick={() => handleSave(pkg.id)}
                disabled={!edits[pkg.id] || update.isPending}
              >
                {update.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              </Button>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

type LegacyLeagueRow = {
  id: string;
  name: string;
  status: string;
  allowed_team_sizes: number[];
  price_per_person: number;
  currency: string;
};

function useAllLegacyLeagues() {
  return useQuery<LegacyLeagueRow[]>({
    queryKey: ["legacy-leagues-all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leagues")
        .select("id, name, status, allowed_team_sizes, price_per_person, currency")
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as LegacyLeagueRow[];
    },
    staleTime: 60_000,
  });
}

function useUpdateLegacyLeague() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: string;
      price_per_person?: number;
      currency?: string;
      allowed_team_sizes?: number[];
      show_on_landing?: boolean;
    }) => {
      const { id, ...patch } = input;
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Not authenticated");
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const res = await fetch(`${supabaseUrl}/functions/v1/league-service/leagues/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update");
      return json;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["legacy-leagues-all"] });
      qc.invalidateQueries({ queryKey: ["leagues"] });
      qc.invalidateQueries({ queryKey: ["leagues-landing"] });
    },
  });
}

function parseTeamSizesInput(input: string): number[] {
  return Array.from(
    new Set(
      input
        .split(",")
        .map((s) => parseInt(s.trim(), 10))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 20),
    ),
  ).sort((a, b) => a - b);
}

function LeaguePricingSection() {
  const { toast } = useToast();
  const { data: legacyLeagues, isLoading } = useAllLegacyLeagues();
  const update = useUpdateLegacyLeague();
  const [edits, setEdits] = useState<Record<string, { price?: string; sizes?: string }>>({});

  const getPrice = (id: string, current: number) =>
    edits[id]?.price ?? current.toString();
  const getSizes = (id: string, current: number[]) =>
    edits[id]?.sizes ?? current.join(", ");

  const setField = (id: string, field: "price" | "sizes", value: string) =>
    setEdits((prev) => ({ ...prev, [id]: { ...(prev[id] || {}), [field]: value } }));

  const handleSave = async (l: LegacyLeagueRow) => {
    const e = edits[l.id];
    if (!e) return;
    const patch: Parameters<typeof update.mutateAsync>[0] = { id: l.id };
    if (e.price !== undefined) patch.price_per_person = parseFloat(e.price) || 0;
    if (e.sizes !== undefined) patch.allowed_team_sizes = parseTeamSizesInput(e.sizes);
    try {
      await update.mutateAsync(patch);
      setEdits((prev) => { const n = { ...prev }; delete n[l.id]; return n; });
      toast({ title: "League pricing updated" });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Update failed";
      toast({ title: "Error", description: message, variant: "destructive" });
    }
  };

  if (isLoading) return <Loader2 className="mx-auto h-8 w-8 animate-spin" />;

  const hasLegacy = (legacyLeagues ?? []).length > 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Trophy className="h-4 w-4" /> League Pricing
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!hasLegacy ? (
          <p className="text-sm text-muted-foreground py-2">
            No leagues yet — create one in the <strong>Leagues</strong> tab.
          </p>
        ) : (
          <div className="space-y-3">
            {(legacyLeagues ?? []).map((l) => (
              <div
                key={`legacy-${l.id}`}
                className="flex flex-col sm:flex-row sm:items-end gap-3 rounded-lg border border-border/50 p-4"
              >
                <div className="flex-1">
                  <div className="font-medium text-sm">{l.name}</div>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {l.status !== "active" && (
                      <Badge variant="secondary" className="text-[10px]">{l.status}</Badge>
                    )}
                  </div>
                </div>
                <div className="w-40">
                  <Label className="text-xs">Team sizes (comma)</Label>
                  <Input
                    className="mt-0.5"
                    placeholder="2, 4"
                    value={getSizes(l.id, l.allowed_team_sizes ?? [])}
                    onChange={(e) => setField(l.id, "sizes", e.target.value)}
                  />
                </div>
                <div className="w-40">
                  <Label className="text-xs">Per person ({l.currency})</Label>
                  <Input
                    type="number"
                    min={0}
                    className="mt-0.5"
                    value={getPrice(l.id, l.price_per_person)}
                    onChange={(e) => setField(l.id, "price", e.target.value)}
                  />
                </div>
                <Button
                  size="sm"
                  onClick={() => handleSave(l)}
                  disabled={!edits[l.id] || update.isPending}
                >
                  {update.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function AdminPricingTab() {
  return (
    <div className="space-y-6">
      <BayPricingSection />
      <HourPackagesSection />
      <LeaguePricingSection />
    </div>
  );
}
