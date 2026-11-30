// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { leagueEmailKey, leaguePaymentBreakdown, reserveEmailAttempt } from "../../../supabase/functions/_shared/league-email";
import { submitEmailAttempt } from "../../../supabase/functions/_shared/email-delivery";

const REG = "c198a5e5-5853-45f2-909d-d64675aae7c2";
let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE TABLE email_log(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), recipient_email text, template text, status text, created_at timestamptz DEFAULT now(), metadata jsonb, error_message text);
    CREATE TABLE leagues(id uuid PRIMARY KEY, name text);
    CREATE TABLE legacy_league_team_registrations(id uuid PRIMARY KEY, league_id uuid, team_name text, razorpay_payment_id text);
    CREATE TABLE legacy_league_team_invites(team_registration_id uuid, email text);
    INSERT INTO leagues VALUES ('${REG}', 'December');
    INSERT INTO legacy_league_team_registrations VALUES ('${REG}', '${REG}', 'Slicers', 'pay_original');
    INSERT INTO legacy_league_team_invites VALUES ('${REG}', 'invite@example.com');
    INSERT INTO email_log(recipient_email,template,status,metadata) VALUES
      ('admin@example.com','admin_league_registration','sent','{"data":{"payment_ref":"pay_original"}}'),
      ('admin@example.com','admin_league_registration','sent','{"data":{"payment_ref":"pay_original"}}'),
      ('invite@example.com','league_team_invite','sent','{"data":{"team_name":"Slicers","league_name":"December"}}');`);
  await db.exec(readFileSync("drizzle/migrations/0040_league_email_idempotency.sql", "utf8"));
}, 30000);
afterAll(async () => db?.close());

function claim(key: string | null) {
  return reserveEmailAttempt(key, async () => {
    try {
      const result = await db.query<{ id: string }>("INSERT INTO email_log(idempotency_key,status) VALUES ($1,'pending') RETURNING id", [key]);
      return { data: result.rows[0], error: null };
    } catch (e) {
      const error = e as { code: string; message: string };
      return { data: null, error };
    }
  }, async (sendKey) => {
    const result = await db.query<{ id: string; status: string; error_message: string | null }>("SELECT id,status,error_message FROM email_log WHERE idempotency_key=$1", [sendKey]);
    return { data: result.rows[0] ?? null, error: null };
  });
}

describe("league paid totals", () => {
  it("uses the saved ₹2,360 total and ₹360 GST, not a second tax charge", () => {
    expect(leaguePaymentBreakdown({ amount_paid: 2360, taxable_amount: 2000, gst_amount: 360, gst_mode: "exclusive" })).toEqual({ total: 2360, taxable: 2000, gst: 360 });
  });
  it("uses the same recorded breakdown for inclusive pricing", () => {
    expect(leaguePaymentBreakdown({ amount_paid: 2360, taxable_amount: 2000, gst_amount: 360, gst_mode: "inclusive" })).toEqual({ total: 2360, taxable: 2000, gst: 360 });
  });
  it("does not invent GST for missing or inconsistent tax records", () => {
    expect(leaguePaymentBreakdown({ amount_paid: 2360, gst_mode: "exclusive", gst_rate: 18 })).toEqual({ total: 2360, gst: null, taxable: null });
    expect(leaguePaymentBreakdown({ amount_paid: 2000, taxable_amount: 2000, gst_amount: 360 })).toEqual({ total: 2000, gst: null, taxable: null });
  });
  it("preserves recorded zero-rated and fully discounted amounts", () => {
    expect(leaguePaymentBreakdown({ amount_paid: 0, taxable_amount: 0, gst_amount: 0 })).toEqual({ total: 0, taxable: 0, gst: 0 });
  });
});

describe("durable league notification claims", () => {
  it("normalizes recipient identity and separates templates and registrations", () => {
    const key = leagueEmailKey(true, REG, "admin_league_registration", " Staff@Example.com ");
    expect(key).toBe(leagueEmailKey(true, REG, "admin_league_registration", "staff@example.com"));
    expect(key).not.toBe(leagueEmailKey(true, REG, "league_team_created", "staff@example.com"));
    expect(key).not.toBe(leagueEmailKey(true, "00000000-0000-0000-0000-000000000001", "admin_league_registration", "staff@example.com"));
  });
  it("does not change unrelated booking emails or accept browser event claims", () => {
    expect(leagueEmailKey(false, REG, "admin_league_registration", "a@example.com")).toBeNull();
    expect(leagueEmailKey(true, REG, "booking_confirmed", "a@example.com")).toBeNull();
    expect(leagueEmailKey(true, "bad", "league_team_created", "a@example.com")).toBeNull();
  });
  it("makes simultaneous browser, webhook and recovery requests send once, and replay sends nothing", async () => {
    const key = leagueEmailKey(true, REG, "league_team_created", "race@example.com");
    const send = vi.fn(async () => new Response(JSON.stringify({ id: "receipt" })));
    const deliver = async () => {
      const result = await claim(key);
      if (!result.claimed) return result;
      await submitEmailAttempt(send, async (status) => {
        await db.query("UPDATE email_log SET status=$1 WHERE id=$2", [status, result.id]);
      });
      return result;
    };
    const results = await Promise.all([deliver(), deliver(), deliver()]);
    expect(results.filter((r) => r.claimed)).toHaveLength(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect((await deliver()).claimed).toBe(false);
    expect(send).toHaveBeenCalledTimes(1);
  });
  it("protects already-sent captain/admin notices and invitations without deleting duplicate history", async () => {
    expect((await claim(leagueEmailKey(true, REG, "admin_league_registration", "admin@example.com"))).claimed).toBe(false);
    expect((await claim(leagueEmailKey(true, REG, "league_team_invite", "invite@example.com"))).claimed).toBe(false);
    expect((await db.query<{ n: number }>("SELECT count(*)::int AS n FROM email_log WHERE recipient_email='admin@example.com'")).rows[0].n).toBe(2);
  });
  it("does not automatically retry a failed submission or a pending claim after logging outage", async () => {
    const key = leagueEmailKey(true, REG, "league_team_created", "failed@example.com");
    const first = await claim(key);
    if (!first.claimed) throw new Error("Expected initial claim");
    expect((await claim(key)).claimed).toBe(false);
    await db.query("UPDATE email_log SET status='failed',error_message='provider rejected' WHERE id=$1", [first.id]);
    expect(await claim(key)).toEqual({ claimed: false, status: "failed", error: "provider rejected" });
  });
  it("fails closed on a database error before contacting the provider", async () => {
    await expect(reserveEmailAttempt("key", async () => ({ data: null, error: { code: "42501", message: "denied" } }), vi.fn())).rejects.toThrow("Unable to record email attempt");
  });
});