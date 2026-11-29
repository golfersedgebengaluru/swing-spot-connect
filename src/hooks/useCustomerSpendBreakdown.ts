import { useQuery } from "@tanstack/react-query";
import { fetchCustomerReport } from "./useCustomerReport";
import { useAuth } from "@/contexts/AuthContext";
import { useAdmin } from "./useAdmin";
import type { CustomerRow } from "@/lib/customer-report";

export function useCustomerSpendBreakdown(from: string, to: string, city?: string) {
  const { user } = useAuth();
  const { hasAdminAccess, loading } = useAdmin();
  return useQuery({
    queryKey: ["admin_all_users", "spend-breakdown", user?.id, from, to, city],
    enabled: hasAdminAccess && !loading && Boolean(from && to),
    queryFn: async () => {
      const rows: CustomerRow[] = [];
      let total = 0;
      let asOf: string | undefined;
      do {
        const batch = await fetchCustomerReport({ _city: city, _from: from, _to: to, _as_of: asOf, _offset: rows.length, _limit: 500, _sort: "spend", _dir: "desc" });
        asOf = batch.as_of;
        total = batch.total;
        if (!batch.rows.length && rows.length < total) throw new Error("Customer spend changed; please retry.");
        rows.push(...batch.rows);
      } while (rows.length < total);
      return rows.filter(r => Object.values(r.period_spend).some(n => n !== 0) || (r.period_missing_tax ?? 0) > 0);
    },
    staleTime: 30_000,
  });
}