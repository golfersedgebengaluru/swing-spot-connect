// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

let db: PGlite;
const member = "00000000-0000-0000-0000-000000000011";

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role;
    CREATE TABLE public.email_preferences (user_id uuid PRIMARY KEY);
    CREATE TABLE public.invoices (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      invoice_type text NOT NULL DEFAULT 'invoice',
      status text NOT NULL DEFAULT 'issued',
      city text,
      customer_user_id uuid,
      payment_status text NOT NULL DEFAULT 'unpaid',
      amount_paid numeric NOT NULL DEFAULT 0
    );
  `);
  await db.exec(readFileSync("drizzle/migrations/0075_whatsapp_transactional_notifications.sql", "utf8"));
  await db.exec(readFileSync("drizzle/migrations/0076_lock_down_whatsapp_notification_log.sql", "utf8"));
}, 30000);

afterAll(async () => db?.close());
beforeEach(async () => {
  await db.exec("TRUNCATE public.whatsapp_notifications, public.invoices, public.email_preferences");
});

describe("WhatsApp invoice outbox", () => {
  it("queues an invoice once and each distinct payment amount once", async () => {
    const { rows } = await db.query<{ id: string }>(
      "INSERT INTO public.invoices(city, customer_user_id) VALUES ('Bengaluru', $1) RETURNING id",
      [member],
    );
    const id = rows[0].id;
    await db.query("UPDATE public.invoices SET amount_paid=500, payment_status='partial' WHERE id=$1", [id]);
    await db.query("UPDATE public.invoices SET amount_paid=500, payment_status='partial' WHERE id=$1", [id]);
    await db.query("UPDATE public.invoices SET amount_paid=1000, payment_status='paid' WHERE id=$1", [id]);

    const result = await db.query<{ dedupe_key: string; status: string }>(
      "SELECT dedupe_key, status FROM public.whatsapp_notifications ORDER BY dedupe_key",
    );
    expect(result.rows).toEqual([
      { dedupe_key: `invoice_payment_update:${id}:issued`, status: "pending" },
      { dedupe_key: `invoice_payment_update:${id}:paid:1000.00`, status: "pending" },
      { dedupe_key: `invoice_payment_update:${id}:partial:500.00`, status: "pending" },
    ]);
  });

  it("does not queue other cities, credit notes, or cancelled documents", async () => {
    await db.query(
      "INSERT INTO public.invoices(city, customer_user_id, invoice_type) VALUES ('Chennai', $1, 'invoice'), ('Bengaluru', $1, 'credit_note')",
      [member],
    );
    const { rows } = await db.query<{ id: string }>(
      "INSERT INTO public.invoices(city, customer_user_id, status) VALUES ('Bengaluru', $1, 'cancelled') RETURNING id",
      [member],
    );
    expect(rows).toHaveLength(1);
    const countResult = await db.query<{ count: number }>("SELECT count(*)::int AS count FROM public.whatsapp_notifications");
    expect(countResult.rows[0].count).toBe(0);
  });

  it("keeps WhatsApp consent off by default", async () => {
    await db.query("INSERT INTO public.email_preferences(user_id) VALUES ($1)", [member]);
    const result = await db.query<{ whatsapp_notifications: boolean; whatsapp_consent_at: string | null }>(
      "SELECT whatsapp_notifications, whatsapp_consent_at FROM public.email_preferences WHERE user_id=$1",
      [member],
    );
    expect(result.rows[0]).toEqual({ whatsapp_notifications: false, whatsapp_consent_at: null });
  });
});
