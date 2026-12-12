// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll,beforeEach,afterEach,afterAll,it,expect } from 'vitest';
let db:PGlite;
const sql=readFileSync('src/test/reports/corporate-billing-names.sql','utf8');
const company='a9be0411-535a-4702-8399-646bca000c7a';
const revenue='87f9a488-739b-418c-ad21-89551eae71b6';
const invoice='6dc921d7-a3c1-4838-8420-5a6ba5f19ba1';
const booking='00000000-0000-0000-0000-000000000001';
beforeAll(async()=>{
 db=new PGlite();
 await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;
 CREATE TABLE corporate_accounts(id uuid,name text);
 CREATE TABLE bookings(id uuid,city text,corporate_account_id uuid,corporate_invoice_id uuid,invoice_id uuid);
 CREATE TABLE invoices(id uuid,city text,invoice_type text,customer_name text,revenue_transaction_id uuid,total numeric);
 CREATE TABLE revenue_transactions(id uuid,city text,user_id uuid,guest_name text,booking_id uuid,original_transaction_id uuid,amount numeric);
 INSERT INTO corporate_accounts VALUES('${company}','Aspirational Delights Digital Pvt Ltd');`);
},30000);
beforeEach(async()=>{await db.exec('BEGIN');});afterEach(async()=>{await db.exec('ROLLBACK');});afterAll(async()=>{await db?.close();});
async function seed(name:string|null=null,user:string|null=null){
 await db.query('INSERT INTO revenue_transactions VALUES($1,\'Chennai\',$2,$3,NULL,NULL,9900)',[revenue,user,name]);
 await db.query('INSERT INTO invoices VALUES($1,\'Chennai\',\'invoice\',\'Aspirational Delights Digital Pvt Ltd\',$2,9900)',[invoice,revenue]);
}
async function row(){
 const result=(await db.query<{guest_name:string|null;user_id:string|null;amount:string}>('SELECT guest_name,user_id,amount::text amount FROM revenue_transactions WHERE id=$1',[revenue])).rows[0];
 if(!result) throw new Error('Expected revenue fixture');
 return result;
}
it('fills Aspirational unnamed revenue from its corporate invoice without changing amount or user',async()=>{
 await seed();await db.exec(sql);expect(await row()).toEqual({guest_name:'Aspirational Delights Digital Pvt Ltd',user_id:null,amount:'9900'});
 expect((await db.query('SELECT customer_name,total::text total FROM invoices')).rows[0]).toEqual({customer_name:'Aspirational Delights Digital Pvt Ltd',total:'9900'});
});
it('preserves an existing personal name',async()=>{await seed('Prashanth');await db.exec(sql);expect((await row()).guest_name).toBe('Prashanth');});
it('does not rename an attributed member',async()=>{await seed(null,booking);await db.exec(sql);expect((await row()).guest_name).toBeNull();});
it('fills names when the corporate invoice arrives after the revenue',async()=>{
 await db.exec(sql);await seed();expect((await row()).guest_name).toBe('Aspirational Delights Digital Pvt Ltd');
});
it('uses the explicitly billed corporate booking for future entries',async()=>{
 await db.exec(sql);await db.exec(`INSERT INTO bookings VALUES('${booking}','Chennai','${company}',NULL,NULL);
 INSERT INTO revenue_transactions VALUES('${revenue}','Chennai',NULL,NULL,'${booking}',NULL,2100)`);
 expect((await row()).guest_name).toBe('Aspirational Delights Digital Pvt Ltd');
});
it('does not guess when companies have conflicting billing evidence',async()=>{
 await seed();await db.exec(`INSERT INTO corporate_accounts VALUES('${booking}','Aspirational Delights Digital Pvt Ltd')`);
 await db.exec(sql);expect((await row()).guest_name).toBeNull();
});
it('does not use an invoice from another city',async()=>{
 await seed();await db.exec("UPDATE invoices SET city='Bengaluru'");await db.exec(sql);expect((await row()).guest_name).toBeNull();
});
it('does not expose company lookup to member or anonymous callers',async()=>{
 await db.exec(sql);expect((await db.query("SELECT has_function_privilege('authenticated','resolve_corporate_revenue_name(uuid,uuid,text,uuid)','EXECUTE') member,has_function_privilege('anon','resolve_corporate_revenue_name(uuid,uuid,text,uuid)','EXECUTE') anon")).rows[0]).toEqual({member:false,anon:false});
});
