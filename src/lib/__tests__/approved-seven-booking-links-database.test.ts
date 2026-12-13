// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const repair = readFileSync('src/test/reports/approved-seven-booking-links.sql', 'utf8');
let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE TABLE profiles(id uuid,user_id uuid,display_name text,phone text);
    CREATE TABLE bookings(id uuid,user_id uuid,city text,status text,start_time timestamptz,end_time timestamptz,note text,updated_at timestamptz);
    CREATE TABLE revenue_transactions(id uuid,user_id uuid,amount numeric);
    CREATE TABLE invoices(id uuid,customer_user_id uuid,total numeric);
    CREATE TABLE hours_transactions(id uuid,user_id uuid,hours numeric);`);
  const evidence = repair.match(/FOR e IN SELECT \* FROM \(VALUES([\s\S]*?)\) v\((.*?)\)/);
  if (!evidence) throw new Error('Repair evidence missing');
  const cte = `WITH e(${evidence[2]}) AS (VALUES ${evidence[1]})`;
  await db.exec(`${cte} INSERT INTO profiles SELECT DISTINCT profile,CASE WHEN name='V C Karthic' THEN '19aa1c4e-3674-4bc1-9e4f-35d7998a736f'::uuid END,name,phone FROM e;
    ${cte} INSERT INTO bookings SELECT booking,old_identity,city,'confirmed',start_time,end_time,note,now() FROM e;
    INSERT INTO profiles VALUES('b96e8a16-744a-45c5-956f-ea32c6cb883c',NULL,'Sreekesh Pai',NULL);
    INSERT INTO revenue_transactions VALUES('00000000-0000-0000-0000-000000000001',NULL,1300);
    INSERT INTO invoices VALUES('00000000-0000-0000-0000-000000000001',NULL,1300);
    INSERT INTO hours_transactions VALUES('00000000-0000-0000-0000-000000000001',NULL,2);`);
}, 30000);
beforeEach(async () => { await db.exec('BEGIN'); });
afterEach(async () => { await db.exec('ROLLBACK'); });
afterAll(async () => { await db?.close(); });
async function snapshot() {
  return (await db.query(`SELECT
    (SELECT jsonb_agg(to_jsonb(b) ORDER BY id) FROM bookings b) bookings,
    (SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM revenue_transactions r) revenue,
    (SELECT jsonb_agg(to_jsonb(i) ORDER BY id) FROM invoices i) invoices,
    (SELECT jsonb_agg(to_jsonb(h) ORDER BY id) FROM hours_transactions h) hours`)).rows;
}
describe('seven owner-approved booking links', () => {
  for (const name of ['Swetha Chawla Punwani', 'MURUGAN coach', 'Sreekesh Pai']) {
    it(`links the phone-matched ${name} profile to exactly one booking`, async () => {
      await db.exec(repair);
      const result = await db.query(`SELECT count(*)::int visits FROM bookings b JOIN profiles p ON b.user_id=coalesce(p.user_id,p.id) WHERE p.display_name=$1 AND p.phone IS NOT NULL AND b.status='confirmed'`, [name]);
      expect(result.rows[0]).toEqual({ visits: 1 });
    });
  }
  it('links all four Bengaluru sessions to V C Karthic’s existing account', async () => {
    await db.exec(repair);
    expect((await db.query(`SELECT count(*)::int visits FROM bookings WHERE city='Bengaluru' AND user_id='19aa1c4e-3674-4bc1-9e4f-35d7998a736f' AND status='confirmed'`)).rows[0]).toEqual({ visits: 4 });
  });
  it('does not link the other same-name Sreekesh profile', async () => {
    await db.exec(repair);
    expect((await db.query(`SELECT count(*)::int visits FROM bookings WHERE user_id='b96e8a16-744a-45c5-956f-ea32c6cb883c'`)).rows[0]).toEqual({ visits: 0 });
  });
  it('preserves booking times/status/notes and all financial and hours records', async () => {
    const before = await snapshot();
    const bookings = (await db.query(`SELECT to_jsonb(b)-'user_id' row FROM bookings b ORDER BY id`)).rows;
    await db.exec(repair);
    const after = await snapshot();
    expect(after.map(({ bookings: _bookings, ...rest }) => rest)).toEqual(before.map(({ bookings: _bookings, ...rest }) => rest));
    expect((await db.query(`SELECT to_jsonb(b)-'user_id' row FROM bookings b ORDER BY id`)).rows).toEqual(bookings);
  });
  it('is safe to replay without adding visits', async () => {
    await db.exec(repair);
    const before = await snapshot();
    await db.exec(repair);
    expect(await snapshot()).toEqual(before);
  });
  for (const [reason, change] of [
    ['a booking was cancelled', "UPDATE bookings SET status='cancelled' WHERE id='e7cbe40f-9a85-4437-901c-24e422f990ed'"],
    ['phone evidence changed', "UPDATE profiles SET phone='1111111111' WHERE display_name='MURUGAN coach'"],
    ['a second profile matches the phone', "UPDATE profiles SET phone='9961991554' WHERE id='b96e8a16-744a-45c5-956f-ea32c6cb883c'"],
    ['the booking already belongs to someone else', "UPDATE bookings SET user_id='b96e8a16-744a-45c5-956f-ea32c6cb883c' WHERE city='Bengaluru'"],
    ['a session time changed', "UPDATE bookings SET end_time=end_time+interval '1 hour' WHERE city='Bengaluru'"],
  ]) {
    it(`refuses the whole repair when ${reason}`, async () => {
      await db.exec(change);
      const before = await snapshot();
      await db.exec('SAVEPOINT repair');
      await expect(db.exec(repair)).rejects.toThrow();
      await db.exec('ROLLBACK TO SAVEPOINT repair');
      expect(await snapshot()).toEqual(before);
    });
  }
});