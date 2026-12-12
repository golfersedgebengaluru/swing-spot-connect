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
 CREATE TABLE revenue_transactions(id uuid,user_id uuid,booking_id uuid,original_transaction_id uuid,status text,city text,revenue_date date,amount numeric,currency text,gateway_order_ref text,metadata jsonb,hours_transaction_id uuid,transaction_type text,description text);
 ALTER TABLE revenue_transactions ADD COLUMN source_ref text, ADD COLUMN guest_name text;
 CREATE TABLE legacy_league_team_registrations(id uuid,league_id uuid,team_name text,created_by_admin boolean,created_by_admin_user_id uuid);
 CREATE TABLE pending_bookings(booking_id uuid,status text); CREATE TABLE pending_guest_bookings(razorpay_order_id text,status text,city text,start_time timestamptz,guest_email text,guest_phone text);
 CREATE TABLE invoices(id uuid,revenue_transaction_id uuid,invoice_type text,customer_user_id uuid,status text,amount_paid numeric,city text,total numeric,cgst_total numeric,sgst_total numeric,igst_total numeric,invoice_number text DEFAULT 'TEST',invoice_date date DEFAULT '2026-11-01',customer_name text,business_gstin text,credit_note_for uuid);
 CREATE TABLE gst_profiles(city text,is_gst_registered boolean);
 INSERT INTO gst_profiles VALUES('Chennai',false),('A',true),('B',true);
 CREATE TABLE memberships(id uuid,user_id uuid,city text,label text,product_id uuid,revenue_transaction_id uuid,refund_transaction_id uuid,invoice_line_item_id uuid,sold_on date,amount numeric,taxable_amount numeric,gst_amount numeric,starts_on date,ends_on date,status text,cancelled_on date,refund_amount numeric);
 CREATE TABLE coaching_sessions(invoice_id uuid,corporate_account_id uuid);
 GRANT SELECT ON revenue_transactions,invoices,user_roles,site_admin_cities,gst_profiles,memberships,bays,profiles,bookings,hours_transactions TO authenticated;
 ALTER TABLE revenue_transactions ENABLE ROW LEVEL SECURITY;
 CREATE POLICY scoped ON revenue_transactions FOR SELECT TO authenticated USING(has_city_access(auth.uid(),city));
 ALTER TABLE invoices ENABLE ROW LEVEL SECURITY; CREATE POLICY scoped ON invoices FOR SELECT TO authenticated USING(has_city_access(auth.uid(),city));
 INSERT INTO user_roles VALUES('${admin}','admin');
 INSERT INTO bays VALUES(null,'A','INR'),(null,'B','INR');
 INSERT INTO profiles VALUES('${customer}','${member}','Customer',null,null,0,now(),'registered','A',false);
 INSERT INTO revenue_transactions(id,user_id,status,city,revenue_date,amount,currency,transaction_type) VALUES('${sale}','${member}','confirmed','A','2026-11-01',1180,'INR','booking');
 INSERT INTO invoices VALUES('${sale}','${sale}','invoice','${member}','issued',1180,'A',1180,90,90,0);
 SET request.user_id='${admin}';`);
 for (const name of ['0005_customer_reporting_read_only','0006_customer_reporting_boundary_guards','0007_customer_reporting_corporate_invoice_links','0008_dashboard_customer_attention','0009_customer_report_sorting','0010_customer_total_visits_and_invoice_evidence','0011_customer_report_date_and_display_alignment','0037_read_only_gst_exclusive_reporting','0038_exclude_hours_usage_from_tax_exceptions','0048_location_non_gst_reporting','0049_customer_report_exception_details','0050_customer_exception_date_scope','0055_cancellation_tax_evidence_and_filing_status']) await db.exec(readFileSync(`drizzle/migrations/${name}.sql`,'utf8'));
 await db.exec(readFileSync('src/test/reports/league-billing-attribution.sql','utf8'));
 await db.exec(readFileSync('drizzle/migrations/0058_named_non_member_sales_attribution.sql','utf8'));
},30000);
beforeEach(async () => { await db.exec('BEGIN'); });
afterEach(async () => { await db.exec('ROLLBACK'); });
afterAll(async () => { await db?.close(); });
async function report(args = `_city=>'A',_profile_id=>'${customer}',_as_of=>'2026-11-29Z'`) {
 const result = await db.query<{r:{rows:Array<{id:string;period_spend:Record<string,number>;lifetime_spend:Record<string,number>;period_missing_tax:number;lifetime_missing_tax:number}>;missing_tax_data:number;spend_tax_basis:string;exception_details:Array<{id:string;reasons:string[];amount:number;documents:Array<{number:string}>}>;gst_document_review_count:number;gst_document_reviews:Array<{id:string;recorded_gst:number}>;unlinked_revenue:number;non_member_billing_count:number;non_member_billing:Array<{customer:string;team_name:string;amount:number}>}}>(`SELECT customer_report(${args}) r`); return result.rows[0].r;
}
async function tax(id = sale) { return (await db.query<{amount:string;net_amount:string|null;tax_source:string}>(`SELECT amount,net_amount,tax_source FROM admin_revenue_tax_rows WHERE id='${id}'`)).rows[0]; }
async function addRefund(amount=-590) { await db.exec(`INSERT INTO revenue_transactions(id,user_id,original_transaction_id,status,city,revenue_date,amount,currency,transaction_type) VALUES('${refund}','${member}','${sale}','confirmed','A','2026-11-02',${amount},'INR','refund')`); }

describe('recorded GST reporting database contracts', () => {
 it('keeps a supported cancelled ₹1180 original and its ₹1180 reversal at zero net spend', async () => {
  await addRefund(-1180);
  await db.exec(`UPDATE invoices SET status='cancelled'; INSERT INTO invoices(id,revenue_transaction_id,invoice_type,customer_user_id,status,city,total,cgst_total,sgst_total,igst_total,credit_note_for) VALUES('${refund}','${refund}','credit_note','${member}','issued','A',1180,90,90,0,'${sale}')`);
  expect(Number((await tax()).net_amount)).toBe(1000);
  expect(Number((await tax(refund)).net_amount)).toBe(-1000);
  const r=await report(); expect(r.missing_tax_data).toBe(0); expect(r.rows[0].lifetime_spend).toEqual({INR:0});
 });
 it('retains ₹500 net from a supported half refund without deducting its note twice', async () => {
  await addRefund(-590);
  await db.exec(`UPDATE invoices SET status='cancelled'; INSERT INTO invoices(id,revenue_transaction_id,invoice_type,customer_user_id,status,city,total,cgst_total,sgst_total,igst_total,credit_note_for) VALUES('${refund}','${refund}','credit_note','${member}','issued','A',590,45,45,0,'${sale}')`);
  expect((await report()).rows[0].lifetime_spend).toEqual({INR:500});
 });
 it('does not accept a cancelled invoice when the credit note disagrees with its refund', async () => {
  await addRefund(-590);
  await db.exec(`UPDATE invoices SET status='cancelled'; INSERT INTO invoices(id,invoice_type,status,city,total,cgst_total,sgst_total,igst_total,credit_note_for) VALUES('${refund}','credit_note','issued','A',1180,90,90,0,'${sale}')`);
  expect((await tax()).net_amount).toBeNull();
  expect((await report()).exception_details[0].reasons).toContain('Linked invoice cancelled without a supported reversal');
 });
 it('preserves business dates when original and refund are in separate periods', async () => {
  await addRefund(-1180);
  await db.exec(`UPDATE invoices SET status='cancelled'; UPDATE revenue_transactions SET revenue_date='2026-10-31' WHERE id='${sale}'; INSERT INTO invoices(id,revenue_transaction_id,invoice_type,status,city,total,cgst_total,sgst_total,igst_total,credit_note_for) VALUES('${refund}','${refund}','credit_note','issued','A',1180,90,90,0,'${sale}')`);
  const r=await report(`_city=>'A',_from=>'2026-11-01',_to=>'2026-11-30',_as_of=>'2026-11-29Z'`);
  expect(r.rows[0].period_spend).toEqual({INR:-1000}); expect(r.rows[0].lifetime_spend).toEqual({INR:0});
 });
 it('requires a filing date and reference rather than assuming filing on the fifth', async () => {
  await db.exec('SAVEPOINT invalid_filing');
  await expect(db.exec("INSERT INTO gstr1_filing_periods(city,report_month,status) VALUES('A','2026-11-01','filed')")).rejects.toThrow('Actual filing date and reference');
  await db.exec('ROLLBACK TO SAVEPOINT invalid_filing');
  expect((await db.query('SELECT * FROM gstr1_filing_periods')).rows).toEqual([]);
 });
 it('records the actual staff actor and locks filed confirmation', async () => {
  await db.exec(`INSERT INTO gstr1_filing_periods(city,report_month,status,filing_date,filing_reference,confirmed_by) VALUES('A','2026-10-01','filed','2026-11-05','QA-FILING','${member}')`);
  expect((await db.query('SELECT confirmed_by,filing_date::text FROM gstr1_filing_periods')).rows[0]).toEqual({confirmed_by:admin,filing_date:'2026-11-05'});
  await expect(db.exec("UPDATE gstr1_filing_periods SET status='unfiled'")).rejects.toThrow('Filed confirmation is locked');
 });
 it('denies ordinary members filing confirmation writes', async () => {
  await db.exec(`SET request.user_id='${member}'; SET ROLE authenticated`);
  await expect(db.exec("INSERT INTO gstr1_filing_periods(city,report_month) VALUES('A','2026-11-01')")).rejects.toThrow('row-level security');
 });
 it('restricts filing records to the site admin assigned location', async () => {
  await db.exec(`INSERT INTO gstr1_filing_periods(city,report_month) VALUES('A','2026-11-01'),('B','2026-11-01'); INSERT INTO user_roles VALUES('${other}','site_admin'); INSERT INTO site_admin_cities VALUES('${other}','B'); SET request.user_id='${other}'; SET ROLE authenticated`);
  expect((await db.query('SELECT city FROM gstr1_filing_periods')).rows).toEqual([{city:'B'}]);
 });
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
 it('does not guess between multiple issued documents', async () => { await db.exec(`INSERT INTO invoices(id,revenue_transaction_id,invoice_type,customer_user_id,status,amount_paid,city,total,cgst_total,sgst_total,igst_total) SELECT '${other}',revenue_transaction_id,invoice_type,customer_user_id,status,amount_paid,city,total,cgst_total,sgst_total,igst_total FROM invoices`); expect((await tax()).net_amount).toBeNull(); });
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

describe('confirmed historical non-GST billing location', () => {
 it('does not include out-of-period tax errors in the tax review while retaining unresolved attribution warnings', async () => {
  await db.exec('DELETE FROM invoices; UPDATE revenue_transactions SET user_id=NULL');
  const r=await report(`_city=>'A',_from=>'2026-11-02',_to=>'2026-11-02',_as_of=>'2026-11-29Z'`);
  expect(r.missing_tax_data).toBe(0); expect(r.exception_details[0].reasons).toEqual(['Customer link unresolved']);
 });
 it('repairs only explicit credit-note receipt links, preserves monetary values and is replay-safe', async () => {
  const rid='07993860-4556-4bb0-886d-40f9382ed6cf';
  await db.exec(`INSERT INTO revenue_transactions(id,user_id,status,city,revenue_date,amount,currency,transaction_type,metadata) VALUES('${rid}','${member}','confirmed','Chennai','2026-09-04',-115,'INR','refund','{"credit_note_id":"${refund}"}'); INSERT INTO invoices(id,invoice_type,customer_user_id,status,city,total,cgst_total,sgst_total,igst_total) VALUES('${refund}','credit_note','${member}','issued','Chennai',115,0,0,0)`);
  const sql=readFileSync('src/test/reports/chennai-credit-note-link-repair.sql','utf8');
  await db.exec(sql); await db.exec(sql);
  expect((await db.query('SELECT revenue_transaction_id,total,cgst_total FROM invoices WHERE invoice_type=\'credit_note\'')).rows[0]).toEqual({revenue_transaction_id:rid,total:'115',cgst_total:'0'});
 });
 it('refuses the receipt repair when the recorded document amount does not match', async () => {
  const rid='07993860-4556-4bb0-886d-40f9382ed6cf';
  await db.exec(`INSERT INTO revenue_transactions(id,user_id,status,city,amount,transaction_type,metadata) VALUES('${rid}','${member}','confirmed','Chennai',-115,'refund','{"credit_note_id":"${refund}"}'); INSERT INTO invoices(id,invoice_type,customer_user_id,status,city,total) VALUES('${refund}','credit_note','${member}','issued','Chennai',600)`);
  await db.exec(readFileSync('src/test/reports/chennai-credit-note-link-repair.sql','utf8'));
  expect((await db.query('SELECT revenue_transaction_id,total FROM invoices WHERE invoice_type=\'credit_note\'')).rows[0]).toEqual({revenue_transaction_id:null,total:'600'});
 });
 async function chennai() { await db.exec("UPDATE revenue_transactions SET city='Chennai'; UPDATE invoices SET city='Chennai'; UPDATE profiles SET preferred_city='Chennai'; INSERT INTO bays VALUES(null,'Chennai','INR')"); }
 const chennaiArgs = `_city=>'Chennai',_profile_id=>'${customer}',_as_of=>'2026-11-29Z'`;
 it('reports Chennai GST as zero throughout history while keeping an issued 180 GST document intact', async () => {
  await chennai(); await db.exec("UPDATE revenue_transactions SET revenue_date='2020-01-01'; UPDATE invoices SET invoice_date='2020-01-01'");
  expect(await tax()).toMatchObject({net_amount:'1180',tax_source:'location_non_gst'});
  const r=await report(chennaiArgs); expect(r.rows[0].lifetime_spend).toEqual({INR:1180}); expect(r.gst_document_review_count).toBe(1); expect(r.gst_document_reviews[0].recorded_gst).toBe(180);
  expect((await db.query('SELECT total,cgst_total,sgst_total FROM invoices')).rows[0]).toEqual({total:'1180',cgst_total:'90',sgst_total:'90'});
 });
 it('includes Chennai sales without an invoice and removes the false missing-tax count', async () => {
  await chennai(); await db.exec('DELETE FROM invoices'); const r=await report(chennaiArgs);
  expect(r.missing_tax_data).toBe(0); expect(r.rows[0].lifetime_spend).toEqual({INR:1180}); expect(r.rows[0].period_missing_tax).toBe(0);
 });
 it('preserves signed Chennai refunds and duplicate reversal offsets without documents', async () => {
  await chennai(); await db.exec('DELETE FROM invoices'); await db.exec(`INSERT INTO revenue_transactions(id,user_id,original_transaction_id,status,city,revenue_date,amount,currency,transaction_type) VALUES('${refund}','${member}','${sale}','confirmed','Chennai','2026-11-02',-1180,'INR','refund')`);
  const r=await report(chennaiArgs); expect(r.rows[0].lifetime_spend).toEqual({INR:0}); expect(r.missing_tax_data).toBe(0);
 });
 it('does not apply Chennai exemption to another city merely because the customer prefers Chennai', async () => {
  await db.exec("UPDATE profiles SET preferred_city='Chennai'; DELETE FROM invoices"); expect((await report()).missing_tax_data).toBe(1); expect((await tax()).net_amount).toBeNull();
 });
 it('continues to exclude corporate-paid Chennai activity from personal spend', async () => {
  await chennai(); await db.exec(`INSERT INTO coaching_sessions VALUES('${sale}','${other}')`); expect((await report(chennaiArgs)).rows[0].lifetime_spend).toEqual({});
 });
 it('rejects new GST-bearing Chennai invoices instead of silently changing collected amounts', async () => {
  await expect(db.exec(`INSERT INTO invoices VALUES('${other}','${other}','invoice','${member}','issued',1180,'Chennai',1180,90,90,0)`)).rejects.toThrow('not GST registered');
 });
 it('allows a new zero-GST Chennai invoice', async () => {
  await db.exec(`INSERT INTO invoices VALUES('${other}','${other}','invoice','${member}','issued',1180,'Chennai',1180,0,0,0)`); expect((await db.query<{n:number}>('SELECT count(*)::int n FROM invoices')).rows[0].n).toBe(2);
 });
 it('keeps unknown customer attribution flagged even when Chennai tax is known', async () => {
  await chennai(); await db.exec('DELETE FROM invoices; UPDATE revenue_transactions SET user_id=NULL'); const r=await report(chennaiArgs);
  expect(r.missing_tax_data).toBe(0); expect(r.exception_details).toHaveLength(1); expect(r.exception_details[0].reasons).toEqual(['Customer link unresolved']);
 });
 it('reports the exact transaction and signed amount for missing tax in other cities', async () => {
  await db.exec('DELETE FROM invoices'); const r=await report(); expect(r.exception_details).toHaveLength(1); expect(r.exception_details[0]).toMatchObject({id:sale,amount:1180,reasons:['No invoice linked to payment'],documents:[]});
 });
 it('keeps missing revenue dates visible and does not invent a Chennai business date', async () => {
  await chennai(); await db.exec('UPDATE revenue_transactions SET revenue_date=NULL'); const r=await report(chennaiArgs); expect(r.exception_details[0].reasons).toEqual(['Business revenue date missing']); expect(r.rows[0].lifetime_spend).toEqual({});
 });
 it('uses gross Chennai membership value for recognition without overwriting stored GST', async () => {
  await db.exec(`INSERT INTO memberships(id,city,sold_on,amount,taxable_amount,gst_amount) VALUES('${other}','Chennai','2020-01-01',1180,1000,180)`);
  expect((await db.query('SELECT amount,taxable_amount,gst_amount FROM admin_membership_tax_terms')).rows[0]).toEqual({amount:'1180',taxable_amount:'1180',gst_amount:'0'});
  expect((await db.query('SELECT taxable_amount,gst_amount FROM memberships')).rows[0]).toEqual({taxable_amount:'1000',gst_amount:'180'});
 });
 it('does not expose cross-city review details to a site admin', async () => {
  await chennai(); await db.exec(`INSERT INTO user_roles VALUES('${other}','site_admin'); INSERT INTO site_admin_cities VALUES('${other}','B'); SET request.user_id='${other}'`);
  const r=await report(`_city=>'B',_as_of=>'2026-11-29Z'`); expect(r.exception_details).toEqual([]); expect(r.gst_document_reviews).toEqual([]);
 });
});

async function leagueSale(payer: string | null = null, creatorOnly = false) {
 await db.exec(`INSERT INTO legacy_league_team_registrations VALUES('${other}','${refund}','Team Alpha',true,'${admin}');
 UPDATE revenue_transactions SET transaction_type='league_registration',source_ref='league_reg:${other}',metadata=jsonb_build_object('registration_id','${other}','league_id','${refund}','team_name','Team Alpha'),user_id=${creatorOnly ? `'${admin}'` : payer ? `'${payer}'` : 'NULL'} WHERE id='${sale}';
 UPDATE invoices SET customer_name='Sharat Kumar Rao J',customer_user_id=${payer ? `'${payer}'` : 'NULL'} WHERE id='${sale}';`);
}
describe('league billing attribution', () => {
 it('keeps a named non-member invoice on its team, outside individual spend and unresolved links',async()=>{
  await leagueSale(); const r=await report(); expect(r.unlinked_revenue).toBe(0);expect(r.non_member_billing_count).toBe(1);
  expect(r.non_member_billing[0]).toMatchObject({customer:'Sharat Kumar Rao J',team_name:'Team Alpha',amount:1180}); expect(r.rows[0].lifetime_spend).toEqual({});expect(r.missing_tax_data).toBe(0);
 });
 it('does not attribute managed-team revenue to its admin creator',async()=>{
  await leagueSale(null,true);const r=await report();expect(r.non_member_billing_count).toBe(1);expect(r.unlinked_revenue).toBe(0);expect(r.rows[0].lifetime_spend).toEqual({});
 });
 it('preserves a proven member payer and its GST-exclusive spend',async()=>{
  await leagueSale(member);const r=await report();expect(r.non_member_billing_count).toBe(0);expect(r.rows[0].lifetime_spend).toEqual({INR:1000});
 });
 it('does not guess a payer merely because a team is known',async()=>{
  await leagueSale();await db.exec('UPDATE invoices SET customer_name=NULL');const r=await report();expect(r.non_member_billing_count).toBe(0);expect(r.unlinked_revenue).toBe(1);expect(r.exception_details[0].reasons).toContain('Customer link unresolved');
 });
 it('keeps inconsistent registration references unresolved',async()=>{
  await leagueSale();await db.exec("UPDATE revenue_transactions SET source_ref='league_reg:wrong'");const r=await report();expect(r.non_member_billing_count).toBe(0);expect(r.unlinked_revenue).toBe(1);
 });
 it('applies selected dates to non-member rows and counts without altering the cutoff',async()=>{
  await leagueSale();const r=await report("_city=>'A',_from=>'2026-11-02',_to=>'2026-11-30',_as_of=>'2026-11-29Z'");expect(r.non_member_billing_count).toBe(0);expect(r.non_member_billing).toEqual([]);
 });
 it('does not expose another city’s team billing',async()=>{
  await leagueSale();const r=await report("_city=>'B',_as_of=>'2026-11-29Z'");expect(r.non_member_billing_count).toBe(0);expect(r.non_member_billing).toEqual([]);
 });
 it('retains tax review when a named non-member sale lacks its tax document',async()=>{
  await leagueSale();await db.exec('DELETE FROM invoices');const r=await report();expect(r.non_member_billing_count).toBe(0);expect(r.missing_tax_data).toBe(1);
 });
 it('inherits non-member attribution for a signed refund exactly once',async()=>{
  await leagueSale();await addRefund(-1180);const r=await report();expect(r.non_member_billing_count).toBe(2);expect(r.non_member_billing.map(row=>Number(row.amount)).sort((a,b)=>a-b)).toEqual([-1180,1180]);expect(r.rows[0].lifetime_spend).toEqual({});
 });
});

describe('named non-member sales and casual walk-ins', () => {
 async function namedSale(name='Jitendra',type='purchase') {
  await db.exec(`UPDATE revenue_transactions SET user_id=NULL,transaction_type='${type}'; UPDATE invoices SET customer_user_id=NULL,customer_name='${name}'`);
 }
 it('keeps Jitendra merchandise by name without member spend or a missing-customer warning',async()=>{
  await namedSale(); const r=await report(); expect(r.unlinked_revenue).toBe(0);expect(r.non_member_billing_count).toBe(1);
  expect(r.non_member_billing[0]).toMatchObject({customer:'Jitendra',amount:1180,billing_context:'sale'});expect(r.rows[0].lifetime_spend).toEqual({});expect(r.missing_tax_data).toBe(0);
 });
 it('keeps Safil as a named merchandise customer without inventing an account',async()=>{
  await namedSale('Safil'); const r=await report();expect(r.non_member_billing[0]).toMatchObject({customer:'Safil',billing_context:'sale'});expect(r.unlinked_revenue).toBe(0);expect(r.rows).toHaveLength(1);
 });
 it('accepts a named casual manual booking without an attributable member',async()=>{
  await namedSale('Casual visitor','booking');const r=await report();expect(r.non_member_billing[0]).toMatchObject({customer:'Casual visitor',billing_context:'walk_in'});expect(r.unlinked_revenue).toBe(0);expect(r.rows[0].lifetime_spend).toEqual({});
 });
 it('uses an explicit member link before a billed-to name',async()=>{
  await namedSale();await db.exec(`UPDATE invoices SET customer_user_id='${member}'`);const r=await report();expect(r.non_member_billing_count).toBe(0);expect(r.rows[0].lifetime_spend).toEqual({INR:1000});
 });
 it('does not hide conflicting member identities behind a non-member name',async()=>{
  await namedSale();await db.exec(`INSERT INTO profiles(id,user_id,display_name,preferred_city) VALUES('${other}',NULL,'Other','A'); UPDATE revenue_transactions SET user_id='${other}'; UPDATE invoices SET customer_user_id='${member}'`);const r=await report();expect(r.non_member_billing_count).toBe(0);expect(r.unlinked_revenue).toBe(1);expect(r.exception_details[0].reasons).toContain('Customer link unresolved');
 });
 it('keeps unnamed sales unresolved',async()=>{
  await namedSale();await db.exec('UPDATE invoices SET customer_name=NULL');const r=await report();expect(r.non_member_billing_count).toBe(0);expect(r.unlinked_revenue).toBe(1);
 });
 it('retains missing-tax review for named walk-ins without a document',async()=>{
  await namedSale('Visitor','guest_booking');await db.exec("DELETE FROM invoices; UPDATE revenue_transactions SET guest_name='Visitor'");const r=await report();expect(r.non_member_billing_count).toBe(1);expect(r.unlinked_revenue).toBe(0);expect(r.missing_tax_data).toBe(1);expect(r.exception_details[0]).toMatchObject({customer:'Visitor',reasons:['No invoice linked to payment']});
 });
 it('inherits the named sale for its signed refund without member spend',async()=>{
  await namedSale();await addRefund(-1180);await db.exec('UPDATE revenue_transactions SET user_id=NULL');const r=await report();expect(r.non_member_billing_count).toBe(2);expect(r.non_member_billing.map(x=>x.amount).sort((a,b)=>a-b)).toEqual([-1180,1180]);expect(r.rows[0].lifetime_spend).toEqual({});
 });
 it('applies selected city and date bounds to named sales',async()=>{
  await namedSale();expect((await report("_city=>'B',_as_of=>'2026-11-29Z'")).non_member_billing_count).toBe(0);expect((await report("_city=>'A',_from=>'2026-11-02',_as_of=>'2026-11-29Z'")).non_member_billing_count).toBe(0);
 });
 it('denies ordinary-member access to the named-sales projection',async()=>{
  await namedSale();await db.exec(`SET request.user_id='${member}'; SET ROLE authenticated`);expect((await db.query('SELECT * FROM admin_named_sales_billing_rows')).rows).toEqual([]);
 });
});
