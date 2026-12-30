import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import type { SlotAvailability } from "@/lib/bay-types";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { bookingPeopleLabel } from "@/lib/booking-headcount";

export function useBays() {
  return useQuery({
    queryKey: ["bays"],
    queryFn: async () => {
      // NOTE: `calendar_email` is intentionally NOT selected here.
      // The column is private (revoked from `anon`) and resolved server-side
      // by edge functions using `bay_id`. Admin UI that needs to edit it
      // should query `bays` separately with an explicit column list.
      const { data, error } = await supabase
        .from("bays")
        .select("id, city, name, sort_order, is_active, open_time, close_time, coaching_mode, coaching_hours, coaching_cancellation_refund_hours, currency, peak_start, peak_end, weekly_off_days, extended_open_time, extended_close_time, extended_hours_enabled, bay_type, member_hours_enabled, member_hours_rate, hours_overrides:bay_hours_overrides(day_of_week, open_time, close_time)")
        .order("city")
        .order("sort_order");
      if (error) throw error;
      return data as any[];
    },
  });
}

export function useBayConfig() {
  return useQuery({
    queryKey: ["bay_config"],
    queryFn: async () => {
      // calendar_email intentionally excluded — see useBays note.
      const { data, error } = await supabase
        .from("bay_config")
        .select("id, city, open_time, close_time, is_active, cancellation_fee_pct, availability_source, timezone, weekend_rate_peak_enabled")
        .order("city");
      if (error) throw error;
      return data as any[];
    },
  });
}

/** Cities whose availability comes from the app calendar (bookings, holds, block-outs). */
export function useAppCalendarCities() {
  const { data } = useBayConfig();
  return useMemo(
    () => new Set((data ?? []).filter((c: { availability_source?: string }) => c.availability_source === "app").map((c: { city: string }) => c.city)),
    [data],
  );
}

export function useAvailableSlots(
  bayId: string | undefined,
  date: string | undefined,
  openTime: string | undefined,
  closeTime: string | undefined,
  options: { refetchInterval?: number | false; includeExtended?: boolean; adminMode?: boolean } = {}
) {
  const { includeExtended, adminMode, refetchInterval, ...rest } = options;
  // Default: re-poll every 30s and on window focus while the picker is open.
  // This ensures manual Google Calendar blocks added after the customer loaded
  // the page disappear from their view within ~30s — no manual refresh needed.
  // Callers can pass `refetchInterval: false` to opt out (admin dialogs).
  const effectiveRefetchInterval = refetchInterval === undefined ? 30000 : refetchInterval;
  return useQuery({
    queryKey: ["available_slots", bayId, date, openTime, closeTime, !!includeExtended, !!adminMode],
    enabled: !!bayId && !!date && !!openTime && !!closeTime,
    refetchInterval: effectiveRefetchInterval,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      // calendar_email is resolved server-side from bay_id (private column,
      // hidden from anonymous visitors).
      const res = await supabase.functions.invoke("calendar-sync", {
        body: {
          action: "list_slots",
          bay_id: bayId,
          date,
          open_time: openTime,
          close_time: closeTime,
          admin_mode: !!adminMode,
        },
      });

      if (res.error) {
        let errorMsg = "Failed to fetch slots";
        try { const body = await (res.error as any).context?.json?.(); errorMsg = body?.error || res.error.message || errorMsg; } catch { errorMsg = res.error.message || errorMsg; }
        throw new Error(errorMsg);
      }
      return res.data.slots as SlotAvailability[];
    },
    ...rest,
  });
}


export function useCities() {
  return useQuery({
    queryKey: ["cities"],
    queryFn: async () => {
      const { data } = await supabase
        .from("bays")
        .select("city")
        .eq("is_active", true);
      return [...new Set((data ?? []).map((b: any) => b.city))].sort() as string[];
    },
  });
}

/** All cities from bays table (including inactive) — for admin contexts */
export function useAllCities() {
  return useQuery({
    queryKey: ["all_cities"],
    queryFn: async () => {
      const { data } = await supabase
        .from("bays")
        .select("city");
      return [...new Set((data ?? []).map((b: any) => b.city))].sort() as string[];
    },
  });
}

