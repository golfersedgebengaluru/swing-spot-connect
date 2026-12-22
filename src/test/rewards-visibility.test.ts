import { describe, expect, it } from "vitest";
import { shouldShowLoyalty, shouldShowRewardNotification, shouldShowRewardPoints } from "@/lib/rewards-visibility";

describe("rewards visibility", () => {
  it("hides reward points while settings load and when the switch is off", () => {
    expect(shouldShowRewardPoints(undefined)).toBe(false);
    expect(shouldShowRewardPoints({ dashboard_reward_points_visible: false })).toBe(false);
  });

  it("shows reward points only when their switch is on", () => {
    expect(shouldShowRewardPoints({ dashboard_reward_points_visible: true })).toBe(true);
    expect(shouldShowRewardPoints({ dashboard_edge_rewards_visible: true })).toBe(false);
  });

  it("hides loyalty tiers and history while settings load and when EDGE Rewards is off", () => {
    expect(shouldShowLoyalty(undefined)).toBe(false);
    expect(shouldShowLoyalty({ dashboard_edge_rewards_visible: false })).toBe(false);
  });

  it("shows loyalty only when the EDGE Rewards dashboard switch is on", () => {
    expect(shouldShowLoyalty({ dashboard_edge_rewards_visible: true })).toBe(true);
    expect(shouldShowLoyalty({ dashboard_reward_points_visible: true })).toBe(false);
  });

  it("hides reward notifications without hiding booking notifications", () => {
    expect(shouldShowRewardNotification("reward", { dashboard_edge_rewards_visible: false })).toBe(false);
    expect(shouldShowRewardNotification("booking", { dashboard_edge_rewards_visible: false })).toBe(true);
    expect(shouldShowRewardNotification("reward", { dashboard_edge_rewards_visible: true })).toBe(true);
  });
});
