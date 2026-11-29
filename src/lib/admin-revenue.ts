import { applyMembershipRecognition, type MembershipTerm } from "./membership-recognition";
import type { SalesInvoiceLine } from "./sales-by-product";

export interface TaxRevenueRow {
  id: string;
  amount: number | string;
  net_amount: number | string | null;
  transaction_type: string;
  status: string;
  [key: string]: unknown;
}

/** Project recorded net values once; membership earnings are already before GST. */
export function recognizeAdminRevenue<T extends TaxRevenueRow>(rows: T[], terms: MembershipTerm[], from: string, to: string) {
  const confirmed = rows.filter(r => r.status === "confirmed");
  const missingTerms = terms.filter(m => m.status !== "void" && m.taxable_amount == null);
  const unknownSales = new Set(missingTerms.map(m => m.revenue_transaction_id));
  const known = confirmed.filter(r => r.net_amount != null && !unknownSales.has(r.id))
    .map(r => ({ ...r, gross_amount: r.amount, amount: Number(r.net_amount) }));
  const recognition = applyMembershipRecognition(known, terms.filter(m => m.taxable_amount != null), from, to, "taxable");
  const missingTaxCount = confirmed.filter(r => r.net_amount == null || unknownSales.has(r.id)).length;
  return { ...recognition, missingTaxCount, missingMembershipTaxCount: missingTerms.length };
}

export function revenueTotals(rows: { amount: number | string; transaction_type: string }[]) {
  let totalRevenue = 0;
  let totalRefunds = 0;
  for (const row of rows) {
    if (row.transaction_type === "refund") totalRefunds += Math.abs(Number(row.amount));
    else totalRevenue += Number(row.amount);
  }
  return { totalRevenue, totalRefunds, netRevenue: totalRevenue - totalRefunds };
}

export interface RecordedTaxLine extends SalesInvoiceLine {
  cgst_amount: number | string;
  sgst_amount: number | string;
  igst_amount: number | string;
}

/** Allocate the net receipt across recorded net lines (also handles discounts/partial payments). */
export function allocateNetLines(lines: RecordedTaxLine[], amount: number): SalesInvoiceLine[] {
  const values = lines.map(l => Number(l.line_total) - Number(l.cgst_amount) - Number(l.sgst_amount) - Number(l.igst_amount));
  const total = values.reduce((sum, n) => sum + n, 0);
  if (total <= 0 || values.some(n => !Number.isFinite(n) || n < 0)) return [];
  let allocated = 0;
  return lines.map((line, i) => {
    const share = i === lines.length - 1 ? amount - allocated : Math.round(amount * (values[i] / total) * 100) / 100;
    allocated += share;
    return { ...line, line_total: share };
  });
}

/** Catalogue prices are gross; this is only for current catalogue profitability, not historical reporting. */
export function cataloguePriceBeforeGst(price: number, rate: number): number {
  return Math.round((price / (1 + Math.max(0, rate) / 100)) * 100) / 100;
}