import { describe, it, expect, vi, beforeEach } from "vitest";
import { fetchAdminRevenueRows, fetchRecognizedAdminRevenue } from "@/hooks/useAdminRevenue";
import { revenueTotals } from "@/lib/admin-revenue";
import { reportDayRange, zonedMonthDays } from "@/lib/report-period";

const mocks = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], filters: [] as [string, unknown][], ranges: [] as [number,number][], error: null as Error | null, terms: vi.fn() }));
vi.mock("@/hooks/useMemberships", () => ({ fetchMembershipTerms: mocks.terms }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => {
 const chain = { select: () => chain, gte: (column:string,value:unknown) => { mocks.filters.push([column,value]); return chain; }, lte: (column:string,value:unknown) => { mocks.filters.push([column,value]); return chain; }, eq: (column:string,value:unknown) => { mocks.filters.push([column,value]); return chain; }, order: () => chain, range: (from:number,to:number) => { mocks.ranges.push([from,to]); return Promise.resolve({data:mocks.rows.slice(from,to+1),error:mocks.error}); } }; return chain;
} } }));
beforeEach(() => { mocks.rows=[]; mocks.filters=[]; mocks.ranges=[]; mocks.error=null; mocks.terms.mockResolvedValue([]); });
describe("shared revenue read correctness", () => {
 it("uses inclusive business dates and explicit city scope", async () => {
  await fetchAdminRevenueRows("2026-11-01","2026-11-30","Bengaluru");
  expect(mocks.filters).toEqual([["revenue_date","2026-11-01"],["revenue_date","2026-11-30"],["city","Bengaluru"]]);
 });
 it("pages every row beyond the 1000-row limit", async () => {
  mocks.rows=Array.from({length:1005},(_,i)=>({id:String(i),amount:1180,net_amount:1000,status:"confirmed",transaction_type:"booking"}));
  const report=await fetchRecognizedAdminRevenue("2026-11-01","2026-11-30","A");
  expect(report.rows).toHaveLength(1005); expect(revenueTotals(report.rows).netRevenue).toBe(1005000); expect(mocks.ranges.length).toBeGreaterThan(1);
 });
 it("fails rather than reporting zero when the read is denied", async () => { mocks.error=new Error("denied"); await expect(fetchAdminRevenueRows("2026-11-01","2026-11-30")).rejects.toThrow("denied"); });
 it("uses the invoice business-date period independently from entry timestamps", () => { expect(reportDayRange("2026-11-01","2026-11-30")).toEqual({fromDay:"2026-11-01",toDay:"2026-11-30"}); });
 it("aligns the business month at the UTC boundary with dashboard reporting", () => { expect(zonedMonthDays(new Date("2026-10-31T19:00:00Z"))).toEqual({fromDay:"2026-11-01",toDay:"2026-11-30"}); });
});
