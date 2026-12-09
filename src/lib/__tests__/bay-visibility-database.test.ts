// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const admin = "00000000-0000-0000-0000-0000000000a1";
const siteAdmin = "00000000-0000-0000-0000-0000000000a2";
const member = "00000000-0000-0000-0000-0000000000b1";
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE SCHEMA auth;
    GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
    CREATE TYPE public.app_role AS ENUM ('admin', 'site_admin', 'user', 'coach');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$
      SELECT nullif(current_setting('test.actor', true), '')::uuid
    $$;
    CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
    RETURNS boolean LANGUAGE sql STABLE AS $$
      SELECT (_user_id = '${admin}'::uuid AND _role = 'admin')
        OR (_user_id = '${siteAdmin}'::uuid AND _role = 'site_admin')
    $$;
    CREATE FUNCTION public.has_city_access(_user_id uuid, _city text)
    RETURNS boolean LANGUAGE sql STABLE AS $$
      SELECT _user_id = '${siteAdmin}'::uuid AND _city = 'Gurugram'
    $$;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.has_city_access(uuid, text) TO authenticated;

    CREATE TABLE public.bays (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      city text NOT NULL,
      name text NOT NULL,
      is_active boolean NOT NULL DEFAULT true
    );
    GRANT SELECT (id, city, name, is_active) ON public.bays TO anon, authenticated;
    ALTER TABLE public.bays ENABLE ROW LEVEL SECURITY;

    CREATE POLICY "Admins can manage bays" ON public.bays
      FOR ALL TO authenticated
      USING (public.has_role(auth.uid(), 'admin'))
      WITH CHECK (public.has_role(auth.uid(), 'admin'));
    CREATE POLICY "Site admins can view city bays" ON public.bays
      FOR SELECT TO authenticated
      USING (public.has_role(auth.uid(), 'site_admin') AND public.has_city_access(auth.uid(), city));
    CREATE POLICY "Bays viewable by everyone" ON public.bays
      FOR SELECT USING (true);

    INSERT INTO public.bays(city, name, is_active) VALUES
      ('Gurugram', 'Active bay', true),
      ('Gurugram', 'Inactive local bay', false),
      ('Chennai', 'Inactive other-city bay', false);
  `);
  await db.exec(
    readFileSync("drizzle/migrations/0053_restrict_public_bays_to_active.sql", "utf8")
      .replace(/--> statement-breakpoint/g, ""),
  );
}, 30000);

afterAll(async () => db?.close());

async function visibleBayNames(actor: string | null, role: "anon" | "authenticated") {
  await db.exec(`SET test.actor='${actor ?? ""}'; SET ROLE ${role};`);
  try {
    const result = await db.query<{ name: string }>("SELECT name FROM public.bays ORDER BY name");
    return result.rows.map((row) => row.name);
  } finally {
    await db.exec("RESET ROLE");
  }
}

describe("public bay visibility", () => {
  it("lets anonymous visitors see active bays but not inactive bays", async () => {
    expect(await visibleBayNames(null, "anon")).toEqual(["Active bay"]);
  });

  it("does not expose inactive bays to ordinary signed-in members", async () => {
    expect(await visibleBayNames(member, "authenticated")).toEqual(["Active bay"]);
  });

  it("preserves master-admin access to every active and inactive bay", async () => {
    expect(await visibleBayNames(admin, "authenticated")).toEqual([
      "Active bay",
      "Inactive local bay",
      "Inactive other-city bay",
    ]);
  });

  it("preserves city-admin access to inactive bays only in their assigned city", async () => {
    expect(await visibleBayNames(siteAdmin, "authenticated")).toEqual([
      "Active bay",
      "Inactive local bay",
    ]);
  });
});
