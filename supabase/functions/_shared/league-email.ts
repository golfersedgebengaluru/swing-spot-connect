/** Paid totals already include any GST, regardless of the league's price mode. */
export function leaguePaymentBreakdown(data: Record<string, unknown>) {
  const amount = (value: unknown): number | null => {
    if (value === null || value === undefined || value === "") return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  const total = amount(data.amount_paid);
  const gst = amount(data.gst_amount);
  const taxable = amount(data.taxable_amount);
  const consistent = total !== null && gst !== null && taxable !== null &&
    Math.abs(total - gst - taxable) < 0.011;
  return { total, gst: consistent ? gst : null, taxable: consistent ? taxable : null };
}

export function leaguePaidAmount(data: Record<string, unknown>): string {
  const { total, gst } = leaguePaymentBreakdown(data);
  if (total === null) return "";
  const currency = typeof data.currency === "string" && /^[A-Z]{3}$/.test(data.currency) ? data.currency : "INR";
  const money = (n: number) => `${currency} ${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return `${money(total)}${gst !== null && gst > 0 ? ` (includes ${money(gst)} GST)` : ""}`;
}

const registrationTemplates = new Set([
  "league_team_created", "league_team_invite", "admin_league_registration", "league_managed_team_welcome",
]);

/** Only trusted server calls may reserve a notification for a registration. */
export function leagueEmailKey(isService: boolean, registrationId: unknown, template: string, recipient: string): string | null {
  if (!isService || !registrationTemplates.has(template) || typeof registrationId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(registrationId)) return null;
  return `league-registration:${registrationId.toLowerCase()}:${template}:${recipient.trim().toLowerCase()}`;
}

type Attempt = { id: string; status?: string; error_message?: string | null };
type ClaimResult = { data: Attempt | null; error: { code?: string; message: string } | null };

/** The unique database insert, not a preceding lookup, arbitrates concurrent senders. */
export async function reserveEmailAttempt(
  key: string | null,
  insert: () => PromiseLike<ClaimResult>,
  existing: (key: string) => PromiseLike<ClaimResult>,
): Promise<{ claimed: true; id: string } | { claimed: false; status: string; error?: string }> {
  const result = await insert();
  if (result.error?.code === "23505" && key) {
    const previous = await existing(key);
    if (previous.error || !previous.data) throw new Error("Unable to read earlier email attempt");
    const status = previous.data.status ?? "pending";
    return { claimed: false, status, ...(status === "failed" ? { error: previous.data.error_message || "Earlier email attempt failed; not automatically resent" } : {}) };
  }
  if (result.error || !result.data?.id) throw new Error("Unable to record email attempt");
  return { claimed: true, id: result.data.id };
}