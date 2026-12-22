import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Dashboard from "@/pages/Dashboard";

const state = vi.hoisted(() => ({ hours: 9, cash: 100000, points: 710, rewards: false, bookings: [], error: null as Error | null }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "member", user_metadata: { full_name: "Hari" } } }) }));
vi.mock("@/hooks/useAdmin", () => ({ useAdmin: () => ({ hasAdminAccess: false, loading: false }) }));
vi.mock("@/hooks/useBookings", () => ({
  useUserHoursBalance: () => ({ data: { remaining: state.hours } }),
  useUserProfile: () => ({ data: {} }),
  useMyBookings: () => ({ data: state.bookings, error: state.error, refetch: vi.fn() }),
}));
vi.mock("@/hooks/usePoints", () => ({ useUserPoints: () => ({ data: state.points }) }));
vi.mock("@/hooks/useAdvanceAccount", () => ({ useAdvanceBalance: () => ({ data: state.cash }) }));
vi.mock("@/hooks/useCurrency", () => ({ useDefaultCurrency: () => ({ format: (n: number) => `₹${n.toLocaleString("en-IN")}` }) }));
vi.mock("@/hooks/usePageVisibility", () => ({ usePageVisibility: () => ({ data: {
  dashboard_reward_points_visible: state.rewards, dashboard_recent_visits_visible: false,
  dashboard_handicap_visible: false, dashboard_leaderboard_rank_visible: false,
  dashboard_hours_balance_visible: false, page_events_visible: false, page_shop_visible: false,
} }) }));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: [] }) }));
vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => null }));
vi.mock("@/components/layout/Footer", () => ({ Footer: () => null }));
vi.mock("@/components/EmailPreferencesCard", () => ({ EmailPreferencesCard: () => null }));

function openDashboard() {
  render(<MemoryRouter><Dashboard /></MemoryRouter>);
}

describe("member dashboard screen", () => {
  beforeEach(() => Object.assign(state, { hours: 9, cash: 100000, points: 710, rewards: false, bookings: [], error: null }));
  it("shows usable hours and cash, hides disabled rewards, and replaces Buy Hours", () => {
    openDashboard();
    expect(screen.getByText("Bay Hours")).toBeInTheDocument();
    expect(screen.getByText("₹1,00,000")).toBeInTheDocument();
    expect(screen.queryByText("Reward Points")).not.toBeInTheDocument();
    expect(screen.queryByText("Buy Hours")).not.toBeInTheDocument();
    expect(screen.getByText("Your Upcoming Bookings")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Book a bay$/ })).toHaveAttribute("href", "/bookings");
    expect(screen.getByRole("link", { name: /^View all$/ })).toHaveAttribute("href", "/my-bookings");
  });
  it("shows one empty wallet message instead of zero cards", () => {
    Object.assign(state, { hours: 0, cash: 0, points: 0, rewards: true });
    openDashboard();
    expect(screen.getByText("No wallet balance yet")).toBeInTheDocument();
    for (const label of ["Bay Hours", "Cash Balance", "Reward Points"]) expect(screen.queryByText(label)).not.toBeInTheDocument();
    expect(screen.getByText("No upcoming bookings")).toBeInTheDocument();
  });
  it("shows enabled positive rewards and keeps zero hours/cash hidden", () => {
    Object.assign(state, { hours: 0, cash: 0, rewards: true });
    openDashboard();
    const wallet = screen.getByRole("heading", { name: "Your Wallet" }).parentElement.parentElement;
    expect(within(wallet).getByText("Reward Points")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View rewards" })).toHaveAttribute("href", "/rewards");
    expect(screen.queryByText("Bay Hours")).not.toBeInTheDocument();
    expect(screen.queryByText("Cash Balance")).not.toBeInTheDocument();
  });
  it("shows booking failures rather than claiming no upcoming bookings", () => {
    state.error = new Error("Unavailable");
    openDashboard();
    expect(within(screen.getByRole("alert")).getByText("Could not load your upcoming bookings.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.queryByText("No upcoming bookings")).not.toBeInTheDocument();
  });
});