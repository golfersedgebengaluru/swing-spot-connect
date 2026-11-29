// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, afterAll, afterEach, describe, it, expect } from "vitest";
const admin = '00000000-0000-0000-0000-000000000001';
const customer = '00000000-0000-0000-0000-000000000002';
const member = '00000000-0000-0000-0000-000000000003';
const sale = '00000000-0000-0000-0000-000000000004';
const refund = '00000000-0000-0000-0000-000000000005';
const other = '00000000-0000-0000-0000-000000000006';
let db: PGlite;
beforeAll(async () => {
 db = new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.user_id',true),'')::uuid $$;
 CREATE TABLE user_roles(user_id uuid,role text); CREATE TABLE site_admin_cities(user_id uuid,city text);
 CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT EXISTS(SELECT 1 FROM user_roles WHERE user_id=$1 AND role=$2) $$;
 CREATE FUNCTION has_city_access(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT has_role($1,'admin') OR EXISTS(SELECT 1 FROM site_admin_cities WHERE user_id=$1 AND city=$2) $$;
 CREATE TABLE profiles(id uuid PRIMARY KEY,user_id uuid,display_name text,email text,phone text,points int,created_at timestamptz,user_type text,preferred_city text,extended_hours_access boolean);
 CREATE TABLE bays(id uuid,city text,currency text);
 CREATE TABLE bookings(id uuid PRIMARY KEY,user_id uuid,parent_booking_id uuid,start_time timestamptz,status text,billing_status text,invoice_id uuid,city text,corporate_account_id uuid);
 CREATE TABLE hours_transactions(user_id uuid,booking_id uuid,id uuid); CREATE TABLE member_hours(id uuid,user_id uuid,hours_purchased numeric,hours_used numeric);
 CREATE TABLE revenue_transactions(id uuid,user_id uuid,booking_id uuid,original_transaction_id uuid,status text,city text,revenue_date date,amount numeric,currency text,gateway_order_ref text,metadata jsonb,hours_transaction_id uuid,transaction_type text);
 CREATE TABLE pending_bookings(booking_id uuid,status text); CREATE TABLE pending_guest_bookings(razorpay_order_id text,status text,city text,start_time timestamptz,guest_email text,guest_phone text);
 CREATE TABLE invoices(id uuid,revenue_transaction_id uuid,invoice_type text,customer_user_id uuid,status text,amount_paid numeric,city text,total numeric,cgst_total numeric,sgst_total numeric,igst_total numeric);
 CREATE TABLE coaching_sessions(invoice_id uuid,corporate_account_id uuid);
 GRANT SELECT ON revenue_transactions,invoices,user_roles,site_admin_cities TO authenticated;
 ALTER TABLE revenue_transactions ENABLE ROW LEVEL SECURITY;
 CREATE POLICY scoped ON revenue_transactions FOR SELECT TO authenticated USING(has_city_access(auth.uid(),city));
 ALTER TABLE invoices ENABLE ROW LEVEL SECURITY; CREATE POLICY scoped ON invoices FOR SELECT TO authenticated USING(has_city_access(auth.uid(),city));
 INSERT INTO user_roles VALUES('${admin}','admin');
 INSERT INTO bays VALUES(null,'A','INR'),(null,'B','INR');
 INSERT INTO profiles VALUES('${customer}','${member}','Customer',null,null,0,now(),'registered','A',false);
 INSERT INTO revenue_transactions(id,user_id,status,city,revenue_date,amount,currency,transaction_type) VALUES('${sale}','${member}','confirmed','A','2026-11-01',1180,'INR','booking');
 INSERT INTO invoices VALUES('${sale}','${sale}','invoice','${member}','issued',1180,'A',1180,90,90,0);
 SET request.user_id='${admin}';`);
 for (const name of ['0005_customer_reporting_read_only','0006_customer_reporting_boundary_guards','0007_customer_reporting_corporate_invoice_links','0008_dashboard_customer_attention','0009_customer_report_sorting','0010_customer_total_visits_and_invoice_evidence','0011_customer_report_date_and_display_alignment','0037_read_only_gst_exclusive_reporting','0038_exclude_hours_usage_from_tax_exceptions']) await db.exec(readFileSync(`drizzle/migrations/${name}.sql`,'utf8'));
},30000);
beforeEach(async () => { await db.exec('BEGIN'); });
afterEach(async () => { await db.exec('ROLLBACK'); });
afterAll(async () => { await db?.close(); });
async function report(args = `_city=>'A',_profile_id=>'${customer}',_as_of=>'2026-11-29Z'`) {
 const result = await db.query<{r:{rows:Array<{id:string;period_spend:Record<string,number>;lifetime_spend:Record<string,number>;period_missing_tax:number;lifetime_missing_tax:number}>;missing_tax_data:number;spend_tax_basis:string}}>(`SELECT customer_report(${args}) r`); return result.rows[0].r;
}
async function tax(id = sale) { return (await db.query<{amount:string;net_amount:string|null;tax_source:string}>(`SELECT amount,net_amount,tax_source FROM admin_revenue_tax_rows WHERE id='${id}'`)).rows[0]; }
async function addRefund(amount=-590) { await db.exec(`INSERT INTO revenue_transactions(id,user_id,original_transaction_id,status,city,revenue_date,amount,currency,transaction_type) VALUES('${refund}','${member}','${sale}','confirmed','A','2026-11-02',${amount},'INR','refund')`); }

describe('recorded GST reporting database contracts', () => {
 it('does not treat zero-value hours usage as a missing-tax payment', async () => { await db.exec(`INSERT INTO revenue_transactions(id,user_id,status,city,revenue_date,amount,currency,transaction_type) VALUES('${other}','${member}','confirmed','A','2026-11-02',0,'INR','hours_deduction')`); const result=await report(); expect(result.missing_tax_data).toBe(0); expect(result.rows[0].lifetime_missing_tax).toBe(0); expect(result.rows[0].lifetime_spend).toEqual({INR:1000}); });
 it('reports 1000 admin spend for a 1180 invoice and keeps the 1180 document and ledger untouched', async () => {
  const result=await report(); expect(result.rows[0].lifetime_spend).toEqual({INR:1000}); expect(result.spend_tax_basis).toBe('exclusive'); expect(Number((await tax()).amount)).toBe(1180);
  expect(Number((await db.query<{total:string}>('SELECT total FROM invoices')).rows[0].total)).toBe(1180);
 });
 it('uses recorded IGST instead of an assumed 18 percent', async () => { await db.exec('UPDATE invoices SET total=1050,cgst_total=0,sgst_total=0,igst_total=50; UPDATE revenue_transactions SET amount=1050'); expect(Number((await tax()).net_amount)).toBe(1000); });
 it('keeps documented zero-rated sales at full value', async () => { await db.exec('UPDATE invoices SET cgst_total=0,sgst_total=0'); expect(Number((await tax()).net_amount)).toBe(1180); });
 it('uses actual linked credit-note GST instead of original invoice proportion', async () => { await addRefund(); await db.exec(`INSERT INTO invoices VALUES('${refund}','${refund}','credit_note','${member}','issued',0,'A',590,0,0,90)`); expect(Number((await tax(refund)).net_amount)).toBe(-500); expect((await report()).rows[0].lifetime_spend).toEqual({INR:500}); });
 it('discloses a proportional refund from its explicit original invoice', async () => { await addRefund(590); expect(await tax(refund)).toMatchObject({net_amount:'-500.00',tax_source:'original_invoice_proportion'}); expect((await report()).rows[0].lifetime_spend).toEqual({INR:500}); });
 it('allocates GST for partial payment using the actual mixed-tax document', async () => { await db.exec('UPDATE invoices SET total=2230,cgst_total=90,sgst_total=90,igst_total=50; UPDATE revenue_transactions SET amount=1115'); expect(Number((await tax()).net_amount)).toBe(1000); });
 it('flags missing tax and excludes it from sums rather than treating it as zero-rated', async () => { await db.exec('DELETE FROM invoices'); const result=await report(); expect((await tax()).net_amount).toBeNull(); expect(result.missing_tax_data).toBe(1); expect(result.rows[0].lifetime_missing_tax).toBe(1); expect(result.rows[0].lifetime_spend).toEqual({INR:0}); });
 it('does not guess between multiple issued documents', async () => { await db.exec(`INSERT INTO invoices SELECT '${other}',revenue_transaction_id,invoice_type,customer_user_id,status,amount_paid,city,total,cgst_total,sgst_total,igst_total FROM invoices`); expect((await tax()).net_amount).toBeNull(); });
 it('does not use a void document as tax evidence', async () => { await db.exec("UPDATE invoices SET status='void'"); expect((await tax()).net_amount).toBeNull(); });
 it('keeps business-date filtering and lifetime spend independent', async () => { await addRefund(); const result=await report(`_city=>'A',_profile_id=>'${customer}',_from=>'2026-11-02',_to=>'2026-11-02',_as_of=>'2026-11-29Z'`); expect(result.rows[0].period_spend).toEqual({INR:-500}); expect(result.rows[0].lifetime_spend).toEqual({INR:500}); });
 it('keeps membership spend at the paid sale amount before GST, without monthly spreading', async () => { await db.exec("UPDATE revenue_transactions SET transaction_type='purchase'"); expect((await report()).rows[0].lifetime_spend).toEqual({INR:1000}); });
 it('keeps corporate spend outside personal spend', async () => { await db.exec(`INSERT INTO coaching_sessions VALUES('${sale}','${other}')`); expect((await report()).rows[0].lifetime_spend).toEqual({}); });
 it('uses GST-exclusive customer spend for sorting before pagination', async () => {
  await db.exec(`INSERT INTO profiles VALUES('${other}',null,'Other',null,null,0,now(),'guest','A',false);
  INSERT INTO revenue_transactions(id,user_id,status,city,revenue_date,amount,currency,transaction_type) VALUES('${other}','${other}','confirmed','A','2026-11-01',1100,'INR','purchase');
  INSERT INTO invoices VALUES('${other}','${other}','invoice','${other}','issued',1100,'A',1100,0,0,0)`);
  const result=await report("_city=>'A',_sort=>'spend',_dir=>'desc',_limit=>1,_as_of=>'2026-11-29Z'"); expect(result.rows[0].id).toBe(other);
 });
 it('preserves dual-key identity without doubling spend', async () => { await db.exec(`UPDATE revenue_transactions SET user_id='${customer}'`); expect((await report()).rows[0].lifetime_spend).toEqual({INR:1000}); });
 it('applies underlying city RLS to the security-invoker view', async () => { await db.exec(`INSERT INTO user_roles VALUES('${other}','site_admin'); INSERT INTO site_admin_cities VALUES('${other}','B'); SET request.user_id='${other}'; SET ROLE authenticated`); expect((await db.query('SELECT * FROM admin_revenue_tax_rows')).rows).toEqual([]); });
 it('does not expose the view to ordinary members', async () => { await db.exec(`SET request.user_id='${member}'; SET ROLE authenticated`); expect((await db.query('SELECT * FROM admin_revenue_tax_rows')).rows).toEqual([]); });
 it('denies cross-city customer reports for site admins', async () => { await db.exec(`INSERT INTO user_roles VALUES('${other}','site_admin'); INSERT INTO site_admin_cities VALUES('${other}','B'); SET request.user_id='${other}'`); await expect(report()).rejects.toThrow('Location access denied'); });
 it('treats null/invalid tax as unknown and handles zero safely', async () => { const result=await db.query(`SELECT recorded_taxable_amount(1180,1180,null,90,0) missing, recorded_taxable_amount(10,10,20,0,0) invalid, recorded_taxable_amount(0,0,0,0,0) zero`); expect(result.rows[0]).toEqual({missing:null,invalid:null,zero:'0'}); });
});
