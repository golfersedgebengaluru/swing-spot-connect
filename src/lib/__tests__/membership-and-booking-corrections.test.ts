// @vitest-environment node
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import {beforeAll,beforeEach,afterAll,it,expect} from 'vitest';
const admin='00000000-0000-0000-0000-000000000001',staff='00000000-0000-0000-0000-000000000002',member='00000000-0000-0000-0000-000000000003',booking='00000000-0000-0000-0000-000000000004',child='00000000-0000-0000-0000-000000000005',bay='00000000-0000-0000-0000-000000000006';
let db:PGlite;
beforeAll(async()=>{
 db=new PGlite();await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;CREATE SCHEMA auth;CREATE SCHEMA storage;GRANT USAGE ON SCHEMA public,auth,storage TO authenticated,anon;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.actor',true),'')::uuid$$;
 CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$SELECT $1='${admin}' AND $2='admin'$$;
 CREATE FUNCTION is_admin_or_site_admin(uuid) RETURNS boolean LANGUAGE sql AS $$SELECT $1 IN('${admin}','${staff}')$$;
 CREATE FUNCTION has_city_access(uuid,text) RETURNS boolean LANGUAGE sql AS $$SELECT $1='${admin}' OR ($1='${staff}' AND $2='Bengaluru')$$;
 CREATE TABLE profiles(id uuid PRIMARY KEY,user_id uuid,preferred_city text,user_type text);
 GRANT SELECT ON profiles TO authenticated;ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;CREATE POLICY "Own profile" ON profiles FOR SELECT TO authenticated USING(user_id=auth.uid());
 CREATE TABLE products(id uuid,name text,membership_validity_months int,membership_hours numeric,price numeric);
 CREATE VIEW products_public AS SELECT id,name,membership_validity_months,membership_hours,price FROM products;
 CREATE TABLE bookings(id uuid PRIMARY KEY,user_id uuid,city text,bay_id uuid,status text,parent_booking_id uuid,start_time timestamptz,end_time timestamptz,updated_at timestamptz,duration_minutes int,invoice_id uuid,note text);
 CREATE TABLE bay_config(city text,timezone text);
 CREATE TABLE coaching_sessions(id uuid,booking_id uuid,session_date date,updated_at timestamptz);
 CREATE TABLE test_busy(bay_id uuid,start_time timestamptz,end_time timestamptz,kind text);
 CREATE FUNCTION bay_busy_ranges(text,timestamptz,timestamptz) RETURNS TABLE(bay_id uuid,start_time timestamptz,end_time timestamptz,kind text) LANGUAGE sql AS $$SELECT * FROM test_busy WHERE start_time<$3 AND end_time>$2$$;
 CREATE FUNCTION customer_report(_city text DEFAULT NULL,_preferred_city text DEFAULT NULL,_visited_city text DEFAULT NULL,_from date DEFAULT NULL,_to date DEFAULT NULL,_preset text DEFAULT 'all',_type text DEFAULT 'all',_search text DEFAULT '',_profile_id uuid DEFAULT NULL,_offset int DEFAULT 0,_limit int DEFAULT 50,_as_of timestamptz DEFAULT now(),_sort text DEFAULT NULL,_dir text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql AS $$BEGIN
 IF _type NOT IN ('all','pre-registered','registered','member') THEN RAISE EXCEPTION 'Invalid filter'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(id),'[]') FROM (SELECT id,user_type,user_type as customer_status FROM profiles) p WHERE (_type='all' OR customer_status=_type));
 -- CASE coalesce(user_type,'registered') WHEN 'birdie' THEN 'Birdie Member' WHEN 'coaching' THEN 'Coaching Member' WHEN 'non-registered' THEN 'Guest' WHEN 'member' THEN 'Member' WHEN 'guest' THEN 'Pre-registered' ELSE 'Registered' END
 END$$;
 CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql AS $$SELECT string_to_array($1,'/')$$;
 CREATE TABLE storage.objects(bucket_id text,name text);GRANT SELECT,INSERT ON storage.objects TO authenticated,anon;ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
 `);
 await db.exec(readFileSync('src/test/reports/membership-config-and-documents.sql','utf8'));
 await db.exec(readFileSync('src/test/reports/booking-date-correction.sql','utf8'));
 await db.exec(readFileSync('drizzle/migrations/0068_member_own_category_label.sql','utf8'));
},30000);
afterAll(async()=>db?.close());
beforeEach(async()=>{await db.exec(`RESET ROLE;SET test.actor='${admin}';TRUNCATE profiles,bookings,booking_date_changes,coaching_sessions,bay_config,test_busy,storage.objects;
 INSERT INTO profiles VALUES('${member}',NULL,'Bengaluru','founder');
 INSERT INTO bay_config VALUES('Bengaluru','Asia/Kolkata');
 INSERT INTO bookings VALUES('${booking}','${member}','Bengaluru','${bay}','confirmed',NULL,'2026-12-22 09:30Z','2026-12-22 11:30Z',now(),120,'${admin}','Paid original');
 INSERT INTO coaching_sessions VALUES('${booking}','${booking}','2026-12-22',now());
 INSERT INTO storage.objects VALUES('member-documents','${member}/file.pdf');`)});
async function correct(actor=admin,start='2026-12-21T09:30:00Z',expected='2026-12-22T09:30:00Z',reason='Wrong date selected'){return db.query('SELECT correct_booking_date($1,$2,$3,$4,$5,$6) result',[actor,booking,start,expected,'2026-12-22T11:30:00Z',reason])}
it('moves a two-hour booking to yesterday without changing duration, identity, invoice or note; one audit and training date',async()=>{
 await correct();expect((await db.query('SELECT start_time::text,end_time::text,duration_minutes,invoice_id,note,user_id FROM bookings')).rows[0]).toEqual({start_time:'2026-12-21 09:30:00+00',end_time:'2026-12-21 11:30:00+00',duration_minutes:120,invoice_id:admin,note:'Paid original',user_id:member});
 expect((await db.query('SELECT count(*)::int n FROM booking_date_changes')).rows[0]).toEqual({n:1});expect((await db.query('SELECT session_date::text d FROM coaching_sessions')).rows[0]).toEqual({d:'2026-12-21'});
});
it('moves linked participants together without adding another booking',async()=>{await db.exec(`INSERT INTO bookings SELECT '${child}',user_id,city,bay_id,status,id,start_time,end_time,updated_at,duration_minutes,invoice_id,note FROM bookings`);await correct();expect((await db.query("SELECT count(*)::int n FROM bookings WHERE start_time='2026-12-21 09:30Z'")).rows[0]).toEqual({n:2})});
it('allows assigned-city staff but denies ordinary members',async()=>{await expect(correct(member)).rejects.toThrow('Staff access');await correct(staff)});
it('denies staff outside their city',async()=>{await db.exec("UPDATE bookings SET city='Chennai'");await expect(correct(staff)).rejects.toThrow('Staff access')});
it('refuses stale dates and leaves audit empty on replay',async()=>{await correct();await expect(correct()).rejects.toThrow('Booking changed');expect((await db.query('SELECT count(*)::int n FROM booking_date_changes')).rows[0]).toEqual({n:1})});
for(const kind of ['hold','blockout','league'])it(`refuses a ${kind} conflict atomically`,async()=>{await db.exec(`INSERT INTO test_busy VALUES('${bay}','2026-12-21 10:00Z','2026-12-21 11:00Z','${kind}')`);await expect(correct()).rejects.toThrow('booked or blocked');expect((await db.query('SELECT count(*)::int n FROM booking_date_changes')).rows[0]).toEqual({n:0})});
it('refuses another booking but allows adjacent slots',async()=>{await db.exec(`INSERT INTO bookings SELECT '${child}',user_id,city,bay_id,status,NULL,'2026-12-21 10:00Z','2026-12-21 11:00Z',updated_at,60,invoice_id,note FROM bookings`);await expect(correct()).rejects.toThrow('booked or blocked');await db.exec("UPDATE bookings SET start_time='2026-12-21 11:30Z',end_time='2026-12-21 12:30Z' WHERE id='"+child+"'");await correct()});
for(const status of ['cancelled','completed','rejected'])it(`refuses ${status} booking correction`,async()=>{await db.exec(`UPDATE bookings SET status='${status}'`);await expect(correct()).rejects.toThrow('active primary')});
it('requires a correction reason',async()=>{await expect(correct(admin,undefined,undefined,' ')).rejects.toThrow('reason')});
it('no-op creates no audit',async()=>{await correct(admin,'2026-12-22T09:30:00Z');expect((await db.query('SELECT count(*)::int n FROM booking_date_changes')).rows[0]).toEqual({n:0})});
it('server-only correction cannot be called directly by members',async()=>{await db.exec('SET ROLE authenticated');await expect(correct()).rejects.toThrow('permission denied')});
it('seeds Founder without a universal product price or validity',async()=>{expect((await db.query("SELECT name FROM member_categories WHERE key='founder'")).rows[0]).toEqual({name:'Founder Member'});expect((await db.query('SELECT count(*)::int n FROM products')).rows[0]).toEqual({n:0})});
it('allows admin-configured category filtering',async()=>{expect((await db.query("SELECT customer_report(_type=>'category:founder') result")).rows[0]).toEqual({result:[member]});await expect(db.query("SELECT customer_report(_type=>'category:unknown')")).rejects.toThrow('Invalid filter')});
it('deactivated categories stay assigned but cannot be newly assigned',async()=>{await db.exec("UPDATE member_categories SET active=false WHERE key='founder';UPDATE profiles SET user_type='registered'");await expect(db.exec("UPDATE profiles SET user_type='founder'")).rejects.toThrow('active member category');await db.exec("UPDATE member_categories SET active=true WHERE key='founder'")});
it('admin may configure categories but site staff cannot',async()=>{await db.exec(`SET test.actor='${staff}';SET ROLE authenticated`);await expect(db.exec("INSERT INTO member_categories(key,name) VALUES('blocked','Blocked')")).rejects.toThrow();await db.exec(`RESET ROLE;SET test.actor='${admin}';SET ROLE authenticated`);await db.exec("INSERT INTO member_categories(key,name) VALUES('new-plan','New plan')")});
for(const actor of [member,staff,admin])it(`private documents scope actor ${actor}`,async()=>{await db.exec(`SET test.actor='${actor}';SET ROLE authenticated`);expect((await db.query('SELECT count(*)::int n FROM storage.objects')).rows[0]).toEqual({n:actor===member?0:1})});
it('staff cannot read another-city documents or upload there',async()=>{await db.exec("UPDATE profiles SET preferred_city='Chennai';UPDATE bookings SET city='Chennai'");await db.exec(`SET test.actor='${staff}';SET ROLE authenticated`);expect((await db.query('SELECT count(*)::int n FROM storage.objects')).rows[0]).toEqual({n:0});await expect(db.exec(`INSERT INTO storage.objects VALUES('member-documents','${member}/other.pdf')`)).rejects.toThrow()});
it('document access follows a proven booking in the staff city even if preferred city differs',async()=>{await db.exec("UPDATE profiles SET preferred_city='Chennai'");await db.exec(`SET test.actor='${staff}';SET ROLE authenticated`);expect((await db.query('SELECT count(*)::int n FROM storage.objects')).rows[0]).toEqual({n:1})});
it('anonymous users cannot read documents',async()=>{await db.exec("SET test.actor='';SET ROLE anon");expect((await db.query('SELECT count(*)::int n FROM storage.objects')).rows[0]).toEqual({n:0})});

it('members read only their own configured label, not other categories or configuration writes',async()=>{await db.exec(`UPDATE profiles SET user_id='${member}',user_type='founder';SET test.actor='${member}';SET ROLE authenticated`);expect((await db.query('SELECT key FROM member_categories')).rows).toEqual([{key:'founder'}]);await expect(db.exec("UPDATE member_categories SET name='Changed' WHERE key='founder' RETURNING key")).resolves.toBeDefined();expect((await db.query("SELECT name FROM member_categories WHERE key='founder'")).rows[0]).toEqual({name:'Founder Member'})});
