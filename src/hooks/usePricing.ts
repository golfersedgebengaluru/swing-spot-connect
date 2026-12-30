import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useBayPricing() {
  return useQuery({
    queryKey: ["bay_pricing"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bay_pricing")
        .select("*")
        .order("city")
        .order("day_type")
        .order("session_type");
      if (error) throw error;
      return data as any[];
    },
  });
}

export function useUpsertBayPricing() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (row: {
      id?: string;
      city: string;
      bay_type: string;
      day_type: string;
      session_type: string;
      label: string;
      price_per_hour: number;
      currency: string;
      service_product_id?: string | null;
    }) => {
      const { error } = await supabase
        .from("bay_pricing")
        .upsert(row, { onConflict: "city,bay_type,day_type,session_type" });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bay_pricing"] }),
  });
}

export function useHourPackages() {
  return useQuery({
    queryKey: ["hour_packages"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("hour_packages")
        .select("*")
        .order("sort_order");
      if (error) throw error;
      return data as any[];
    },
  });
}

export function useDeleteBayPricing() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("bay_pricing").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bay_pricing"] }),
  });
}

export function useUpdateHourPackage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (row: {
      id: string;
      label?: string;
      price?: number;
      currency?: string;
      is_active?: boolean;
      membership_validity_months?: number | null;
    }) => {
      const { id, ...updates } = row;
      const { data, error } = await supabase
        .from("hour_packages")
        .update(updates)
        .eq("id", id)
        .select("id");
      if (error) throw error;
      // A permission-blocked update returns no error and no row.
      if (!data || data.length === 0) throw new Error("This package could not be saved. You may not have permission.");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["hour_packages"] }),
  });
}

export type BookingRateDayType = "weekday" | "weekend";

/** The server's rate decision for a bay's actual start instant. */
export function useBookingRateDayType(bayId?: string, startTime?: string | null) {
  return useQuery({
    queryKey: ["booking_rate_day_type", bayId, startTime],
    enabled: !!bayId && !!startTime,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("booking_rate_day_type", {
        p_bay_id: bayId!,
        p_start_time: startTime!,
      });
      if (error) throw error;
      return data as BookingRateDayType | null;
    },
  });
}

export function useWeekendRateDates(city?: string) {
  return useQuery({
    queryKey: ["city_weekend_rate_dates", city],
    enabled: !!city,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("city_weekend_rate_dates")
        .select("id, city, override_date")
        .eq("city", city!)
        .order("override_date");
      if (error) throw error;
      return data;
    },
  });
}

export function useUpdateWeekendRatePeak() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ city, enabled }: { city: string; enabled: boolean }) => {
      const { data, error } = await supabase
        .from("bay_config")
        .update({ weekend_rate_peak_enabled: enabled })
        .eq("city", city)
        .select("id");
      if (error) throw error;
      if (!data || data.length === 0) throw new Error("This city's pricing rule could not be saved. You may not have permission.");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["bay_config"] });
      qc.invalidateQueries({ queryKey: ["booking_rate_day_type"] });
    },
  });
}

export function useAddWeekendRateDate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ city, overrideDate }: { city: string; overrideDate: string }) => {
      const { data, error } = await supabase
        .from("city_weekend_rate_dates")
        .insert({ city, override_date: overrideDate })
        .select("id");
      if (error) throw error;
      if (!data || data.length === 0) throw new Error("This date could not be saved. You may not have permission.");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["city_weekend_rate_dates"] });
      qc.invalidateQueries({ queryKey: ["booking_rate_day_type"] });
    },
  });
}

export function useDeleteWeekendRateDate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from("city_weekend_rate_dates")
        .delete()
        .eq("id", id)
        .select("id");
      if (error) throw error;
      if (!data || data.length === 0) throw new Error("This date could not be removed. You may not have permission.");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["city_weekend_rate_dates"] });
      qc.invalidateQueries({ queryKey: ["booking_rate_day_type"] });
    },
  });
}
