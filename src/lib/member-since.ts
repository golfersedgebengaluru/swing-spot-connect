export function memberSinceDate(manual: string | null | undefined, memberships: readonly { starts_on: string; status: string }[], legacyPurchase: string | null | undefined, today: string): string | null {
  if (manual) return manual;
  const dates = memberships.filter(m => m.status !== "void" && m.starts_on <= today).map(m => m.starts_on);
  if (legacyPurchase && legacyPurchase.slice(0, 10) <= today) dates.push(legacyPurchase.slice(0, 10));
  return dates.sort()[0] ?? null;
}
export function calendarDateLabel(value?: string | null) {
  if (!value) return "Not recorded";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${value.slice(0, 10)}T00:00:00Z`));
}
