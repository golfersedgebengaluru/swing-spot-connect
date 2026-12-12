-- Approved 12 December: three verified customer links only. No financial edits.
DO $$
DECLARE e record; target uuid; candidates integer;
BEGIN
 FOR e IN SELECT * FROM (VALUES
 ('d5371d47-3e44-4e25-b40e-91489a86ad51'::uuid,'abfeb1ad-4314-42dc-b6b5-774f153a4ca8'::uuid,'dbde3391-1f14-4b41-b076-1a9633a26879'::uuid,'b2f36835-e1ab-4d4b-b2b3-96da1479aab9'::uuid,'c2d24b67-f1ee-482c-813b-d52e1aaf799e'::uuid,'1001','Rahul Malvi',2400::numeric,'2026-04-01'::date,'rmalvi@gmail.com',NULL::text),
 ('283637e0-462b-4edd-82a4-e998444001a8','1081f61f-15db-47d7-85e4-a0a057524609','02ea5573-ab61-4176-ae56-30c43a45cddc','b1e97104-3c5c-4c8f-a09c-70d090713f20','70ba4146-3a22-44d4-8ba6-40dee5e9144e','1011','Lipika',2400,'2026-04-06',NULL,'7483781701'),
 ('4502f0c2-d91c-4bbb-b94a-397473616b27','2e41e908-4fd2-4fff-9f1c-5fa9ca34d41f','a0396ea0-d01f-4e4a-bbac-f6ff1c763a20','7351ba3b-51df-4fce-a573-e93ada440a51','00000000-0000-0000-0000-000000000000','1120','Ashwin',1200,'2026-06-02',NULL,'9959631336')
 ) v(revenue,booking,invoice,profile,old_identity,number,name,amount,day,email,phone)
 LOOP
 SELECT count(*),min(p.id::text)::uuid INTO candidates,target FROM public.profiles p
 WHERE (e.email IS NOT NULL AND lower(trim(p.email))=e.email) OR (e.phone IS NOT NULL AND right(regexp_replace(p.phone,'[^0-9]','','g'),10)=e.phone);
 IF candidates<>1 OR target<>e.profile OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=target AND display_name=e.name) THEN RAISE EXCEPTION 'Customer evidence changed for %',e.name; END IF;
 PERFORM 1 FROM public.revenue_transactions WHERE id=e.revenue FOR UPDATE;
 PERFORM 1 FROM public.bookings WHERE id=e.booking FOR UPDATE;
 PERFORM 1 FROM public.invoices WHERE id=e.invoice FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM public.revenue_transactions WHERE id=e.revenue AND booking_id=e.booking AND city='Bengaluru' AND status='confirmed' AND amount=e.amount AND currency='INR' AND revenue_date=e.day AND (user_id IS NULL OR user_id IN(e.old_identity,e.profile)))
 OR NOT EXISTS(SELECT 1 FROM public.bookings WHERE id=e.booking AND city='Bengaluru' AND status='confirmed' AND user_id IN(e.old_identity,e.profile))
 OR NOT EXISTS(SELECT 1 FROM public.invoices WHERE id=e.invoice AND revenue_transaction_id=e.revenue AND invoice_number='INV/25-26/FY 2026-2027/'||e.number AND customer_name=e.name AND total=e.amount AND invoice_date=e.day AND city='Bengaluru' AND status='issued' AND (customer_user_id IS NULL OR customer_user_id IN(e.old_identity,e.profile)) AND ((e.email IS NOT NULL AND lower(trim(customer_email))=e.email) OR (e.phone IS NOT NULL AND right(regexp_replace(customer_phone,'[^0-9]','','g'),10)=e.phone)))
 OR EXISTS(SELECT 1 FROM public.profiles WHERE (id=e.old_identity OR user_id=e.old_identity) AND id<>e.profile) THEN RAISE EXCEPTION 'Booking or invoice evidence changed for %',e.name; END IF;
 UPDATE public.revenue_transactions SET user_id=e.profile WHERE id=e.revenue AND user_id IS DISTINCT FROM e.profile;
 UPDATE public.bookings SET user_id=e.profile WHERE id=e.booking AND user_id IS DISTINCT FROM e.profile;
 UPDATE public.invoices SET customer_user_id=e.profile WHERE id=e.invoice AND customer_user_id IS DISTINCT FROM e.profile;
 END LOOP;
END $$;
