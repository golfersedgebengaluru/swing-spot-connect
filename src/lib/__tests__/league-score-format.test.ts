import { describe, expect, it } from "vitest";
import { formatLeagueScore, formatLeagueSignedScore, formatLeagueVsPar, formatLeagueAwardDetail } from "../league-score-format";

describe("league score display precision", () => {
  it.each([
    [12.345, "12.3"], [-12.36, "-12.4"], [8, "8"], [8.1, "8.1"],
    [0.1 + 0.2, "0.3"], [99.99, "100"], [-0.04, "0"], [0, "0"],
  ])("formats %s with at most one decimal as %s", (value, label) => {
    expect(formatLeagueScore(value)).toBe(label);
  });
  it("keeps golf signs and even-par labels, including rounded zero", () => {
    expect(formatLeagueVsPar(3.456)).toBe("+3.5");
    expect(formatLeagueVsPar(-3.456)).toBe("-3.5");
    expect(formatLeagueVsPar(-0.04)).toBe("E");
    expect(formatLeagueSignedScore(0.04)).toBe("0");
    expect(formatLeagueSignedScore(3.456)).toBe("+3.5");
  });
  it.each([null, undefined, NaN, Infinity, -Infinity])("shows unavailable for %s", (value) => {
    expect(formatLeagueScore(value)).toBe("—");
    expect(formatLeagueVsPar(value)).toBe("—");
  });
  it("formats saved automatic award scores but preserves custom details", () => {
    expect(formatLeagueAwardDetail("lowest_avg", 1.234, "Avg 1.23 vs par")).toBe("Avg 1.2 vs par");
    expect(formatLeagueAwardDetail("best_round", 70.456, "old detail")).toBe("Lowest net round: 70.5");
    expect(formatLeagueAwardDetail("most_improved", 3.456, "old detail")).toBe("Improved by 3.5 strokes");
    expect(formatLeagueAwardDetail("custom", 3.456, "Version 1.23")).toBe("Version 1.23");
  });
});