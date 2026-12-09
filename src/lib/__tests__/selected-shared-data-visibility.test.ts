// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const admin = '00000000-0000-0000-0000-0000000000a1';
const siteAdmin = '00000000-0000-0000-0000-0000000000a2';
const member = '00000000-0000-0000-0000-0000000000b1';
const outsider = '00000000-0000-0000-0000-0000000000b2';
const corporate = '00000000-0000-0000-0000-0000000000c1';
const tables = ['page_content','loyalty_config','bay_config','focus_drills','products','events','loyalty_multipliers','community_posts','loyalty_bonuses','quick_competitions','loyalty_earning_rules'];
const oldPolicies = ['Anyone can read page content','Config viewable by authenticated','Bay config viewable by everyone','focus_drills readable by signed-in','Products are viewable by everyone','Events are viewable by everyone','Multipliers viewable by authenticated','Community posts viewable by authenticated','Bonuses viewable by authenticated','qc public read','Earning rules viewable by authenticated'];
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE SCHEMA auth; CREATE TYPE public.app_role AS ENUM ('admin','site_admin','user','coach');
    GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.actor',true),'')::uuid $$;
    CREATE FUNCTION public.has_role(actor uuid, role public.app_role) RETURNS boolean LANGUAGE sql AS $$
      SELECT (actor='${admin}' AND role='admin') OR (actor='${siteAdmin}' AND role='site_admin') $$;
    CREATE TABLE profiles (id uuid PRIMARY KEY, user_id uuid);
    CREATE TABLE corporate_account_members (profile_id uuid, corporate_account_id uuid);
    CREATE TABLE coaching_focuses (id uuid PRIMARY KEY, active boolean);
    CREATE TABLE coaching_drills (id uuid PRIMARY KEY, active boolean);
    GRANT SELECT ON profiles,corporate_account_members,coaching_focuses,coaching_drills TO authenticated;
    INSERT INTO profiles VALUES ('${member}','${member}');
    INSERT INTO corporate_account_members VALUES ('${member}','${corporate}');
    CREATE TABLE page_content (label text, slug text);
    CREATE TABLE loyalty_config (label text, key text);
    CREATE TABLE bay_config (label text, city text, is_active boolean);
    CREATE TABLE focus_drills (label text, focus_id uuid, drill_id uuid);
    CREATE TABLE products (label text, city text, corporate_account_id uuid, in_stock boolean, item_type text);
    CREATE TABLE events (label text, is_active boolean);
    CREATE TABLE loyalty_multipliers (label text, is_active boolean);
    CREATE TABLE community_posts (label text, user_id uuid);
    CREATE TABLE loyalty_bonuses (label text, is_active boolean);
    CREATE TABLE quick_competitions (label text, status text);
    CREATE TABLE loyalty_earning_rules (label text, is_active boolean);
  `);
  for (const [index, table] of tables.entries()) {
    await db.exec(`GRANT SELECT,INSERT,UPDATE,DELETE ON ${table} TO authenticated; GRANT SELECT ON ${table} TO anon;
      ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;
      CREATE POLICY "${oldPolicies[index]}" ON ${table} FOR SELECT USING (true);
      CREATE POLICY "Existing admin management" ON ${table} FOR ALL TO authenticated
        USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));`);
  }
  for (const table of ['loyalty_config','loyalty_multipliers','loyalty_bonuses','loyalty_earning_rules','focus_drills','events','quick_competitions']) {
    await db.exec(`CREATE POLICY "Existing city staff management" ON ${table} FOR ALL TO authenticated
      USING (public.has_role(auth.uid(),'site_admin')) WITH CHECK (public.has_role(auth.uid(),'site_admin'));`);
  }
  for (const table of ['bay_config','products']) {
    await db.exec(`CREATE POLICY "Existing scoped staff read" ON ${table} FOR SELECT TO authenticated
      USING (public.has_role(auth.uid(),'site_admin') AND (city IS NULL OR city='Local'));`);
  }
  await db.exec(`
    INSERT INTO page_content VALUES ('published','about'),('internal','internal');
    INSERT INTO loyalty_config VALUES ('member setting','program_name'),('internal setting','private_setting');
    INSERT INTO bay_config VALUES ('active','Local',true),('inactive local','Local',false),('inactive other','Other',false);
    INSERT INTO coaching_focuses VALUES ('00000000-0000-0000-0000-000000000001',true),('00000000-0000-0000-0000-000000000002',false);
    INSERT INTO coaching_drills SELECT * FROM coaching_focuses;
    INSERT INTO focus_drills VALUES
      ('active','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001'),
      ('inactive focus','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001'),
      ('inactive drill','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002');
    INSERT INTO products VALUES ('public stock','Local',null,true,'product'),('public service','Local',null,false,'service'),
      ('unavailable local','Local',null,false,'product'),('unavailable other','Other',null,false,'product'),
      ('own corporate','Local','${corporate}',false,'service'),('other corporate','Other','00000000-0000-0000-0000-0000000000c2',true,'service');
    INSERT INTO events VALUES ('active',true),('inactive',false);
    INSERT INTO loyalty_multipliers VALUES ('active',true),('inactive',false);
    INSERT INTO loyalty_bonuses VALUES ('active',true),('inactive',false);
    INSERT INTO loyalty_earning_rules VALUES ('active',true),('inactive',false);
    INSERT INTO community_posts VALUES ('another member post','${outsider}'),('own post','${member}');
    INSERT INTO quick_competitions VALUES ('active','active'),('completed','completed'),('unpublished','draft');
  `);
  await db.exec(readFileSync('drizzle/migrations/0054_restrict_selected_shared_data_reads.sql','utf8').replace(/--> statement-breakpoint/g,''));
}, 30000);

afterAll(async () => db?.close());

async function visible(table: string, actor: string | null = member, role = 'authenticated') {
  if (!tables.includes(table)) throw new Error('Unknown fixture table');
  await db.exec(`SET test.actor='${actor ?? ''}'; SET ROLE ${role};`);
  try { return (await db.query<{label:string}>(`SELECT label FROM ${table} ORDER BY label`)).rows.map(r => r.label); }
  finally { await db.exec('RESET ROLE'); }
}

describe('selected shared-data access protections', () => {
  it('exposes published information pages but not internal pages', async () => {
    expect(await visible('page_content',null,'anon')).toEqual(['published']);
    expect(await visible('page_content',admin)).toEqual(['internal','published']);
  });
  it('restricts loyalty settings to member-facing keys and verified identities', async () => {
    expect(await visible('loyalty_config')).toEqual(['member setting']);
    expect(await visible('loyalty_config',null)).toEqual([]);
    expect(await visible('loyalty_config',siteAdmin)).toEqual(['internal setting','member setting']);
  });
  it('exposes active location settings, preserving assigned-city inactive access', async () => {
    expect(await visible('bay_config',null,'anon')).toEqual(['active']);
    expect(await visible('bay_config',siteAdmin)).toEqual(['active','inactive local']);
  });
  it('restricts drill links to active focuses and drills while retaining staff review', async () => {
    expect(await visible('focus_drills')).toEqual(['active']);
    expect(await visible('focus_drills',null)).toEqual([]);
    expect(await visible('focus_drills',siteAdmin)).toEqual(['active','inactive drill','inactive focus']);
  });
  it('keeps public catalogue and service prices while withholding unavailable and corporate stock', async () => {
    expect(await visible('products',null,'anon')).toEqual(['public service','public stock']);
    expect(await visible('products',outsider)).toEqual(['public service','public stock']);
  });
  it('exposes corporate prices only through the actual account membership', async () => {
    expect(await visible('products')).toEqual(['own corporate','public service','public stock']);
    expect(await visible('products',siteAdmin)).toEqual(['own corporate','public service','public stock','unavailable local']);
  });
  it('restricts public events to active ones while retaining global staff review', async () => {
    expect(await visible('events',null,'anon')).toEqual(['active']);
    expect(await visible('events',siteAdmin)).toEqual(['active','inactive']);
  });
  for (const table of ['loyalty_multipliers','loyalty_bonuses','loyalty_earning_rules']) {
    it(`exposes only active ${table} to verified members, retaining inactive staff review`, async () => {
      expect(await visible(table)).toEqual(['active']);
      expect(await visible(table,null,'anon')).toEqual([]);
      expect(await visible(table,null)).toEqual([]);
      expect(await visible(table,siteAdmin)).toEqual(['active','inactive']);
    });
  }
  it('preserves cross-author community sharing for existing members only', async () => {
    expect(await visible('community_posts')).toEqual(['another member post','own post']);
    expect(await visible('community_posts',outsider)).toEqual([]);
    expect(await visible('community_posts',null,'anon')).toEqual([]);
  });
  it('keeps live and completed competition pages public but hides unpublished ones', async () => {
    expect(await visible('quick_competitions',null,'anon')).toEqual(['active','completed']);
    expect(await visible('quick_competitions',siteAdmin)).toEqual(['active','completed','unpublished']);
  });
  it('preserves full master-admin review of each selected table', async () => {
    for (const table of tables) {
      const all = (await db.query<{count:number}>(`SELECT count(*)::int AS count FROM ${table}`)).rows[0]?.count;
      expect((await visible(table,admin)).length).toBe(all);
    }
  });
  it('does not give ordinary members catalogue or settings write access', async () => {
    await db.exec(`SET test.actor='${member}'; SET ROLE authenticated;`);
    try {
      expect((await db.query("UPDATE products SET label='tampered' RETURNING label")).rows).toEqual([]);
      expect((await db.query("UPDATE loyalty_config SET key='tampered' RETURNING key")).rows).toEqual([]);
    } finally { await db.exec('RESET ROLE'); }
  });
});
