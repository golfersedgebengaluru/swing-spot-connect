// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const bayId = "00000000-0000-0000-0000-000000000001";
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE TYPE public.app_role AS ENUM ('admin', 'site_admin', 'user', 'coach');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULL::uuid $$;
    CREATE FUNCTION public.has_role(uuid, public.app_role) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
    CREATE FUNCTION public.has_city_access(uuid, text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.has_city_access(uuid, text) TO authenticated;

    CREATE TABLE public.bays (id uuid PRIMARY KEY, city text NOT NULL);
    CREATE TABLE public.bay_config (city text PRIMARY KEY, timezone text NOT NULL DEFAULT 'Asia/Kolkata');
    CREATE TABLE public.bay_peak_hours (
      id serial PRIMARY KEY,
      bay_id uuid NOT NULL,
      day_of_week integer,
      peak_start time NOT NULL,
      peak_end time NOT NULL,
      sort_order integer NOT NULL DEFAULT 0
    );
    INSERT INTO public.bays(id, city) VALUES ('${bayId}', 'Bengaluru');
    INSERT INTO public.bay_config(city, timezone) VALUES ('Bengaluru', 'Asia/Kolkata');
  `);
  await db.exec(readFileSync("drizzle/migrations/0072_weekend_rate_rules.sql", "utf8").replace(/--> statement-breakpoint/g, ""));
}, 30000);

afterAll(async () => db?.close());

beforeEach(async () => {
  await db.exec(`
    TRUNCATE public.city_weekend_rate_dates, public.bay_peak_hours;
    UPDATE public.bay_config SET weekend_rate_peak_enabled = false WHERE city = 'Bengaluru';
  `);
});

async function dayType(startTime: string): Promise<string> {
  const result = await db.query<{ booking_rate_day_type: string }>(
    "SELECT public.booking_rate_day_type($1, $2) AS booking_rate_day_type",
    [bayId, startTime],
  );
  return result.rows[0].booking_rate_day_type;
}

describe("booking weekend-rate rules", () => {
  it("uses weekday and weekend rates by the city's calendar date", async () => {
    expect(await dayType("2026-12-01T04:30:00Z")).toBe("weekday"); // Tuesday 10:00 IST
    expect(await dayType("2026-12-05T04:30:00Z")).toBe("weekend"); // Saturday 10:00 IST
  });

  it("derives the date in the city timezone rather than UTC", async () => {
    expect(await dayType("2026-12-04T19:00:00Z")).toBe("weekend"); // Saturday 00:30 IST
  });

  it("uses weekend rates all day on a configured specific date", async () => {
    await db.exec("INSERT INTO public.city_weekend_rate_dates(city, override_date) VALUES ('Bengaluru', '2026-12-02')");
    expect(await dayType("2026-12-02T04:30:00Z")).toBe("weekend");
    expect(await dayType("2026-12-09T04:30:00Z")).toBe("weekday");
  });

  it("applies weekend rates to weekday peak starts only when enabled", async () => {
    await db.exec("INSERT INTO public.bay_peak_hours(bay_id, day_of_week, peak_start, peak_end) VALUES ('" + bayId + "', NULL, '17:00', '21:00')");
    expect(await dayType("2026-12-01T13:30:00Z")).toBe("weekday"); // Tuesday 19:00 IST, switch off

    await db.exec("UPDATE public.bay_config SET weekend_rate_peak_enabled = true WHERE city = 'Bengaluru'");
    expect(await dayType("2026-12-01T13:30:00Z")).toBe("weekend");
    expect(await dayType("2026-12-01T04:30:00Z")).toBe("weekday"); // Tuesday 10:00 IST
  });

  it("uses day-specific peak windows instead of default windows", async () => {
    await db.exec(`
      INSERT INTO public.bay_peak_hours(bay_id, day_of_week, peak_start, peak_end) VALUES
        ('${bayId}', NULL, '17:00', '21:00'),
        ('${bayId}', 3, '09:00', '11:00');
      UPDATE public.bay_config SET weekend_rate_peak_enabled = true WHERE city = 'Bengaluru';
    `);
    expect(await dayType("2026-12-02T04:30:00Z")).toBe("weekend"); // Wednesday 10:00 IST
    expect(await dayType("2026-12-02T13:30:00Z")).toBe("weekday"); // Wednesday 19:00 IST
  });
});
