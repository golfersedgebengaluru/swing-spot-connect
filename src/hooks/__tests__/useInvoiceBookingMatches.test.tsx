import React from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: mocks }));
import { useInvoiceBookingMatches } from "../useInvoiceBookingMatches";
function wrapper({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>;
}
beforeEach(() => vi.clearAllMocks());
const scope = { enabled: true, city: "Bengaluru", userId: "user", profileId: "profile", bayId: "bay", date: "2026-12-21", start: "10:00", end: "11:00" };
it("looks up only confirmed bookings for both customer identity keys in the selected city, bay and full timeslot", async () => {
  const query = Object.fromEntries(["select", "eq", "in", "lte", "gte", "order"].map((name) => [name, vi.fn()])) as Record<string, ReturnType<typeof vi.fn>>;
  for (const method of Object.values(query)) method.mockReturnValue(query);
  query.order.mockReturnValueOnce(query).mockResolvedValueOnce({ data: [{ id: "existing" }], error: null });
  mocks.from.mockReturnValue(query);
  const { result } = renderHook(() => useInvoiceBookingMatches(scope), { wrapper });
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(query.eq).toHaveBeenCalledWith("city", "Bengaluru");
  expect(query.eq).toHaveBeenCalledWith("bay_id", "bay");
  expect(query.eq).toHaveBeenCalledWith("status", "confirmed");
  expect(query.in).toHaveBeenCalledWith("user_id", ["user", "profile"]);
  expect(query.lte).toHaveBeenCalledWith("start_time", new Date("2026-12-21T10:00:00").toISOString());
  expect(query.gte).toHaveBeenCalledWith("end_time", new Date("2026-12-21T11:00:00").toISOString());
});
it("does not look up another person's bookings without a selected customer or with invalid times", () => {
  renderHook(() => useInvoiceBookingMatches({ ...scope, userId: null, profileId: null }), { wrapper });
  renderHook(() => useInvoiceBookingMatches({ ...scope, end: "09:00" }), { wrapper });
  expect(mocks.from).not.toHaveBeenCalled();
});