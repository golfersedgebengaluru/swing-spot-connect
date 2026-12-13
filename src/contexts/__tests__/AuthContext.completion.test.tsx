import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AuthProvider } from "../AuthContext";

const mockGetSession = vi.fn();
const mockFrom = vi.fn();
const mockOnAuthStateChange = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
    functions: { invoke: vi.fn().mockResolvedValue({ data: {}, error: null }) },
    auth: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
      onAuthStateChange: (...args: unknown[]) => mockOnAuthStateChange(...args),
      signOut: vi.fn(),
    },
  },
}));

vi.mock("@/components/AppleProfileCompletionModal", () => ({
  AppleProfileCompletionModal: () => <div data-testid="apple-step" />,
}));
vi.mock("@/components/PhoneCompletionModal", () => ({
  PhoneCompletionModal: () => <div data-testid="phone-step" />,
}));
vi.mock("@/components/AgeConsentCompletionModal", () => ({
  AgeConsentCompletionModal: ({ onComplete }: { onComplete: () => void }) => <button data-testid="age-step" onClick={onComplete}>Complete age check</button>,
}));

function queryReturning(data: Record<string, unknown>) {
  return {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({ data, error: null }),
  };
}

describe("AuthContext completion ordering", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockOnAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    mockFrom.mockReturnValue(queryReturning({ phone: "+919999999999", display_name: "Test Member", email: "member@example.com" }));
  });

  it.each(["email", "google", "apple"])("reaches the age step after %s account details and mobile are complete", async (provider) => {
    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: `${provider}-user`, app_metadata: { provider }, identities: [{ provider }] } } },
      error: null,
    });
    render(<AuthProvider><div /></AuthProvider>);
    expect(await screen.findByTestId("age-step")).toBeTruthy();
    expect(screen.queryByTestId("phone-step")).toBeNull();
    expect(screen.queryByTestId("apple-step")).toBeNull();
  });

  it("does not stack the age step on the mobile step", async () => {
    mockFrom.mockReturnValue(queryReturning({ phone: "", display_name: "Test Member", email: "member@example.com" }));
    mockGetSession.mockResolvedValue({ data: { session: { user: { id: "phone-user", app_metadata: {}, identities: [] } } }, error: null });
    render(<AuthProvider><div /></AuthProvider>);
    expect(await screen.findByTestId("phone-step")).toBeTruthy();
    expect(screen.queryByTestId("age-step")).toBeNull();
  });

  it("does not stack mobile or age steps on Apple detail completion", async () => {
    mockFrom.mockReturnValue(queryReturning({ phone: "", display_name: "", email: "relay@privaterelay.appleid.com" }));
    mockGetSession.mockResolvedValue({ data: { session: { user: { id: "apple-user", app_metadata: { provider: "apple" }, identities: [{ provider: "apple" }] } } }, error: null });
    render(<AuthProvider><div /></AuthProvider>);
    expect(await screen.findByTestId("apple-step")).toBeTruthy();
    expect(screen.queryByTestId("phone-step")).toBeNull();
    expect(screen.queryByTestId("age-step")).toBeNull();
  });

  it.each(["SIGNED_IN", "TOKEN_REFRESHED", "USER_UPDATED"])("does not repeat completed checks on same-account %s events", async (event) => {
    const user = { id: "same-account", app_metadata: { provider: "email" }, identities: [] };
    mockGetSession.mockResolvedValue({ data: { session: { user } } });
    render(<AuthProvider><div /></AuthProvider>);
    fireEvent.click(await screen.findByTestId("age-step"));
    expect(screen.queryByTestId("age-step")).toBeNull();
    const checks = mockFrom.mock.calls.length;
    const callback = mockOnAuthStateChange.mock.calls[0]?.[0];
    await act(async () => { callback(event, { user: { ...user } }); });
    expect(screen.queryByTestId("age-step")).toBeNull();
    expect(mockFrom).toHaveBeenCalledTimes(checks);
  });

  it("requires a new check when switching accounts", async () => {
    mockGetSession.mockResolvedValue({ data: { session: { user: { id: "first", app_metadata: {}, identities: [] } } } });
    render(<AuthProvider><div /></AuthProvider>);
    fireEvent.click(await screen.findByTestId("age-step"));
    const callback = mockOnAuthStateChange.mock.calls[0]?.[0];
    await act(async () => { callback("SIGNED_IN", { user: { id: "second", app_metadata: {}, identities: [] } }); });
    await waitFor(() => expect(screen.getByTestId("age-step")).toBeTruthy());
  });

  it("requires a fresh check after signing out and back into the same account", async () => {
    const user = { id: "same-account", app_metadata: {}, identities: [] };
    mockGetSession.mockResolvedValue({ data: { session: { user } } });
    render(<AuthProvider><div /></AuthProvider>);
    fireEvent.click(await screen.findByTestId("age-step"));
    const callback = mockOnAuthStateChange.mock.calls[0]?.[0];
    await act(async () => { callback("SIGNED_OUT", null); });
    await act(async () => { callback("SIGNED_IN", { user }); });
    expect(await screen.findByTestId("age-step")).toBeTruthy();
  });
});
