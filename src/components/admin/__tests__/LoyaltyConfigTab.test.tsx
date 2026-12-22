import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoyaltyConfigTab } from "../loyalty/LoyaltyConfigTab";

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  rows: [{ key: "is_program_active", value: "true", description: "Whether EDGE Rewards is active" }],
}));

vi.mock("@/hooks/useLoyalty", () => ({
  useLoyaltyConfig: () => ({
    isLoading: false,
    data: mocks.rows,
  }),
  useSaveLoyaltyConfig: () => ({ mutateAsync: mocks.save, isPending: false }),
}));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

describe("LoyaltyConfigTab Program Active", () => {
  beforeEach(() => {
    mocks.rows = [{ key: "is_program_active", value: "true", description: "Whether EDGE Rewards is active" }];
    mocks.save.mockReset();
    mocks.save.mockResolvedValue(undefined);
  });

  it("uses an on/off switch instead of a true/false text input and saves Off", async () => {
    render(<LoyaltyConfigTab />);

    const programSwitch = screen.getByRole("switch", { name: "Program Active" });
    expect(programSwitch).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("On")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("true")).not.toBeInTheDocument();

    fireEvent.click(programSwitch);
    expect(programSwitch).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("Off")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save Config" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith({
      key: "is_program_active",
      value: "false",
      description: "Whether EDGE Rewards is active",
    }));
  });

  it("shows Off for an inactive program and can switch it On", () => {
    mocks.rows = [{ key: "is_program_active", value: "false", description: "Whether EDGE Rewards is active" }];
    render(<LoyaltyConfigTab />);

    const programSwitch = screen.getByRole("switch", { name: "Program Active" });
    expect(programSwitch).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("Off")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("false")).not.toBeInTheDocument();

    fireEvent.click(programSwitch);
    expect(programSwitch).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("On")).toBeInTheDocument();
  });
});
