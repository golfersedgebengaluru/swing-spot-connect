// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

let db: PGlite;
const repair = readFileSync('src/test/reports/chennai-document-tax-correction.sql','utf8');
beforeAll(async () => {
 db = new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE SCHEMA auth;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.user_id',true),'')::uuid $$;
 CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='00000000-0000-0000-0000-000000000001' AND $2='admin' $$;
 CREATE FUNCTION has_city_access(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT has_role($1,'admin') $$;
 CREATE TABLE gst_profiles(city text,is_gst_registered boolean,non_gst_from date);
 INSERT INTO gst_profiles VALUES('Chennai',false,'0001-01-01'),('Bengaluru',true,NULL);
 CREATE TABLE invoices(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),city text,invoice_type text DEFAULT 'invoice',invoice_number text DEFAULT '1065',invoice_date date DEFAULT '2026-03-31',subtotal numeric DEFAULT 1610.17,total numeric DEFAULT 1900,cgst_total numeric DEFAULT 144.92,sgst_total numeric DEFAULT 144.91,igst_total numeric DEFAULT 0,business_gstin text NOT NULL DEFAULT '',amount_paid numeric DEFAULT 1900,status text DEFAULT 'issued',discount_amount numeric DEFAULT 0,credit_note_for uuid);
 CREATE TABLE invoice_line_items(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),invoice_id uuid REFERENCES invoices(id),quantity numeric DEFAULT 1,unit_price numeric DEFAULT 1900,line_total numeric DEFAULT 1900,gst_rate numeric DEFAULT 18,cgst_amount numeric DEFAULT 144.92,sgst_amount numeric DEFAULT 144.91,igst_amount numeric DEFAULT 0);
 INSERT INTO invoices(city) VALUES('Chennai'),('Bengaluru');
 INSERT INTO invoice_line_items(invoice_id) SELECT id FROM invoices;
 CREATE FUNCTION guard_new_non_gst_invoice() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
 CREATE TRIGGER guard_new_non_gst_invoice BEFORE INSERT ON invoices FOR EACH ROW EXECUTE FUNCTION guard_new_non_gst_invoice();`);
 await db.exec(readFileSync('src/test/reports/non-gst-document-guards.sql','utf8'));
},30000);
beforeEach(async()=>{ await db.exec('BEGIN'); });
afterEach(async()=>{ await db.exec('ROLLBACK'); });
afterAll(async()=>{ await db?.close(); });
async function document(city='Chennai') { return (await db.query<Record<string,unknown>>(`SELECT * FROM invoices WHERE city='${city}'`)).rows[0]; }

describe('approved Chennai historical document tax correction',()=>{
 it('attributes the full ₹1900 to net with zero GST on both header and lines',async()=>{
  await db.exec(repair);
  expect(await document()).toMatchObject({subtotal:'1900',total:'1900',cgst_total:'0',sgst_total:'0',igst_total:'0'});
  expect((await db.query(`SELECT l.* FROM invoice_line_items l JOIN invoices i ON i.id=l.invoice_id WHERE i.city='Chennai'`)).rows[0]).toMatchObject({unit_price:'1900',line_total:'1900',gst_rate:'0',cgst_amount:'0',sgst_amount:'0',igst_amount:'0'});
 });
 it('retains the exact before-values in a protected audit and is replay safe',async()=>{
  const before=await document(); await db.exec(repair); await db.exec(repair);
  const rows=(await db.query<{before_document:unknown;before_lines:Array<{gst_rate:number}>}>('SELECT before_document,before_lines FROM invoice_tax_corrections')).rows;
  expect(rows).toHaveLength(1); expect(rows[0].before_document).toMatchObject({total:1900,cgst_total:144.92,sgst_total:144.91,invoice_number:before.invoice_number});
  expect(rows[0].before_lines[0].gst_rate).toBe(18);
 });
 it('does not change numbers, dates, status, collected money, discounts or credit-note links',async()=>{
  const before=await document(); await db.exec(repair); const after=await document();
  for(const key of ['id','invoice_number','invoice_date','total','amount_paid','status','discount_amount','credit_note_for']) expect(after[key]).toEqual(before[key]);
 });
 it('leaves Bengaluru documents and lines unchanged',async()=>{
  const before=await document('Bengaluru'); const lines=(await db.query(`SELECT l.* FROM invoice_line_items l JOIN invoices i ON i.id=l.invoice_id WHERE i.city='Bengaluru'`)).rows;
  await db.exec(repair); expect(await document('Bengaluru')).toEqual(before);
  expect((await db.query(`SELECT l.* FROM invoice_line_items l JOIN invoices i ON i.id=l.invoice_id WHERE i.city='Bengaluru'`)).rows).toEqual(lines);
 });
 it('corrects credit-note tax without turning a refund into additional sales',async()=>{
  await db.exec("UPDATE invoices SET invoice_type='credit_note' WHERE city='Chennai'"); await db.exec(repair);
  expect(await document()).toMatchObject({invoice_type:'credit_note',total:'1900',subtotal:'1900',cgst_total:'0',sgst_total:'0'});
 });
 it('refuses cleanup when the historical zero-GST policy is not confirmed',async()=>{
  await db.exec("UPDATE gst_profiles SET non_gst_from=NULL WHERE city='Chennai'"); await expect(db.exec(repair)).rejects.toThrow('Confirmed historical Chennai');
 });
 it('prevents tax on new Chennai credit notes as well as invoices',async()=>{
  await expect(db.exec("INSERT INTO invoices(city,invoice_type) VALUES('Chennai','credit_note')")).rejects.toThrow('not GST registered');
 });
 it('prevents GST reappearing through an invoice edit',async()=>{
  await db.exec(repair); await expect(db.exec("UPDATE invoices SET igst_total=10 WHERE city='Chennai'")).rejects.toThrow('not GST registered');
 });
 it('prevents GST reappearing through a line edit',async()=>{
  await db.exec(repair); await expect(db.exec("UPDATE invoice_line_items SET gst_rate=18 WHERE invoice_id=(SELECT id FROM invoices WHERE city='Chennai')")).rejects.toThrow('not GST registered');
 });
 it('allows Bengaluru tax writes and new zero-tax Chennai credit notes',async()=>{
  await db.exec("INSERT INTO invoices(city,invoice_type,subtotal,cgst_total,sgst_total,igst_total) VALUES('Chennai','credit_note',1900,0,0,0),('Bengaluru','invoice',1610.17,144.92,144.91,0)");
  expect((await db.query('SELECT count(*)::int n FROM invoices')).rows[0]).toEqual({n:4});
 });
 it('keeps correction snapshots inaccessible to members and denies browser writes',async()=>{
  await db.exec(repair); await db.exec("SET request.user_id='00000000-0000-0000-0000-000000000002'; SET ROLE authenticated");
  expect((await db.query('SELECT * FROM invoice_tax_corrections')).rows).toEqual([]);
  await expect(db.exec("UPDATE invoice_tax_corrections SET reason='changed'")).rejects.toThrow('permission denied');
 });
});