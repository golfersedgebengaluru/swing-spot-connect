import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import LeagueScreen from "@/pages/LeagueScreen";

const META = {
  league: { id: "lg1", name: "GE Nationals 2026", status: "active" },
  branding: {
    logo_url: "https://cdn.example.com/league.png",
    sponsor_name: "Acme",
    sponsor_logo_url: "https://cdn.example.com/sponsor.png",
    sponsor_url: "https://acme.test",
  },
  cities: [
    { id: "c1", league_id: "lg1", tenant_id: "t1", name: "Bengaluru", display_order: 1, created_at: "", updated_at: "" },
    { id: "c2", league_id: "lg1", tenant_id: "t1", name: "Vizag", display_order: 2, created_at: "", updated_at: "" },
  ],
};

const LEADERBOARD = {
  entries: [
    { rank: 1, type: "individual", id: "p1", name: "Alice", total_gross: 72, total_net: 70, final_score: 70, total_par: 72, net_vs_par: -2, final_vs_par: -2, rounds_played: 1, breakdown: [] },
  ],
  round: null,
  filter: "all",
  scope: "national",
  handicap_active: true,
};

const TEAM_LEADERBOARD = {
  entries: [
    { rank: 5, type: "individual", id: "p1", name: "Solo Sam", total_gross: 80, total_net: 78, final_score: 78, total_par: 72, net_vs_par: 6, final_vs_par: 6, rounds_played: 1, breakdown: [] },
    { rank: 1, type: "team", id: "t1", name: "Eagles", total_gross: 140, total_net: 136, final_score: 126, total_par: 144, net_vs_par: -8, final_vs_par: -18, rounds_played: 2, breakdown: [], members: [
      { player_id: "m1", name: "Alice Kumar", net_score: 68 },
      { player_id: "m2", name: "Rohit Shah", net_score: 70 },
    ] },
    { rank: 2, type: "team", id: "t2", name: "Hawks", total_gross: 145, total_net: 142, final_score: 131, total_par: 144, net_vs_par: -2, final_vs_par: -13, rounds_played: 2, breakdown: [], members: [
      { player_id: "m3", name: "Priya N", net_score: 71 },
    ] },
  ],
  round: null,
  filter: "all",
  scope: "national",
  handicap_active: true,
};

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation(async (url: string) => {
    if (url.includes("/screen-leaderboard")) {
      return new Response(JSON.stringify(LEADERBOARD), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (url.includes("/screen")) {
      return new Response(JSON.stringify(META), { status: 200, headers: { "content-type": "application/json" } });
    }
    return new Response("{}", { status: 404 });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderAt(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/leagues/:id/screen" element={<LeagueScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("LeagueScreen (public bay screen)", () => {
  it("renders league name, logos and city pills", async () => {
    renderAt("/leagues/lg1/screen");
    await waitFor(() => expect(screen.getByText("GE Nationals 2026")).toBeInTheDocument());
    expect(screen.getByAltText("League logo")).toHaveAttribute("src", META.branding.logo_url);
    expect(screen.getByAltText("Acme")).toHaveAttribute("src", META.branding.sponsor_logo_url);
    expect(screen.getByText("All Locations")).toBeInTheDocument();
    expect(screen.getByText("Bengaluru")).toBeInTheDocument();
    expect(screen.getByText("Vizag")).toBeInTheDocument();
  });

  it("shows the empty state when only individual entries exist (teams-only screen)", async () => {
    renderAt("/leagues/lg1/screen");
    await waitFor(() => expect(screen.getByText("No teams registered yet.")).toBeInTheDocument());
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
  });

  it("defaults to national scope (no city query param)", async () => {
    renderAt("/leagues/lg1/screen");
    await waitFor(() => {
      const lbCall = fetchMock.mock.calls.find((c) => String(c[0]).includes("/screen-leaderboard"));
      expect(lbCall).toBeTruthy();
      expect(String(lbCall![0])).not.toContain("league_city_id");
    });
  });

  it("clicking a city pill triggers a city-scoped fetch and updates URL", async () => {
    renderAt("/leagues/lg1/screen");
    await waitFor(() => screen.getByText("Bengaluru"));
    fireEvent.click(screen.getByText("Bengaluru"));
    await waitFor(() => {
      const cityCall = fetchMock.mock.calls.find((c) => String(c[0]).includes("league_city_id=c1"));
      expect(cityCall).toBeTruthy();
    });
  });
});

describe("LeagueScreen teams-only view", () => {
  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes("/screen-leaderboard")) {
        return new Response(JSON.stringify(TEAM_LEADERBOARD), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.includes("/screen")) {
        return new Response(JSON.stringify(META), { status: 200, headers: { "content-type": "application/json" } });
      }
      return new Response("{}", { status: 404 });
    });
  });

  it("shows teams only — individuals and member breakdowns are never listed", async () => {
    renderAt("/leagues/lg1/screen");
    await waitFor(() => expect(screen.getAllByText("Eagles").length).toBeGreaterThan(0));
    expect(screen.getAllByText("Hawks").length).toBeGreaterThan(0);
    expect(screen.queryByText("Solo Sam")).not.toBeInTheDocument();
    expect(screen.queryByText("Alice Kumar")).not.toBeInTheDocument();
  });

  it("rounds round and cumulative labels without rounding the ranking inputs", async () => {
    const rounds = [1, 2].map((round_number) => ({
      round_number, name: `Round ${round_number}`, start_date: "2020-01-01",
      end_date: "2020-01-02", closed_at: "2020-01-03",
    }));
    const entries = [
      { ...TEAM_LEADERBOARD.entries[1], id: "worse", name: "Alpha", breakdown: [
        { round: 1, net_vs_par: 1.24 }, { round: 2, net_vs_par: 0.1 + 0.2 },
      ] },
      { ...TEAM_LEADERBOARD.entries[1], id: "better", name: "Zulu", breakdown: [
        { round: 1, net_vs_par: 1.21 }, { round: 2, net_vs_par: 0.3 },
      ] },
    ];
    fetchMock.mockImplementation(async (url: string) => new Response(JSON.stringify(
      url.includes("/screen-leaderboard") ? { ...TEAM_LEADERBOARD, entries } : { ...META, rounds },
    ), { status: 200, headers: { "content-type": "application/json" } }));
    renderAt("/leagues/lg1/screen");
    await waitFor(() => expect(screen.getByText("Zulu")).toBeInTheDocument());
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("Zulu");
    expect(rows[1]).toHaveTextContent("Alpha");
    for (const row of rows) {
      expect(row).toHaveTextContent("+1.2");
      expect(row).toHaveTextContent("+0.3");
      expect(row).toHaveTextContent("+1.5");
      expect(row.textContent).not.toMatch(/\d+\.\d{2,}/);
    }
    expect(entries[0].breakdown[0].net_vs_par).toBe(1.24);
  });
});

