import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { matchesMemberFilter } from "@/lib/member-utils";

const read = (path: string) => readFileSync(resolve(process.cwd(), "src", path), "utf8");

describe("members consolidation", () => {
  const app = read("App.tsx");
  const admin = read("pages/Admin.tsx");
  const sidebar = read("components/admin/AdminSidebar.tsx");
  const users = read("components/admin/AdminAllUsersTab.tsx");
  const hoursManager = read("components/admin/MemberHoursManager.tsx");

  it("keeps one users destination and redirects legacy member URLs", () => {
    expect(sidebar).toContain('{ id: "allusers", label: "All Users"');
    expect(sidebar).toContain('{ id: "corporate", label: "Corporate Accounts"');
    expect(sidebar).not.toMatch(/id: "members"/);
    expect(app).toContain('<Navigate to="/admin?tab=allusers&filter=member" replace />');
    expect(admin).toContain('if (urlTab === "members")');
    expect(admin).toContain('next.set("filter", "member")');
  });

  it("keeps filtering URL-backed and uses member_hours existence", () => {
    expect(matchesMemberFilter("member", null, "hours-record")).toBe(true);
    expect(matchesMemberFilter("member", "registered-user", null)).toBe(false);
  });

  it("exposes one View Member while preserving existing actions", () => {
    expect(users).toContain("View Member");
    expect(users).not.toContain("View Profile");
    expect(users).toContain("StaffEditProfileDialog");
    for (const action of ["Edit Profile", "Allocate Points", "Points History", "Booking History", "Finance", "Manage Access", "Extended Hours", "Delete User"]) {
      expect(users).toContain(action);
    }
    expect(users).toContain('<HoursActionLabel mode="adjust" />');
    expect(users).toContain('<HoursActionLabel mode="history" />');
    expect(hoursManager).toContain("Adjust Hours");
    expect(hoursManager).toContain("Hours History");
  });
});

describe("Member360 contract", () => {
  const page = read("pages/Member360.tsx");

  it("uses dual-key identity, independent queries, and existing access scope", () => {
    expect(page).toContain("identityKeys(profile)");
    expect(page).toContain("useCustomerMemberships(keys, ready)");
    expect(page).toContain('["member360", "first-hours-purchase", keys');
    for (const section of ["bookings", "training", "leagues", "loyalty", "commerce"]) {
      expect(page).toContain(`["member360", "${section}", keys`);
    }
    expect(page).toContain('assignedCities.includes(profile.preferred_city)');
    expect(page).toContain('in("city", assignedCities)');
  });

  it("contains only supported signals and omits unsupported sections", () => {
    expect(page).toContain('values.push("Low hours")');
    expect(page).toContain('values.push("No upcoming booking")');
    expect(page).not.toContain("Renewal due");
    expect(page).not.toContain("Points expiring soon");
    expect(page).not.toMatch(/>Golf</);
    expect(page).not.toMatch(/>Handicap</);
    expect(page).not.toMatch(/>Simulator</);
  });

  it("uses a continuous mobile-first layout without nested section scrolling", () => {
    expect(page).not.toContain("<Tabs");
    expect(page).toContain('className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"');
    expect(page).not.toMatch(/overflow-[xy]-auto/);
  });
});