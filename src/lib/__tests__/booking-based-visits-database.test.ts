// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeEach, afterEach, describe, it, expect } from 'vitest';
const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
let db: PGlite;
beforeEach(async () => {
 db = new PGlite();
 await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role; CREATE SCHEMA auth;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.user_id',true),'')::uuid $$;
 CREATE TABLE user_roles(user_id uuid,role text); INSERT INTO user_roles VALUES('${id(1)}','admin'),('${id(2)}','site_admin');
 CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT EXISTS(SELECT 1 FROM user_roles WHERE user_id=$1 AND role=$2) $$;
 CREATE FUNCTION has_city_access(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT has_role($1,'admin') OR ($1='${id(2)}' AND $2='Chennai') $$;
 CREATE TABLE profiles(id uuid PRIMARY KEY,user_id uuid,preferred_city text);
 INSERT INTO profiles VALUES('${id(3)}','${id(4)}','Chennai'),('${id(5)}',null,'Bengaluru');
 CREATE TABLE bays(id uuid PRIMARY KEY,city text,coaching_hours numeric,member_hours_rate numeric,member_hours_enabled boolean);
 INSERT INTO bays VALUES('${id(6)}','Chennai',2,1,true),('${id(7)}','Bengaluru',2,1,true);
 CREATE TABLE bay_config(city text,timezone text); INSERT INTO bay_config VALUES('Chennai','Asia/Kolkata'),('Bengaluru','Asia/Kolkata');
 CREATE TABLE bookings(id uuid PRIMARY KEY,user_id uuid,city text,start_time timestamptz,status text,billing_status text,invoice_id uuid,bay_id uuid,duration_minutes numeric,session_type text);
 INSERT INTO bookings VALUES('${id(8)}','${id(4)}','Chennai','2026-05-15 05:00Z','confirmed','immediate',null,'${id(6)}',120,'practice');
 CREATE TABLE hours_transactions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,type text,hours numeric,reason text,note text,created_by uuid,created_at timestamptz DEFAULT now(),booking_id uuid,service_date date);
 INSERT INTO hours_transactions(id,user_id,type,hours,note,service_date) VALUES('${id(9)}','${id(3)}','deduction',2,'15/05/2026','2026-05-15');
 CREATE TABLE member_hours(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid UNIQUE,hours_purchased numeric,hours_used numeric);
 INSERT INTO member_hours(user_id,hours_purchased,hours_used) VALUES('${id(4)}',30,10);
 CREATE TABLE revenue_transactions(booking_id uuid,status text,amount numeric);
 SET request.user_id='${id(1)}';`);
 await db.exec(readFileSync('src/test/reports/booking-based-visits.sql','utf8'));
}, 30000);
afterEach(async () => { await db.close(); });
const adjust = (action='correction_debit', hours=2, request=20, city='Chennai') => db.query(`SELECT admin_adjust_member_hours('${id(3)}','${city}','${action}',${hours},'Correction','Verified correction','${id(request)}')`);
const link = () => db.query(`SELECT admin_link_hours_booking('${id(9)}','${id(8)}')`);
const balance = async () => (await db.query('SELECT hours_purchased, hours_used FROM member_hours')).rows[0];
describe('booking-based visits', () => {
 it('counts a confirmed hours/Birdie session even without invoice or money evidence', async () => {
  expect((await db.query(`SELECT customer_report_visit('confirmed','2026-05-15Z','immediate',null,false,'2026-12-13Z') counted`)).rows[0]).toEqual({counted:true});
 });
 it('excludes cancelled, rejected, pending and future bookings', async () => {
  expect((await db.query<{counted:boolean}>(`SELECT customer_report_visit(s,'2026-05-15Z','invoiced',null,true,'2026-12-13Z') counted FROM unnest(array['cancelled','rejected','pending']) s UNION ALL SELECT customer_report_visit('confirmed','2027-01-01Z','deferred',null,true,'2026-12-13Z')`)).rows.map(r=>r.counted)).toEqual([false,false,false,false]);
 });
 it('links historical profile-key deductions to auth-key bookings without a second charge', async () => {
  await link(); await link(); expect(await balance()).toEqual({hours_purchased:'30',hours_used:'10'});
  expect((await db.query('SELECT booking_id,booking_linked_by,booking_linked_at IS NOT NULL audited FROM hours_transactions')).rows[0]).toEqual({booking_id:id(8),booking_linked_by:id(1),audited:true});
 });
 it('does not invent visits from unlinked bulk deductions', async () => {
  await db.exec(`UPDATE hours_transactions SET hours=10,service_date=null WHERE id='${id(9)}'`);
  await expect(link()).rejects.toThrow('Hours or service date'); expect(await balance()).toEqual({hours_purchased:'30',hours_used:'10'});
 });
 it('rejects wrong customers and ambiguous ownership', async () => {
  await db.exec(`UPDATE bookings SET user_id='${id(5)}'`); await expect(link()).rejects.toThrow('one customer');
 });
 it('rejects a service-date mismatch', async () => {
  await db.exec(`UPDATE hours_transactions SET service_date='2026-05-16'`); await expect(link()).rejects.toThrow('service date');
 });
 it('rejects linking an already paid booking', async () => {
  await db.exec(`INSERT INTO revenue_transactions VALUES('${id(8)}','confirmed',1200)`); await expect(link()).rejects.toThrow('without a money payment');
 });
 it('rejects a second deduction for one booking', async () => {
  await db.exec(`INSERT INTO hours_transactions(user_id,type,hours,booking_id) VALUES('${id(4)}','deduction',2,'${id(8)}')`); await expect(link()).rejects.toThrow('already has hours history');
 });
 it('protects city-scoped links and denies ordinary members', async () => {
  await db.exec(`SET request.user_id='${id(2)}'; UPDATE bookings SET city='Bengaluru'`); await expect(link()).rejects.toThrow('location access');
  await db.exec(`SET request.user_id='${id(4)}'`); await expect(link()).rejects.toThrow('Administrator access');
 });
 it('new session deductions require a booking link', async () => {
  await expect(db.exec(`INSERT INTO hours_transactions(user_id,type,hours) VALUES('${id(4)}','deduction',1)`)).rejects.toThrow('Manual Booking');
 });
 it('removes correction hours atomically without recording a session', async () => {
  await adjust(); expect(await balance()).toEqual({hours_purchased:'30',hours_used:'12'});
  expect((await db.query(`SELECT type,hours,booking_id FROM hours_transactions WHERE id='${id(20)}'`)).rows[0]).toEqual({type:'adjustment',hours:'-2',booking_id:null});
 });
 it('a replay does not remove hours twice', async () => {
  await adjust(); await adjust(); expect(await balance()).toEqual({hours_purchased:'30',hours_used:'12'});
 });
 it('rejects zero, negative and insufficient adjustment hours', async () => {
  await expect(adjust('correction_debit',0)).rejects.toThrow('Positive hours');
  await expect(adjust('correction_debit',-2)).rejects.toThrow('Positive hours');
  await expect(adjust('correction_debit',21)).rejects.toThrow('Insufficient');
  expect(await balance()).toEqual({hours_purchased:'30',hours_used:'10'});
 });
 it('rolls balance changes back when history cannot be written', async () => {
  await db.exec(`CREATE FUNCTION fail_history() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'history failed'; END $$; CREATE TRIGGER fail_history BEFORE INSERT ON hours_transactions FOR EACH ROW EXECUTE FUNCTION fail_history()`);
  await expect(adjust()).rejects.toThrow('history failed'); expect(await balance()).toEqual({hours_purchased:'30',hours_used:'10'});
 });
 it('denies cross-city corrections and member adjustments', async () => {
  await db.exec(`SET request.user_id='${id(2)}'`); await expect(adjust('purchase',2,20,'Bengaluru')).rejects.toThrow('Location administrator');
  await db.exec(`SET request.user_id='${id(4)}'`); await expect(adjust()).rejects.toThrow('Location administrator');
 });
 it('adds hours without a visit and preserves historical profile-key balances', async () => {
  await db.exec(`UPDATE member_hours SET user_id='${id(3)}'`); await adjust('purchase');
  expect(await balance()).toEqual({hours_purchased:'32',hours_used:'10'});
  expect((await db.query(`SELECT user_id,type,booking_id FROM hours_transactions WHERE id='${id(20)}'`)).rows[0]).toEqual({user_id:id(3),type:'purchase',booking_id:null});
 });
 it('review returns both identity keys and only authorized uncharged candidate bookings', async () => {
  await db.exec(`SET request.user_id='${id(2)}'`);
  const result = await db.query<{r:{transactions:{id:string}[];bookings:{id:string}[]}}>(`SELECT admin_hours_booking_review('${id(3)}','Chennai') r`);
  expect(result.rows[0].r.transactions.map(h=>h.id)).toEqual([id(9)]); expect(result.rows[0].r.bookings.map(b=>b.id)).toEqual([id(8)]);
  await db.exec(`INSERT INTO revenue_transactions VALUES('${id(8)}','confirmed',100)`);
  expect((await db.query<{r:{bookings:unknown[]}}>(`SELECT admin_hours_booking_review('${id(3)}','Chennai') r`)).rows[0].r.bookings).toEqual([]);
 });
 it('blocks partial direct browser balance updates before any history write', async () => {
  await db.exec(`GRANT SELECT,UPDATE ON member_hours TO authenticated; SET ROLE authenticated`);
  await expect(db.exec('UPDATE member_hours SET hours_used=11')).rejects.toThrow('authorized hours adjustment');
  await db.exec('RESET ROLE'); expect(await balance()).toEqual({hours_purchased:'30',hours_used:'10'});
 });
});
