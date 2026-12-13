// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { it, expect } from 'vitest';
const repair=readFileSync('src/test/reports/aspirational-1134-name-repair.sql','utf8');
async function fixture() {
 const db=new PGlite();
 await db.exec(`CREATE TABLE corporate_accounts(id uuid,name text);
 CREATE TABLE revenue_transactions(id uuid,city text,amount numeric,currency text,status text,transaction_type text,revenue_date date,user_id uuid,booking_id uuid,description text,guest_name text,updated_at timestamptz);
 INSERT INTO corporate_accounts VALUES('a9be0411-535a-4702-8399-646bca000c7a','Aspirational Delights Digital Pvt Ltd');
 INSERT INTO revenue_transactions VALUES('86245184-04b9-4794-af12-de0d1a87c89d','Chennai',2700,'INR','confirmed','purchase','2026-06-12',NULL,NULL,'INV/FY2026-27/FY 2026-2027/1134 — Aspirational Delights Digital Pvt Ltd',NULL,now());`);
 return db;
}
it('names the approved ₹2700 company sale without changing any other values and is replay-safe',async()=>{
 const db=await fixture();
 try {
 const before=(await db.query(`SELECT to_jsonb(r)-'guest_name' row FROM revenue_transactions r`)).rows;
 await db.exec(repair);
 expect((await db.query('SELECT guest_name FROM revenue_transactions')).rows).toEqual([{guest_name:'Aspirational Delights Digital Pvt Ltd'}]);
 expect((await db.query(`SELECT to_jsonb(r)-'guest_name' row FROM revenue_transactions r`)).rows).toEqual(before);
 await db.exec(repair);
 expect((await db.query(`SELECT to_jsonb(r)-'guest_name' row FROM revenue_transactions r`)).rows).toEqual(before);
 } finally {await db.close();}
},30000);
it('refuses to overwrite a known individual name',async()=>{
 const db=await fixture();try {await db.exec("UPDATE revenue_transactions SET guest_name='Known individual'");await expect(db.exec(repair)).rejects.toThrow('Approved revenue evidence changed');}finally{await db.close();}
},30000);