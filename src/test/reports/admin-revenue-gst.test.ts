import { describe, expect, it } from "vitest";
import { allocateNetLines, cataloguePriceBeforeGst, recognizeAdminRevenue, revenueTotals, type TaxRevenueRow } from "@/lib/admin-revenue";
import { aggregateSales } from "@/lib/sales-by-product";
import type { MembershipTerm } from "@/lib/membership-recognition";

const sale = (id: string, gross: number, net: number | null, type = "booking"): TaxRevenueRow => ({ id, amount: gross, net_amount: net, transaction_type: type, status: "confirmed" });
const term: MembershipTerm = { id: "m", city: "A", user_id: "u", product_id: "p", revenue_transaction_id: "sale", refund_transaction_id: null, invoice_line_item_id: "line-m", sold_on: "2026-01-01", starts_on: "2026-01-01", ends_on: "2026-01-31", amount: 1180, taxable_amount: 1000, gst_amount: 180, status: "active", cancelled_on: null, refund_amount: null };
const run = (rows: TaxRevenueRow[], terms: MembershipTerm[] = []) => recognizeAdminRevenue(rows, terms, "2026-01-01", "2026-01-31");

describe("admin GST-exclusive reporting", () => {
  it("counts a 1180 payment as 1000 revenue without changing gross/member money", () => { const rows = [sale("a", 1180, 1000)]; expect(revenueTotals(run(rows).rows).netRevenue).toBe(1000); expect(rows[0].amount).toBe(1180); });
  it("subtracts only the taxable 500 portion of a 590 refund once", () => { expect(revenueTotals(run([sale("a",1180,1000), sale("r",590,-500,"refund")]).rows)).toEqual({totalRevenue:1000,totalRefunds:500,netRevenue:500}); });
  it("does not subtract GST twice from membership earnings", () => { expect(revenueTotals(run([sale("sale",1180,1000)], [term]).rows).netRevenue).toBe(1000); });
  it("keeps mixed membership/non-membership invoice residual before GST", () => { const result = run([sale("sale",1770,1500)], [term]); expect(result.rows.map(r => r.amount)).toEqual([500,1000]); expect(revenueTotals(result.rows).netRevenue).toBe(1500); });
  it("spreads membership earnings instead of treating spend as earned revenue", () => { const result = run([sale("sale",2360,2000)], [{...term,amount:2360,taxable_amount:2000,ends_on:"2026-02-28"}]); expect(result.earned).toBe(1000); expect(result.deferred).toBe(1000); });
  it("excludes and counts missing tax instead of guessing 18 percent", () => { const result = run([sale("legacy",1180,null)]); expect(result.rows).toEqual([]); expect(result.missingTaxCount).toBe(1); });
  it("does not use gross membership fallback when its taxable amount is missing", () => { const result = run([sale("sale",1180,1000)], [{...term,taxable_amount:null}]); expect(result.rows).toEqual([]); expect(result.missingMembershipTaxCount).toBe(1); });
  it("ignores pending payments", () => { expect(run([{...sale("a",1180,1000),status:"pending"}]).rows).toEqual([]); });
  it("uses current catalogue GST only for current price profitability", () => { expect(cataloguePriceBeforeGst(1180,18)).toBe(1000); expect(cataloguePriceBeforeGst(1050,5)).toBe(1000); });
  it("allocates a mixed-rate discounted partial receipt and reconciles SKU/category/vendor totals", () => {
    const lines = allocateNetLines([{invoice_id:"i",line_total:1180,cgst_amount:90,sgst_amount:90,igst_amount:0,product_id:"p"},{invoice_id:"i",line_total:1050,cgst_amount:0,sgst_amount:0,igst_amount:50,product_id:"q"}], 900);
    expect(lines.map(l => l.line_total)).toEqual([450,450]);
    const sales = aggregateSales({transactions:[{id:"t",amount:900,transaction_type:"purchase"}],products:[{id:"p",category:"A"},{id:"q",category:"B"}],linesByTransaction:new Map([["t",lines]])});
    expect(sales.byCategory).toEqual({A:450,B:450}); expect(sales.net).toBe(900); expect(sales.byVendor.reduce((s,r) => s+r.net,0)).toBe(900);
  });
  it("preserves negative membership cancellation adjustments", () => { expect(revenueTotals([{amount:-500,transaction_type:"membership"}]).netRevenue).toBe(-500); });
});
