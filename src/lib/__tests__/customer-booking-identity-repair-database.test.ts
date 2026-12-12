// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, afterEach, afterAll, describe, it, expect } from 'vitest';
const repair=readFileSync('src/test/reports/customer-booking-identity-repair.sql','utf8');
let db:PGlite;
beforeAll(async()=>{
 db=new PGlite();
 await db.exec(`CREATE TABLE profiles(id uuid,user_id uuid,display_name text,email text,phone text);
 CREATE TABLE revenue_transactions(id uuid,user_id uuid,booking_id uuid,city text,status text,amount numeric,currency text,revenue_date date);
 CREATE TABLE bookings(id uuid,user_id uuid,city text,status text);
 CREATE TABLE invoices(id uuid,revenue_transaction_id uuid,invoice_number text,customer_name text,total numeric,invoice_date date,city text,status text,customer_user_id uuid,customer_email text,customer_phone text);`);
 // Reuse the guarded repair's explicit evidence rows, not a separate mapping.
 const evidence=repair.match(/FOR e IN SELECT \* FROM \(VALUES([\s\S]*?)\) v\((.*?)\)/);
 if(!evidence) throw new Error('Repair evidence missing');
 const cte=`WITH e(${evidence[2]}) AS (VALUES ${evidence[1]})`;
 await db.exec(`${cte} INSERT INTO profiles SELECT profile,NULL,name,email,phone FROM e;
 ${cte} INSERT INTO revenue_transactions SELECT revenue,old_identity,booking,'Bengaluru','confirmed',amount,'INR',day FROM e;
 ${cte} INSERT INTO bookings SELECT booking,old_identity,'Bengaluru','confirmed' FROM e;
 ${cte} INSERT INTO invoices SELECT invoice,revenue,'INV/25-26/FY 2026-2027/'||number,name,amount,day,'Bengaluru','issued',old_identity,email,phone FROM e;`);
},30000);
beforeEach(async()=>{await db.exec('BEGIN');});afterEach(async()=>{await db.exec('ROLLBACK');});afterAll(async()=>{await db?.close();});
async function snapshot(){return (await db.query(`SELECT (SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM revenue_transactions r) revenue,(SELECT jsonb_agg(to_jsonb(i) ORDER BY id) FROM invoices i) invoices,(SELECT jsonb_agg(to_jsonb(b) ORDER BY id) FROM bookings b) bookings`)).rows;}
describe('approved customer booking identity cleanup',()=>{
 for(const [name,number,amount] of [['Rahul Malvi','1001','2400'],['Lipika','1011','2400'],['Ashwin','1120','1200']]){
  it(`links ${name} invoice ${number} and its booking/revenue to the existing profile`,async()=>{
   await db.exec(repair);
   const row=(await db.query(`SELECT i.customer_user_id=p.id invoice_link,r.user_id=p.id revenue_link,b.user_id=p.id booking_link,i.total::text total FROM invoices i JOIN revenue_transactions r ON r.id=i.revenue_transaction_id JOIN bookings b ON b.id=r.booking_id JOIN profiles p ON p.display_name=i.customer_name WHERE i.customer_name='${name}'`)).rows[0];
   expect(row).toEqual({invoice_link:true,revenue_link:true,booking_link:true,total:amount});
  });
 }
 it('preserves every financial value, document date and number',async()=>{
  const before=(await db.query('SELECT invoice_number,total::text,invoice_date::text,status FROM invoices ORDER BY id')).rows;
  await db.exec(repair);expect((await db.query('SELECT invoice_number,total::text,invoice_date::text,status FROM invoices ORDER BY id')).rows).toEqual(before);
  expect((await db.query('SELECT sum(amount)::text total,count(*)::int entries FROM revenue_transactions')).rows[0]).toEqual({total:'6000',entries:3});
 });
 it('is replay-safe',async()=>{await db.exec(repair);const before=await snapshot();await db.exec(repair);expect(await snapshot()).toEqual(before);});
 for(const change of ["UPDATE invoices SET customer_phone='1111111111' WHERE customer_name='Ashwin'","INSERT INTO profiles SELECT '00000000-0000-0000-0000-000000000099',NULL,'Another Ashwin',NULL,phone FROM profiles WHERE display_name='Ashwin'","UPDATE revenue_transactions SET amount=2500 WHERE amount=2400"]){
  it(`refuses changed or ambiguous evidence atomically: ${change}`,async()=>{
   await db.exec(change);const before=await snapshot();await db.exec('SAVEPOINT repair');await expect(db.exec(repair)).rejects.toThrow();await db.exec('ROLLBACK TO SAVEPOINT repair');expect(await snapshot()).toEqual(before);
  });
 }
});
