import { describe, expect, it } from "vitest";
import { memberSinceDate, calendarDateLabel } from "@/lib/member-since";
const today = "2026-12-22";
describe("original member joining date", () => {
  it("uses the staff-confirmed original date without changing terms", () => { const terms = [{ starts_on: "2026-12-01", status: "active" }]; expect(memberSinceDate("2020-01-01", terms, null, today)).toBe("2020-01-01"); expect(terms[0].starts_on).toBe("2026-12-01"); });
  it("keeps older legacy history ahead of a new membership", () => { expect(memberSinceDate(null, [{ starts_on: "2026-12-01", status: "active" }], "2021-03-04T09:00:00Z", today)).toBe("2021-03-04"); });
  it("uses earliest started non-void membership including cancelled history", () => { expect(memberSinceDate(null, [{ starts_on: "2020-01-01", status: "void" }, { starts_on: "2027-01-01", status: "active" }, { starts_on: "2022-02-02", status: "cancelled" }, { starts_on: "2023-01-01", status: "active" }], null, today)).toBe("2022-02-02"); });
  it("does not infer a date with no membership history", () => { expect(memberSinceDate(null, [], null, today)).toBeNull(); expect(calendarDateLabel(null)).toBe("Not recorded"); });
  it("clearing a correction returns to history", () => { expect(memberSinceDate("", [], "2021-03-04T09:00:00Z", today)).toBe("2021-03-04"); });
  it("formats a calendar date without a timezone shift", () => { expect(calendarDateLabel("2020-01-01")).toBe("1 Jan 2020"); });
});
