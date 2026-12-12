// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, afterEach, afterAll, describe, it, expect } from 'vitest';
const payment='13e39dbc-5bf3-445a-8931-6870af18bd50', booking='0112f13a-36c7-4057-a622-5c7c328f3f3b', kept='18bcbfbf-c2a9-4280-8bab-d5dc6bf852f7', duplicate='5683f407-a98f-44e5-8b9a-077388eca29a', first='3c90cd8a-78fb-4d2f-b1c5-dc8c7f37a5ff', second='92ae7a2d-3156-4373-82cc-80c4898e54ef', customer='6e57b049-6777-4e2a-83cb-89942edb1e50';
const repair=readFileSync('src/test/reports/akira-online-invoice-repair.sql','utf8');
let db:PGlite;
beforeAll(async()=>{db=new PGlite();await db.exec(`
 CREATE TABLE revenue_transactions(id uuid PRIMARY KEY,user_id uuid,booking_id uuid,city text,amount numeric,currency text,status text,transaction_type text,revenue_date date,gateway_order_ref text,gateway_payment_ref text,original_transaction_id uuid,metadata jsonb DEFAULT '{}');
 CREATE TABLE bookings(id uuid PRIMARY KEY,user_id uuid,city text,status text,start_time timestamptz,end_time timestamptz,invoice_id uuid);
 CREATE TABLE pending_guest_bookings(razorpay_order_id text,status text,city text,amount numeric,start_time timestamptz,end_time timestamptz);
 CREATE TABLE invoices(id uuid PRIMARY KEY,invoice_number text,city text,customer_user_id uuid,total numeric,subtotal numeric,cgst_total numeric,sgst_total numeric,igst_total numeric,invoice_date date,invoice_type text,status text,revenue_transaction_id uuid,credit_note_for uuid,payment_reference text,payment_method text,notes text);
 CREATE UNIQUE INDEX one_invoice_per_payment ON invoices(revenue_transaction_id) WHERE invoice_type='invoice';
 CREATE TABLE memberships(revenue_transaction_id uuid); CREATE TABLE coaching_sessions(invoice_id uuid); CREATE TABLE advance_transactions(source_id uuid);
 INSERT INTO revenue_transactions(id,user_id,booking_id,city,amount,currency,status,transaction_type,revenue_date,gateway_order_ref,gateway_payment_ref) VALUES('${payment}','${customer}','${booking}','Bengaluru',2100,'INR','confirmed','guest_booking','2026-06-13','order_T11HxvpHPDFWEg','pay_T11I8IXvlS0r6h');
 INSERT INTO revenue_transactions(id,user_id,city,amount,currency,status,transaction_type,revenue_date) VALUES('${first}','${customer}','Bengaluru',2100,'INR','confirmed','booking','2026-06-13'),('${second}','${customer}','Bengaluru',2100,'INR','confirmed','booking','2026-06-13');
 INSERT INTO bookings VALUES('${booking}','${customer}','Bengaluru','confirmed','2026-06-13T11:30:00Z','2026-06-13T12:30:00Z',NULL);
 INSERT INTO pending_guest_bookings VALUES('order_T11HxvpHPDFWEg','completed','Bengaluru',2100,'2026-06-13T11:30:00Z','2026-06-13T12:30:00Z');
 INSERT INTO invoices(id,invoice_number,city,customer_user_id,total,subtotal,cgst_total,sgst_total,igst_total,invoice_date,invoice_type,status,revenue_transaction_id,payment_method) VALUES('${kept}','INV/25-26/FY 2026-2027/1139','Bengaluru','${customer}',2100,1779.66,160.17,160.17,0,'2026-06-13','invoice','issued','${first}','UPI'),('${duplicate}','INV/25-26/FY 2026-2027/1140','Bengaluru','${customer}',2100,1779.66,160.17,160.17,0,'2026-06-13','invoice','issued','${second}','UPI');
`);},30000);
beforeEach(async()=>{await db.exec('BEGIN');});afterEach(async()=>{await db.exec('ROLLBACK');});afterAll(async()=>{await db?.close();});
async function snapshot(){return (await db.query(`SELECT (SELECT jsonb_agg(to_jsonb(i) ORDER BY id) FROM invoices i) invoices,(SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM revenue_transactions r) revenue,(SELECT jsonb_agg(to_jsonb(b)) FROM bookings b) bookings`)).rows;}
describe('historical online invoice repair',()=>{
 it('keeps one ₹2100 online sale and links invoice 1139, not a new sale',async()=>{
  await db.exec(repair);
  expect((await db.query(`SELECT sum(amount)::text total,count(*)::int n FROM revenue_transactions WHERE status='confirmed'`)).rows[0]).toEqual({total:'2100',n:1});
  expect((await db.query(`SELECT revenue_transaction_id,payment_reference FROM invoices WHERE id='${kept}'`)).rows[0]).toEqual({revenue_transaction_id:payment,payment_reference:'pay_T11I8IXvlS0r6h'});
  expect((await db.query(`SELECT invoice_id,status FROM bookings`)).rows[0]).toEqual({invoice_id:kept,status:'confirmed'});
 });
 it('cancels 1140 while preserving both June 13 document totals and GST without refund or advance',async()=>{
  await db.exec(repair);
  expect((await db.query(`SELECT status,total::text,subtotal::text,cgst_total::text,sgst_total::text,invoice_date::text FROM invoices WHERE id='${duplicate}'`)).rows[0]).toEqual({status:'cancelled',total:'2100',subtotal:'1779.66',cgst_total:'160.17',sgst_total:'160.17',invoice_date:'2026-06-13'});
  expect((await db.query(`SELECT (SELECT count(*)::int FROM advance_transactions) credit,(SELECT count(*)::int FROM revenue_transactions WHERE transaction_type='refund') refunds`)).rows[0]).toEqual({credit:0,refunds:0});
 });
 it('replays without duplicating notes or changing money',async()=>{await db.exec(repair);const before=await snapshot();await db.exec(repair);expect(await snapshot()).toEqual(before);});
 for(const change of ["UPDATE invoices SET total=2200 WHERE invoice_number LIKE '%/1140'","UPDATE revenue_transactions SET gateway_payment_ref='different' WHERE transaction_type='guest_booking'",`INSERT INTO advance_transactions VALUES('${duplicate}')`]){
  it(`refuses changed evidence atomically: ${change}`,async()=>{await db.exec(change);const before=await snapshot();await db.exec('SAVEPOINT repair');await expect(db.exec(repair)).rejects.toThrow();await db.exec('ROLLBACK TO SAVEPOINT repair');expect(await snapshot()).toEqual(before);});
 }
});
