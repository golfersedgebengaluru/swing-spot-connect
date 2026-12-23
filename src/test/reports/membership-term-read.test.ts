import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchMembershipTerms } from "@/hooks/useMemberships";

const mocks = vi.hoisted(() => ({ orders: [] as string[], or: [] as string[], city: undefined as string | undefined }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => {
  expect(table).toBe("admin_membership_tax_terms");
  const chain = {
    select: () => chain,
    neq: () => chain,
    or: (filter: string) => { mocks.or.push(filter); return chain; },
    eq: (column: string, value: string) => { mocks.city = value; expect(column).toBe("city"); return chain; },
    order: (column: string) => { mocks.orders.push(column); return chain; },
    range: () => Promise.resolve({ data: [], error: null }),
  };
  return chain;
} } }));

beforeEach(() => { mocks.orders = []; mocks.or = []; mocks.city = undefined; });

describe("membership recognition term read", () => {
  it("includes an audited validity period backdated before its sale", async () => {
    await fetchMembershipTerms("2026-08-31");
    expect(mocks.or).toEqual(["sold_on.lte.2026-08-31,starts_on.lte.2026-08-31"]);
  });

  it("retains explicit city scope and stable pagination ordering", async () => {
    await fetchMembershipTerms("2026-12-31", "Bengaluru");
    expect(mocks.city).toBe("Bengaluru");
    expect(mocks.orders).toEqual(["sold_on", "id"]);
  });
});
