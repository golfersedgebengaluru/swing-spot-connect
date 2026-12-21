const scoreNumber = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 1,
  useGrouping: false,
});

/** Presentation only: never use rounded labels for scoring or ranking. */
export function formatLeagueScore(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const label = scoreNumber.format(value);
  return label === "-0" ? "0" : label;
}

export function formatLeagueSignedScore(value: number | null | undefined, zero = "0"): string {
  const label = formatLeagueScore(value);
  if (label === "—") return label;
  if (label === "0") return zero;
  return Number(label) > 0 ? `+${label}` : label;
}

export function formatLeagueVsPar(value: number | null | undefined): string {
  return formatLeagueSignedScore(value, "E");
}

/** Render saved automatic award details without rewriting completed awards. */
export function formatLeagueAwardDetail(type: string, value: number | null, detail: string | null): string | null {
  if (value == null || !Number.isFinite(value)) return detail;
  const score = formatLeagueScore(value);
  if (type === "best_round") return `Lowest net round: ${score}`;
  if (type === "most_improved") return `Improved by ${score} strokes`;
  if (type === "lowest_avg") return `Avg ${score} vs par`;
  return detail;
}