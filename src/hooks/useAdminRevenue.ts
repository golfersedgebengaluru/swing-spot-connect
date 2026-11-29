import { supabase } from "@/integrations/supabase/client";
import { fetchAllPaged } from "@/lib/supabase-paging";
import { recognizeAdminRevenue, type TaxRevenueRow } from "@/lib/admin-revenue";
import { fetchMembershipTerms } from "./useMemberships";

export async function fetchAdminRevenueRows(fromDay: string, toDay: string, city?: string): Promise<TaxRevenueRow[]> {
  return fetchAllPaged<TaxRevenueRow>((from, to) => {
    let q = supabase.from("admin_revenue_tax_rows").select("*")
      .gte("revenue_date", fromDay).lte("revenue_date", toDay)
      .order("revenue_date", { ascending: true }).order("id", { ascending: true });
    if (city) q = q.eq("city", city);
    return q.range(from, to);
  });
}

export async function fetchRecognizedAdminRevenue(from: string, to: string, city?: string) {
  const [rows, terms] = await Promise.all([fetchAdminRevenueRows(from, to, city), fetchMembershipTerms(to, city)]);
  return { ...recognizeAdminRevenue(rows, terms, from, to), transactionCount: rows.length };
}