export function useCreateBooking() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (params: {
      calendar_email?: string;
      start_time: string;
      end_time: string;
      duration_minutes: number;
      city: string;
      bay_id: string;
      bay_name?: string;
      session_type?: string;
      num_players?: number;
      payment_method?: string;
    }) => {
      // calendar_email is optional and resolved server-side from bay_id.
      const { calendar_email: _ignore, ...safeParams } = params;
      const profile = await supabase
        .from("profiles")
        .select("display_name, user_type")
        .eq("user_id", user?.id)
        .single();

      const res = await supabase.functions.invoke("calendar-sync", {
        body: {
          action: "create_booking",
          ...safeParams,
          display_name: profile.data?.display_name || user?.email,
        },
      });

      if (res.error) {
        let errorMsg = "Booking failed";
        try { const body = await (res.error as any).context?.json?.(); errorMsg = body?.error || res.error.message || errorMsg; } catch { errorMsg = res.error.message || errorMsg; }
        throw new Error(errorMsg);
      }
      if (res.data?.error) throw new Error(res.data.error);

      // Award loyalty points for member usage (non-blocking)
      if (user?.id && params.duration_minutes > 0) {
        const startHour = new Date(params.start_time).getHours();
        const startDay = new Date(params.start_time).getDay();
        const isWeekend = startDay === 0 || startDay === 6;
        const isOffPeak = !isWeekend && (startHour < 10 || startHour >= 18);
        const userType = profile.data?.user_type || "registered";
        const eventType = userType === "eagle" ? "eagle_usage" : "birdie_usage";

        supabase.functions.invoke("calculate-loyalty-points", {
          body: {
            user_id: user.id,
            event_type: eventType,
            hours_used: params.duration_minutes / 60,
            is_off_peak: isOffPeak,
            is_coaching: params.session_type === "coaching",
            staff_id: user.id,
            reason: `Booking: ${params.bay_name || "Bay"} (${params.session_type || "individual"})`,
            booking_id: res.data?.booking?.id,
            metadata: {
              booking_id: res.data?.booking?.id,
              city: params.city,
              session_type: params.session_type,
            },
          },
        }).catch((err) => console.error("Loyalty points (non-fatal):", err));

        // Non-coaching bookings also trigger a "practice" event for coaching follow-through bonus
        if (params.session_type !== "coaching") {
          supabase.functions.invoke("calculate-loyalty-points", {
            body: {
              user_id: user.id,
              event_type: "practice",
              hours_used: params.duration_minutes / 60,
              is_off_peak: isOffPeak,
              staff_id: user.id,
              reason: `Practice session: ${params.bay_name || "Bay"}`,
              booking_id: res.data?.booking?.id,
              metadata: {
                booking_id: res.data?.booking?.id,
                city: params.city,
                session_type: params.session_type,
              },
            },
          }).catch((err) => console.error("Practice loyalty points (non-fatal):", err));
        }
      }

      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["available_slots"] });
      queryClient.invalidateQueries({ queryKey: ["my_bookings"] });
      queryClient.invalidateQueries({ queryKey: ["member_hours"] });
      queryClient.invalidateQueries({ queryKey: ["user_hours_balance"] });
    },
  });
}

export function useCancelBooking() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (args: string | { bookingId: string; disposition?: "advance_credit" | "external_refund" | "hours" }) => {
      const bookingId = typeof args === "string" ? args : args.bookingId;
      const disposition = typeof args === "string" ? undefined : args.disposition;
      const res = await supabase.functions.invoke("calendar-sync", {
        body: { action: "cancel_booking", booking_id: bookingId, disposition },
      });

      if (res.error) { let em = "Cancellation failed"; try { const b = await (res.error as any).context?.json?.(); em = b?.error || res.error.message || em; } catch { em = res.error.message || em; } throw new Error(em); }
      if (res.data?.error) throw new Error(res.data.error);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my_bookings"] });
      queryClient.invalidateQueries({ queryKey: ["all_bookings"] });
      queryClient.invalidateQueries({ queryKey: ["available_slots"] });
      queryClient.invalidateQueries({ queryKey: ["member_hours"] });
      queryClient.invalidateQueries({ queryKey: ["user_hours_balance"] });
      queryClient.invalidateQueries({ queryKey: ["advance_balance"] });
      queryClient.invalidateQueries({ queryKey: ["member_credit"] });
      queryClient.invalidateQueries({ queryKey: ["customer_refunds"] });
      queryClient.invalidateQueries({ queryKey: ["advance_transactions"] });
      queryClient.invalidateQueries({ queryKey: ["advance_balances_all"] });
      queryClient.invalidateQueries({ queryKey: ["customer_invoice_history"] });
      queryClient.invalidateQueries({ queryKey: ["customer_credit_notes"] });
    },
  });
}

