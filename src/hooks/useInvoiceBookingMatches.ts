import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useInvoiceBookingMatches(scope: {
  enabled: boolean; city?: string; userId: string | null; profileId: string | null;
  bayId: string; date?: string; start: string; end: string;
}) {
  const start = scope.date && scope.start ? new Date(`${scope.date}T${scope.start}:00`) : null;
  const end = scope.date && scope.end ? new Date(`${scope.date}T${scope.end}:00`) : null;
  const valid = start && end && Number.isFinite(start.getTime()) && end > start;
  const startUtc = valid ? start.toISOString() : null;
  const endUtc = valid ? end.toISOString() : null;
  return useQuery({
    queryKey: ["invoice_booking_matches", scope.city, scope.userId, scope.profileId, scope.bayId, startUtc, endUtc],
    enabled: Boolean(scope.enabled && scope.city && (scope.userId || scope.profileId) && scope.bayId && valid),
    queryFn: async () => {
      const ids = [...new Set([scope.userId, scope.profileId].filter((id): id is string => Boolean(id)))];
      const { data, error } = await supabase.from("bookings")
        .select("id, start_time, end_time, session_type, coach_name")
        .eq("city", scope.city!).eq("bay_id", scope.bayId).in("user_id", ids)
        .eq("status", "confirmed").lte("start_time", startUtc!).gte("end_time", endUtc!)
        .order("start_time").order("id");
      if (error) throw error;
      return data ?? [];
    },
  });
}