// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const owner = '00000000-0000-0000-0000-000000000001';
const stranger = '00000000-0000-0000-0000-000000000002';
const staff = '00000000-0000-0000-0000-000000000003';
const leagueAdmin = '00000000-0000-0000-0000-000000000004';
const tenant = '00000000-0000-0000-0000-000000000010';
const otherTenant = '00000000-0000-0000-0000-000000000011';
let db: PGlite;
let writesBefore: unknown[];

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE SCHEMA auth; CREATE SCHEMA storage;
    GRANT USAGE ON SCHEMA public, auth, storage TO anon, authenticated;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$
      SELECT nullif(current_setting('test.actor',true),'')::uuid $$;
    CREATE FUNCTION public.is_admin_or_site_admin(actor uuid) RETURNS boolean LANGUAGE sql AS $$
      SELECT actor = '${staff}'::uuid $$;
    CREATE FUNCTION storage.foldername(path text) RETURNS text[] LANGUAGE sql AS $$
      SELECT string_to_array(path,'/') $$;
    CREATE TABLE policy_versions(label text,slug text,published_at timestamptz);
    GRANT SELECT,INSERT,UPDATE,DELETE ON policy_versions TO authenticated;
    GRANT SELECT ON policy_versions TO anon;
    ALTER TABLE policy_versions ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "Anyone can read policy versions" ON policy_versions FOR SELECT USING (true);
    CREATE POLICY "Admins manage policy versions" ON policy_versions FOR ALL TO authenticated
      USING (is_admin_or_site_admin(auth.uid())) WITH CHECK (is_admin_or_site_admin(auth.uid()));
    INSERT INTO policy_versions VALUES
      ('terms','terms',now()-interval '1 day'),
      ('privacy old','privacy',now()-interval '2 days'),
      ('privacy current','privacy',now()-interval '1 day'),
      ('future','terms',now()+interval '1 day'),
      ('undated','privacy',null),('internal','internal',now()-interval '1 day');
    CREATE TABLE league_roles(user_id uuid,tenant_id uuid,role text);
    GRANT SELECT ON league_roles TO authenticated;
    ALTER TABLE league_roles ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "Own roles" ON league_roles FOR SELECT TO authenticated USING (user_id=auth.uid());
    INSERT INTO league_roles VALUES ('${leagueAdmin}','${tenant}','league_admin'),('${stranger}','${tenant}','player');
    CREATE TABLE storage.objects(bucket_id text,name text,owner_id text);
    GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects TO authenticated;
    GRANT SELECT ON storage.objects TO anon;
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "League assets publicly readable" ON storage.objects FOR SELECT USING (bucket_id='league-assets');
    CREATE POLICY "qc sponsor public read" ON storage.objects FOR SELECT USING (bucket_id='quick-comp-sponsors');
    CREATE POLICY "Existing upload" ON storage.objects FOR INSERT TO authenticated
      WITH CHECK (is_admin_or_site_admin(auth.uid()));
    CREATE POLICY "Existing update" ON storage.objects FOR UPDATE TO authenticated
      USING (is_admin_or_site_admin(auth.uid()));
    CREATE POLICY "Existing delete" ON storage.objects FOR DELETE TO authenticated
      USING (is_admin_or_site_admin(auth.uid()));
    INSERT INTO storage.objects VALUES
      ('league-assets','${tenant}/own.png','${owner}'),
      ('league-assets','${tenant}/legacy.png',null),
      ('league-assets','${otherTenant}/other.png','${stranger}'),
      ('quick-comp-sponsors','own.png','${owner}'),
      ('quick-comp-sponsors','legacy.png',null),
      ('unrelated','hidden.png','${owner}');
  `);
  writesBefore = (await db.query(`SELECT policyname,cmd,roles,qual,with_check FROM pg_policies
    WHERE cmd <> 'SELECT' ORDER BY schemaname,tablename,policyname`)).rows;
  await db.exec(readFileSync('src/test/reports/selected-policy-and-storage-access.sql','utf8'));
}, 30000);

afterAll(async () => db?.close());

async function read(actor: string | null, role: 'anon' | 'authenticated', table: 'policy_versions' | 'storage.objects') {
  await db.exec(`SET test.actor='${actor ?? ''}'; SET ROLE ${role};`);
  try {
    const column = table === 'policy_versions' ? 'label' : 'name';
    return (await db.query<{value:string}>(`SELECT ${column} AS value FROM ${table} ORDER BY ${column}`)).rows.map(r=>r.value);
  } finally { await db.exec('RESET ROLE'); }
}

describe('three selected policy and storage protections', () => {
  it('keeps published terms and privacy history readable before sign-in', async () => {
    expect(await read(null,'anon','policy_versions')).toEqual(['privacy current','privacy old','terms']);
  });
  it('hides future, undated and internal policies from members', async () => {
    expect(await read(owner,'authenticated','policy_versions')).toEqual(['privacy current','privacy old','terms']);
  });
  it('preserves staff review of unpublished policy versions', async () => {
    expect(await read(staff,'authenticated','policy_versions')).toEqual(['future','internal','privacy current','privacy old','terms','undated']);
  });
  it('blocks anonymous file enumeration in both public image buckets', async () => {
    expect(await read(null,'anon','storage.objects')).toEqual([]);
  });
  it('allows owners to read only their files in the selected buckets', async () => {
    expect(await read(owner,'authenticated','storage.objects')).toEqual([`${tenant}/own.png`,'own.png']);
  });
  it('does not let another member read someone else’s images or legacy images', async () => {
    expect(await read(stranger,'authenticated','storage.objects')).toEqual([`${otherTenant}/other.png`]);
  });
  it('allows league admins to read legacy and owned images only in their tenant', async () => {
    expect(await read(leagueAdmin,'authenticated','storage.objects')).toEqual([`${tenant}/legacy.png`,`${tenant}/own.png`]);
  });
  it('preserves existing platform staff access, including ownerless legacy images', async () => {
    expect(await read(staff,'authenticated','storage.objects')).toEqual([
      `${tenant}/legacy.png`,`${tenant}/own.png`,`${otherTenant}/other.png`,'legacy.png','own.png','hidden.png',
    ].filter(name=>name !== 'hidden.png').sort());
  });
  it('does not accept an authenticated role without a user identity', async () => {
    expect(await read(null,'authenticated','storage.objects')).toEqual([]);
  });
  it('leaves every existing write policy unchanged', async () => {
    expect((await db.query(`SELECT policyname,cmd,roles,qual,with_check FROM pg_policies
      WHERE cmd <> 'SELECT' ORDER BY schemaname,tablename,policyname`)).rows).toEqual(writesBefore);
  });
  it('does not grant members policy editing privileges', async () => {
    await db.exec(`SET test.actor='${owner}'; SET ROLE authenticated;`);
    try { expect((await db.query(`UPDATE policy_versions SET slug='internal' RETURNING label`)).rows).toEqual([]); }
    finally { await db.exec('RESET ROLE'); }
  });
});