export function useApproveBooking() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (bookingId: string) => {
      const res = await supabase.functions.invoke("calendar-sync", {
        body: { action: "approve_booking", booking_id: bookingId },
      });
      if (res.error) { let em = "Approval failed"; try { const b = await (res.error as any).context?.json?.(); em = b?.error || res.error.message || em; } catch { em = res.error.message || em; } throw new Error(em); }
      if (res.data?.error) throw new Error(res.data.error);

      // Award coaching loyalty points on approval (non-blocking)
      // Fetch booking details to determine hours and user
      const { data: booking } = await supabase
        .from("bookings")
        .select("user_id, duration_minutes, session_type, start_time, city, bay_id")
        .eq("id", bookingId)
        .single();

      if (booking && booking.session_type === "coaching" && booking.user_id) {
        const startHour = new Date(booking.start_time).getHours();
        const startDay = new Date(booking.start_time).getDay();
        const isWeekend = startDay === 0 || startDay === 6;
        const isOffPeak = !isWeekend && (startHour < 10 || startHour >= 18);

        supabase.functions.invoke("calculate-loyalty-points", {
          body: {
            user_id: booking.user_id,
            event_type: "coaching",
            hours_used: (booking.duration_minutes || 60) / 60,
            is_off_peak: isOffPeak,
            is_coaching: true,
            staff_id: user?.id || "system",
            reason: `Coaching session approved`,
            booking_id: bookingId,
            metadata: {
              booking_id: bookingId,
              city: booking.city,
            },
          },
        }).catch((err) => console.error("Loyalty points (non-fatal):", err));
      }

      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all_bookings"] });
      queryClient.invalidateQueries({ queryKey: ["my_bookings"] });
      queryClient.invalidateQueries({ queryKey: ["available_slots"] });
      queryClient.invalidateQueries({ queryKey: ["member_hours"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["points_transactions"] });
    },
  });
}

export function useRejectBooking() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ bookingId, rejectMessage }: { bookingId: string; rejectMessage?: string }) => {
      const res = await supabase.functions.invoke("calendar-sync", {
        body: { action: "reject_booking", booking_id: bookingId, reject_message: rejectMessage || "" },
      });
      if (res.error) { let em = "Rejection failed"; try { const b = await (res.error as any).context?.json?.(); em = b?.error || res.error.message || em; } catch { em = res.error.message || em; } throw new Error(em); }
      if (res.data?.error) throw new Error(res.data.error);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all_bookings"] });
      queryClient.invalidateQueries({ queryKey: ["my_bookings"] });
      queryClient.invalidateQueries({ queryKey: ["available_slots"] });
      queryClient.invalidateQueries({ queryKey: ["member_hours"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useAdminCancelBooking() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (args: string | { bookingId: string; disposition?: "advance_credit" | "external_refund" | "hours" }) => {
      const bookingId = typeof args === "string" ? args : args.bookingId;
      const disposition = typeof args === "string" ? undefined : args.disposition;
      // Proactively refresh session so the JWT is fresh when the edge function validates it.
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        await supabase.auth.refreshSession();
      }
      const { data: refreshed } = await supabase.auth.getSession();
      if (!refreshed.session?.access_token) {
        throw new Error("Session expired. Please sign in again to cancel bookings.");
      }

      const res = await supabase.functions.invoke("calendar-sync", {
        body: { action: "admin_cancel_booking", booking_id: bookingId, disposition },
      });
      if (res.error) { let em = "Cancellation failed"; try { const b = await (res.error as any).context?.json?.(); em = b?.error || res.error.message || em; } catch { em = res.error.message || em; } throw new Error(em); }
      if (res.data?.error) throw new Error(res.data.error);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all_bookings"] });
      queryClient.invalidateQueries({ queryKey: ["my_bookings"] });
      queryClient.invalidateQueries({ queryKey: ["available_slots"] });
      queryClient.invalidateQueries({ queryKey: ["member_hours"] });
      queryClient.invalidateQueries({ queryKey: ["user_hours_balance"] });
      queryClient.invalidateQueries({ queryKey: ["advance_transactions"] });
      queryClient.invalidateQueries({ queryKey: ["advance_balance"] });
      queryClient.invalidateQueries({ queryKey: ["advance_balances_all"] });
      queryClient.invalidateQueries({ queryKey: ["customer_invoice_history"] });
      queryClient.invalidateQueries({ queryKey: ["customer_credit_notes"] });
    },
  });
}

