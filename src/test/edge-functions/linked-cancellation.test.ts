import { describe, expect, it } from "vitest";
import { linkedCancellationResult } from "../../../supabase/functions/calendar-sync/cancel-linked-booking";

describe("coaching linked booking cancellation", () => {
  it("blocks deletion after an HTTP-200 financial error", async () => {
    await expect(linkedCancellationResult(new Response(JSON.stringify({ error: "Paid invoice requires financial review" })))).rejects.toThrow("financial review");
  });
  it("blocks deletion after a transport failure", async () => {
    await expect(linkedCancellationResult(new Response("{}", { status: 500 }))).rejects.toThrow("Failed to cancel");
  });
  it("retains the committed credit result", async () => {
    expect(await linkedCancellationResult(new Response(JSON.stringify({ success: true, disposition: "advance_credit", credit_amount: 1250 })))).toMatchObject({ credit_amount: 1250 });
  });
});