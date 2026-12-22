export type RewardVisibility = Record<string, boolean> | undefined;

export function shouldShowRewardPoints(visibility: RewardVisibility) {
  return visibility?.dashboard_reward_points_visible === true;
}

export function shouldShowLoyalty(visibility: RewardVisibility) {
  return visibility?.dashboard_edge_rewards_visible === true;
}
