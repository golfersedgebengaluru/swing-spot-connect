import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const source = readFileSync("supabase/functions/calendar-sync/index.ts", "utf8");

function actionBlock(action: "approve_booking" | "reject_booking") {
  const start = source.indexOf(`if (action === "${action}")`);
  expect(start).toBeGreaterThanOrEqual(0);
  const end = source.indexOf("\n    if (action ===", start + 1);
  expect(end).toBeGreaterThan(start);
  return source.slice(start, end);
}

describe("coaching approval staff access", () => {
  it.each(["approve_booking", "reject_booking"] as const)(
    "%s accepts admins and site admins rather than requiring the full admin role",
    (action) => {
      const block = actionBlock(action);
      expect(block).toContain('supabase.rpc("is_admin_or_site_admin", { _user_id: userId })');
      expect(block).not.toMatch(/rpc\("has_role",\s*\{\s*_user_id:\s*userId,\s*_role:\s*"admin"/);
    },
  );

  it.each(["approve_booking", "reject_booking"] as const)(
    "%s limits site admins to the pending booking's assigned city",
    (action) => {
      const block = actionBlock(action);
      expect(block).toContain('supabase.rpc("has_city_access", { _user_id: userId, _city: booking.city })');
      expect(block.indexOf('rpc("has_city_access"')).toBeGreaterThan(block.indexOf('.from("bookings")'));
      expect(block).toContain("You do not have access to this city");
    },
  );
});
