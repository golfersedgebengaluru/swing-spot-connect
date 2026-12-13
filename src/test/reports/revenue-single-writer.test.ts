import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * Pass 2: every sale is recorded in exactly one place.
 *
 * Revenue used to be inserted ad-hoc from many screens. That produced:
 *   • shop orders always priced in rupees, whatever the city's currency
 *   • offline hours purchases recorded as ₹0, so cash sales never showed up
 *   • rows with no city, which then belonged to no city's report
 *   • silently swallowed failures, i.e. sales that vanished
 *
 * The app must now go through `recordRevenue` (which calls the `record_revenue`
 * DB function); the database has revoked direct INSERT for the browser.
 */

const SRC = path.resolve(__dirname, "../..");

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "test" || entry.name === "__tests__") continue;
      walk(p, out);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(p);
    }
  }
  return out;
}

const appFiles = walk(SRC).map((p) => [path.relative(SRC, p), fs.readFileSync(p, "utf8")] as const);
const read = (rel: string) => fs.readFileSync(path.resolve(SRC, rel), "utf8");

describe("the app never writes revenue directly", () => {
  it("no screen or hook inserts into revenue_transactions", () => {
    const offenders = appFiles
      .filter(([, src]) => /from\(["']revenue_transactions["']\)[\s\S]{0,40}\.insert\(/.test(src))
      .map(([rel]) => rel);
    expect(offenders).toEqual([]);
  });

  it("only lib/revenue.ts calls the record_revenue entry point", () => {
    const callers = appFiles
      .filter(([, src]) => /rpc\(\s*["']record_revenue["']/.test(src))
      .map(([rel]) => rel);
    expect(callers).toEqual(["lib/revenue.ts"]);
  });
});

describe("shop orders", () => {
  const src = read("hooks/useOrders.ts");

  it("record the sale through the shared ledger", () => {
    expect(src).toMatch(/recordRevenue\(/);
    expect(src).toMatch(/sourceRef: `shop_order:\$\{data\.id\}`/);
    expect(src).toMatch(/transactionType: "product_order"/);
  });

  it("no longer hardcode rupees", () => {
    expect(src).not.toMatch(/currency: "INR"/);
  });

  it("do not hide a failed revenue write", () => {
    // No try/catch around the ledger call: a sale we didn't book must surface.
    expect(src).not.toMatch(/try\s*\{[\s\S]*recordRevenue/);
  });
});

describe("adjust hours dialog", () => {
  const src = read("components/admin/MemberHoursManager.tsx");

  it("collects no payment details — it only adjusts hours", () => {
    expect(src).not.toMatch(/Paid By/);
    expect(src).not.toMatch(/Amount Collected/);
    expect(src).not.toMatch(/payment_method/);
    expect(src).not.toMatch(/recordRevenue/);
  });

  it("still requires hours, a reason and a note before confirming", () => {
    expect(src).toMatch(/form\.hours > 0/);
    expect(src).toMatch(/Boolean\(form\.reason\)/);
    expect(src).toMatch(/Boolean\(form\.note\.trim\(\)\)/);
  });

  // Session deductions now use Manual Booking; behavioral coverage for required
  // booking links and non-visit balance corrections lives in
  // booking-based-visits-database.test.ts rather than a form-source assertion.
});

describe("manual invoices", () => {
  const src = read("hooks/useInvoices.ts");

  it("record revenue through the shared ledger on the invoice date", () => {
    const transaction = fs.readFileSync(path.resolve(process.cwd(), "drizzle/migrations/0015_atomic_manual_invoice_operations.sql"), "utf8");
    expect(src).toContain('rpc("create_manual_invoice_atomic"');
    expect(transaction).toContain("public.record_revenue(");
    expect(transaction).toContain("p_revenue_date=>(p_invoice->>'invoice_date')::date");
    expect(transaction).toContain("'manual_invoice',true");
  });
});