export function useMyBookings() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my_bookings", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase.functions.invoke("calendar-sync", {
        body: { action: "my_bookings" },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data.bookings as (import("@/integrations/supabase/types").Tables<"bookings"> & {
        bay_name: string | null; timezone: string | null;
      })[];
    },
  });
}

export function useAllBookings() {
  const queryClient = useQueryClient();

  // Realtime subscription for live updates
  useEffect(() => {
    const channel = supabase
      .channel("bookings-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bookings" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["all_bookings"] });
          queryClient.invalidateQueries({ queryKey: ["my_bookings"] });
          queryClient.invalidateQueries({ queryKey: ["available_slots"] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  return useQuery({
    queryKey: ["all_bookings"],
    queryFn: async () => {
      const { data: bookings, error } = await supabase
        .from("bookings")
        .select("*")
        .order("start_time", { ascending: false });
      if (error) throw error;

      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, user_id, display_name, email, user_type");

      const corpIds = [...new Set((bookings ?? []).map(b => b.corporate_account_id).filter(Boolean))];
      let corpMap = new Map<string, string>();
      if (corpIds.length > 0) {
        const { data: corps } = await supabase
          .from("corporate_accounts")
          .select("id, name, nickname")
          .in("id", corpIds as string[]);
        corpMap = new Map((corps ?? []).map((c: any) => [c.id, (c.nickname || c.name) as string]));
      }

      const profileMap = new Map<string, any>();
      for (const p of profiles ?? []) {
        const enriched = p;
        if (p.user_id) profileMap.set(p.user_id, enriched);
        profileMap.set(p.id, enriched);
      }

      const bayIds = [...new Set((bookings ?? []).map((b: any) => b.bay_id).filter(Boolean))];
      let bayMap = new Map<string, string>();
      if (bayIds.length > 0) {
        const { data: bays } = await supabase.from("bays").select("id, name").in("id", bayIds);
        bayMap = new Map((bays ?? []).map((b: any) => [b.id, b.name]));
      }

      return (bookings ?? []).map((b: any) => {
        const prof = profileMap.get(b.user_id);
        return {
          ...b,
          display_name: prof?.display_name || "Unknown",
          email: prof?.email || "",
          user_type: prof?.user_type || "non-registered",
          corporate_name: b.corporate_account_id ? corpMap.get(b.corporate_account_id) || null : null,
          bay_name: bayMap.get(b.bay_id) || null,
          people_label: bookingPeopleLabel(b, bookings ?? []),
        };
      });
    },
  });
}

export function useUserHoursBalance() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["user_hours_balance", user?.id],
    enabled: !!user,
    queryFn: async () => {
      // Read directly from member_hours as the single source of truth
      const { data, error } = await supabase
        .from("member_hours")
        .select("hours_purchased, hours_used")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;

      const purchased = data?.hours_purchased ?? 0;
      const used = data?.hours_used ?? 0;
      const remaining = purchased - used;

      return { purchased, used, remaining };
    },
  });
}

export function useUserProfile() {
  const { user, loading } = useAuth();
  return useQuery({
    queryKey: ["user_profile", user?.id],
    enabled: !!user && !loading,
    retry: 2,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("user_id", user!.id)
        .single();
      if (error) throw error;
      return data;
    },
  });
}

export function useUpdatePreferredCity() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (city: string) => {
      const { error } = await supabase
        .from("profiles")
        .update({ preferred_city: city })
        .eq("user_id", user!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user_profile"] });
    },
  });
}
