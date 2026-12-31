import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ForgotPassword from "@/pages/ForgotPassword";

const mocks = vi.hoisted(() => ({ reset: vi.fn(), toast: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { resetPasswordForEmail: mocks.reset } } }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

function submit() {
  render(<MemoryRouter><ForgotPassword /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "Member@Example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
}

describe("password reset request", () => {
  it("uses authentication recovery with a normalized email and same-origin reset page", async () => {
    mocks.reset.mockResolvedValue({ error: null });
    submit();
    await waitFor(() => expect(mocks.reset).toHaveBeenCalledWith("member@example.com", {
      redirectTo: `${window.location.origin}/reset-password`,
    }));
    expect(await screen.findByRole("link", { name: "Back to sign in" })).toBeTruthy();
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it("does not report success on an authentication delivery error", async () => {
    mocks.reset.mockResolvedValue({ error: new Error("Email service unavailable") });
    submit();
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({
      title: "Couldn't send reset email", description: "Email service unavailable", variant: "destructive",
    })));
    expect(screen.getByRole("button", { name: "Send reset link" })).not.toBeDisabled();
    expect(screen.queryByText("Check your email")).toBeNull();
  });

  it("allows retry after a network failure", async () => {
    mocks.reset.mockRejectedValue(new Error("Network unavailable"));
    submit();
    await waitFor(() => expect(mocks.toast).toHaveBeenCalled());
    mocks.reset.mockResolvedValue({ error: null });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    await waitFor(() => expect(mocks.reset).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Check your email")).toBeTruthy();
  });
});