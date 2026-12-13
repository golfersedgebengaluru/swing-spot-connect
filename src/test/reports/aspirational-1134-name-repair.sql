-- Owner-approved naming only; the referenced Chennai invoice is not present.
-- Do not create a document, member account or financial entry.
DO $$
DECLARE company text; before_row jsonb;
BEGIN
 SELECT name INTO company FROM public.corporate_accounts
 WHERE id='a9be0411-535a-4702-8399-646bca000c7a' AND name='Aspirational Delights Digital Pvt Ltd';
 IF NOT FOUND THEN RAISE EXCEPTION 'Approved corporate account changed'; END IF;
 SELECT to_jsonb(r)-'guest_name'-'updated_at' INTO before_row FROM public.revenue_transactions r
 WHERE id='86245184-04b9-4794-af12-de0d1a87c89d' AND city='Chennai' AND amount=2700 AND currency='INR'
 AND status='confirmed' AND transaction_type='purchase' AND revenue_date='2026-06-12' AND user_id IS NULL AND booking_id IS NULL
 AND description='INV/FY2026-27/FY 2026-2027/1134 — Aspirational Delights Digital Pvt Ltd'
 AND (nullif(trim(guest_name),'') IS NULL OR guest_name=company) FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Approved revenue evidence changed'; END IF;
 UPDATE public.revenue_transactions SET guest_name=company
 WHERE id='86245184-04b9-4794-af12-de0d1a87c89d' AND guest_name IS DISTINCT FROM company;
 IF NOT EXISTS(SELECT 1 FROM public.revenue_transactions r WHERE id='86245184-04b9-4794-af12-de0d1a87c89d'
 AND guest_name=company AND to_jsonb(r)-'guest_name'-'updated_at'=before_row) THEN RAISE EXCEPTION 'Only corporate name may change'; END IF;
END $$;