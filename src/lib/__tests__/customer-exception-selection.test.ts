import { describe, expect, it } from "vitest";
import { customerExceptionsFor, type CustomerReport } from "../customer-report";

const report: CustomerReport = {
  rows: [], total: 0, as_of: "2026-12-03T13:00:00Z", cities: ["Chennai"], timezone: "Asia/Kolkata",
  unlinked_revenue: 1, missing_revenue_date: 1,
  reconciliation: { completed_online: 0, linked: 0, ambiguous: 0, missing_contact: 0, needs_review: 0 },
  exception_details: [
    { id: "refund", profile_id: "p", customer: "Member", city: "Chennai", date: "2026-11-01", amount: -115, currency: "INR", description: null, documents: [], reasons: ["Tax document missing or ambiguous"] },
    { id: "unknown", profile_id: null, customer: null, city: "Chennai", date: "2026-11-01", amount: 600, currency: "INR", description: null, documents: [], reasons: ["Customer link unresolved"] },
    { id: "undated", profile_id: "p", customer: "Member", city: "Chennai", date: null, amount: 115, currency: "INR", description: null, documents: [], reasons: ["Business revenue date missing"] },
  ],
};
describe("customer exception selection", () => {
  it("keeps non-member billing separate from revenue and tax exceptions", () => {
    const named = { ...report.exception_details[1], id: "team", customer: "Sharat Kumar Rao J", team_name: "Team Alpha", reasons: [] };
    const detailed = { ...report, non_member_billing: [named], non_member_billing_count: 1 };
    expect(customerExceptionsFor(detailed, "non-member").map(r => r.id)).toEqual(["team"]);
    expect(customerExceptionsFor(detailed, "revenue").map(r => r.id)).toEqual(["unknown", "undated"]);
    expect(customerExceptionsFor(detailed, "tax").map(r => r.id)).toEqual(["refund"]);
  });
  it("tax selection contains only excluded tax entries and preserves the negative refund", () => {
    expect(customerExceptionsFor(report, "tax").map(r => [r.id, r.amount])).toEqual([["refund", -115]]);
  });
  it("revenue selection contains unresolved customers and missing dates, not known-customer tax issues", () => {
    expect(customerExceptionsFor(report, "revenue").map(r => r.id)).toEqual(["unknown", "undated"]);
  });
  it("keeps specific missing-link and unsupported-cancellation exceptions in the tax review", () => {
    const detailed = { ...report, exception_details: [
      { ...report.exception_details[0], id: "missing", reasons: ["No invoice linked to payment"] },
      { ...report.exception_details[0], id: "cancelled", reasons: ["Linked invoice cancelled without a supported reversal"] },
      report.exception_details[1],
    ] };
    expect(customerExceptionsFor(detailed, "tax").map(r => r.id)).toEqual(["missing", "cancelled"]);
  });
});