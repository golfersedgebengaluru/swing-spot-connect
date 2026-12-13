-- Approved 13 December: booking ownership only. No invoice, ledger, hours or time edits.
-- V C Karthic's Bengaluru sessions belong to his existing Chennai account, per owner confirmation.
DO $$
DECLARE e record; p public.profiles%ROWTYPE; target uuid; candidates integer;
 before_booking jsonb; before_finance text;
BEGIN
 SELECT md5(coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.id)::text,'')) INTO before_finance
 FROM public.revenue_transactions r;
 FOR e IN SELECT * FROM (VALUES
 ('e0aac916-872b-4a9c-aadb-d261b653795c'::uuid,'3bf683cb-ca9e-48f3-8d29-99b156a649ff'::uuid,'00000000-0000-0000-0000-000000000000'::uuid,'Swetha Chawla Punwani','9840861406'::text,'Chennai','2026-05-30T11:30:00Z'::timestamptz,'2026-05-30T13:30:00Z'::timestamptz,'Guest: Swetha Chawla Punwani | null | +91 91 98408 61406'),
 ('7c1fa8be-3886-4b88-b099-a5a9f1d44577','50079b60-242d-48f2-b413-e47659c5c857','00000000-0000-0000-0000-000000000000','MURUGAN coach','9840357203','Chennai','2026-06-05T19:30:00Z','2026-06-05T20:30:00Z','Guest: MURUGAN | null | +91 9840357203'),
 ('d9e66aeb-e38f-4ac5-9d93-fbc7cf33f2ad','9601f3f5-9191-48e5-9aca-5c1563e59556','00000000-0000-0000-0000-000000000000','Sreekesh Pai','9961991554','Chennai','2026-06-06T06:30:00Z','2026-06-06T07:30:00Z','Guest: Sreekesh Pai | null | +91 99619 91554'),
 ('cfaa3ef5-0576-4da0-b696-9d3ecd565a7a','7938fc71-a948-4e06-a7ce-27349a8e4809','75bba03c-6825-4e7b-b8b9-f12b4ed7fc95','V C Karthic',NULL,'Bengaluru','2026-10-26T04:30:00Z','2026-10-26T05:00:00Z','Guest: V C Karthic | null | null'),
 ('1c68b858-95d5-4253-9ce4-776bc1724f97','7938fc71-a948-4e06-a7ce-27349a8e4809','75bba03c-6825-4e7b-b8b9-f12b4ed7fc95','V C Karthic',NULL,'Bengaluru','2026-10-27T04:30:00Z','2026-10-27T05:00:00Z','Guest: V C Karthic | null | null'),
 ('1934742c-ce6e-4006-a501-c1a4d26238a2','7938fc71-a948-4e06-a7ce-27349a8e4809','75bba03c-6825-4e7b-b8b9-f12b4ed7fc95','V C Karthic',NULL,'Bengaluru','2026-10-29T04:30:00Z','2026-10-29T05:00:00Z','Guest: V C Karthic | null | null'),
 ('e7cbe40f-9a85-4437-901c-24e422f990ed','7938fc71-a948-4e06-a7ce-27349a8e4809','75bba03c-6825-4e7b-b8b9-f12b4ed7fc95','V C Karthic',NULL,'Bengaluru','2026-11-10T04:30:00Z','2026-11-10T05:00:00Z','Guest: V C Karthic | null | null')
 ) v(booking,profile,old_identity,name,phone,city,start_time,end_time,note)
 LOOP
 SELECT * INTO p FROM public.profiles WHERE id=e.profile FOR UPDATE;
 IF NOT FOUND OR p.display_name<>e.name THEN RAISE EXCEPTION 'Approved profile changed for %',e.name; END IF;
 target:=coalesce(p.user_id,p.id);
 IF e.phone IS NOT NULL THEN
 SELECT count(*) INTO candidates FROM public.profiles WHERE right(regexp_replace(coalesce(phone,''),'[^0-9]','','g'),10)=e.phone;
 IF candidates<>1 OR right(regexp_replace(coalesce(p.phone,''),'[^0-9]','','g'),10)<>e.phone
 OR right(regexp_replace(e.note,'[^0-9]','','g'),10)<>e.phone THEN RAISE EXCEPTION 'Phone evidence changed for %',e.name; END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE id<>p.id AND (id=target OR user_id=target OR id=e.old_identity OR user_id=e.old_identity)) THEN RAISE EXCEPTION 'Conflicting identity for %',e.name; END IF;
 SELECT to_jsonb(b)-'user_id'-'updated_at' INTO before_booking FROM public.bookings b
 WHERE id=e.booking AND city=e.city AND status='confirmed' AND start_time=e.start_time AND end_time=e.end_time AND note=e.note
 AND user_id IN(e.old_identity,p.id,target) FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Booking evidence changed for %',e.name; END IF;
 UPDATE public.bookings SET user_id=target WHERE id=e.booking AND user_id IS DISTINCT FROM target;
 IF NOT EXISTS(SELECT 1 FROM public.bookings b WHERE id=e.booking AND user_id=target AND to_jsonb(b)-'user_id'-'updated_at'=before_booking) THEN RAISE EXCEPTION 'Non-identity booking change for %',e.name; END IF;
 END LOOP;
 IF before_finance IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.id)::text,'')) FROM public.revenue_transactions r) THEN RAISE EXCEPTION 'Revenue must remain unchanged'; END IF;
END $$;