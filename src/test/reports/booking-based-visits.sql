-- A visit is a confirmed booking that has started, regardless of payment method.
-- Keep the existing signature so every reporting caller uses the same rule.
CREATE OR REPLACE FUNCTION public.customer_report_visit(_status text, _start timestamptz, _billing text, _invoice uuid, _hours_paid boolean, _as_of timestamptz)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT coalesce(_status='confirmed' AND _start<=_as_of,false)
$$;

ALTER TABLE public.hours_transactions ADD COLUMN booking_linked_by uuid;
ALTER TABLE public.hours_transactions ADD COLUMN booking_linked_at timestamptz;

-- Direct browser balance writes can otherwise commit before a rejected history write.
CREATE OR REPLACE FUNCTION public.guard_staff_hours_balance_write() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF current_user IN ('authenticated','anon') THEN
  RAISE EXCEPTION 'Use the authorized hours adjustment or Manual Booking' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER staff_hours_balance_atomic BEFORE INSERT OR UPDATE ON public.member_hours
FOR EACH ROW EXECUTE FUNCTION public.guard_staff_hours_balance_write();

CREATE OR REPLACE FUNCTION public.guard_booking_hours_deduction() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.type='deduction' THEN
  IF TG_OP='INSERT' OR OLD.type IS DISTINCT FROM NEW.type THEN
   IF NEW.booking_id IS NULL THEN RAISE EXCEPTION 'Session hours must be recorded through Manual Booking'; END IF;
  END IF;
  IF current_user IN ('authenticated','anon') THEN
   RAISE EXCEPTION 'Use Manual Booking or the authorized historical booking link' USING ERRCODE='42501';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER booking_hours_deduction_link BEFORE INSERT OR UPDATE ON public.hours_transactions
FOR EACH ROW EXECUTE FUNCTION public.guard_booking_hours_deduction();

CREATE OR REPLACE FUNCTION public.admin_adjust_member_hours(_profile_id uuid,_city text,_action text,_hours numeric,_reason text,_note text,_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.profiles; m public.member_hours; h public.hours_transactions; uid uuid; n integer;
BEGIN
 IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'site_admin')) OR _city IS NULL OR NOT coalesce(public.has_city_access(auth.uid(),_city),false) THEN
  RAISE EXCEPTION 'Location administrator access required' USING ERRCODE='42501';
 END IF;
 SELECT * INTO p FROM public.profiles WHERE id=_profile_id;
 IF p.id IS NULL OR NOT (coalesce(p.preferred_city=_city,false) OR EXISTS(SELECT 1 FROM public.bookings b WHERE b.user_id IN(p.id,p.user_id) AND b.city=_city)) THEN
  RAISE EXCEPTION 'Customer is outside the selected location' USING ERRCODE='42501';
 END IF;
 IF _action IS NULL OR _action NOT IN ('purchase','adjustment','correction_debit') OR _hours IS NULL OR _hours<=0 OR _hours::text IN ('NaN','Infinity','-Infinity') OR nullif(trim(_reason),'') IS NULL OR nullif(trim(_note),'') IS NULL OR _request_id IS NULL THEN
  RAISE EXCEPTION 'Positive hours, correction reason and note required';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('hours-adjust:'||p.id::text,0));
 uid:=coalesce(p.user_id,p.id);
 SELECT count(*) INTO n FROM public.member_hours WHERE user_id IN(p.id,p.user_id);
 IF n>1 THEN RAISE EXCEPTION 'Multiple hours balances require review'; END IF;
 SELECT * INTO m FROM public.member_hours WHERE user_id IN(p.id,p.user_id) FOR UPDATE;
 IF m.id IS NOT NULL THEN uid:=m.user_id; END IF;
 SELECT * INTO h FROM public.hours_transactions WHERE id=_request_id;
 IF h.id IS NOT NULL THEN
  IF h.user_id<>uid OR h.hours<>(CASE WHEN _action='correction_debit' THEN -_hours ELSE _hours END) OR h.type<>(CASE WHEN _action='purchase' THEN 'purchase' ELSE 'adjustment' END) OR h.reason<>trim(_reason) OR h.note<>trim(_note) OR h.created_by IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Adjustment reference already used'; END IF;
  RETURN jsonb_build_object('id',h.id,'replayed',true);
 END IF;
 IF _action='correction_debit' AND coalesce(m.hours_purchased,0)-coalesce(m.hours_used,0)<_hours THEN RAISE EXCEPTION 'Insufficient hours balance'; END IF;
 IF m.id IS NULL THEN
  INSERT INTO public.member_hours(user_id,hours_purchased,hours_used) VALUES(uid,_hours,0) RETURNING * INTO m;
 ELSIF _action='correction_debit' THEN
  UPDATE public.member_hours SET hours_used=hours_used+_hours WHERE id=m.id RETURNING * INTO m;
 ELSE
  UPDATE public.member_hours SET hours_purchased=hours_purchased+_hours WHERE id=m.id RETURNING * INTO m;
 END IF;
 INSERT INTO public.hours_transactions(id,user_id,type,hours,reason,note,created_by)
 VALUES(_request_id,uid,CASE WHEN _action='purchase' THEN 'purchase' ELSE 'adjustment' END,CASE WHEN _action='correction_debit' THEN -_hours ELSE _hours END,trim(_reason),trim(_note),auth.uid());
 RETURN jsonb_build_object('id',_request_id,'remaining',m.hours_purchased-m.hours_used,'replayed',false);
END $$;
REVOKE ALL ON FUNCTION public.admin_adjust_member_hours(uuid,text,text,numeric,text,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_adjust_member_hours(uuid,text,text,numeric,text,text,uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.admin_hours_booking_review(_profile_id uuid,_city text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.profiles; result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'site_admin')) THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 SELECT * INTO p FROM public.profiles WHERE id=_profile_id;
 IF p.id IS NULL OR (_city IS NOT NULL AND NOT public.has_city_access(auth.uid(),_city)) OR NOT (public.has_role(auth.uid(),'admin') OR coalesce(public.has_city_access(auth.uid(),p.preferred_city),false) OR EXISTS(SELECT 1 FROM public.bookings b WHERE b.user_id IN(p.id,p.user_id) AND public.has_city_access(auth.uid(),b.city))) THEN RAISE EXCEPTION 'Customer access denied' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('transactions',coalesce((SELECT jsonb_agg(to_jsonb(h) ORDER BY h.created_at DESC) FROM public.hours_transactions h WHERE h.user_id IN(p.id,p.user_id) AND (h.booking_id IS NULL OR EXISTS(SELECT 1 FROM public.bookings b WHERE b.id=h.booking_id AND public.has_city_access(auth.uid(),b.city) AND (_city IS NULL OR b.city=_city)))),'[]'::jsonb),
 'bookings',coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id,'start_time',b.start_time,'city',b.city,'session_type',b.session_type,'expected_hours',round(b.duration_minutes/60.0*CASE WHEN b.session_type='coaching' THEN coalesce(bay.coaching_hours,1) ELSE coalesce(nullif(bay.member_hours_rate,0),1) END,2),'service_date',(b.start_time AT TIME ZONE coalesce(nullif(bc.timezone,''),'UTC'))::date) ORDER BY b.start_time DESC)
 FROM public.bookings b JOIN public.bays bay ON bay.id=b.bay_id LEFT JOIN public.bay_config bc ON bc.city=b.city
 WHERE b.user_id IN(p.id,p.user_id) AND b.status='confirmed' AND b.start_time<=now() AND b.billing_status='immediate' AND b.invoice_id IS NULL AND (b.session_type='coaching' OR bay.member_hours_enabled IS DISTINCT FROM false) AND public.has_city_access(auth.uid(),b.city) AND (_city IS NULL OR b.city=_city)
 AND NOT EXISTS(SELECT 1 FROM public.hours_transactions h WHERE h.booking_id=b.id)
 AND NOT EXISTS(SELECT 1 FROM public.revenue_transactions r WHERE r.booking_id=b.id AND r.status='confirmed' AND r.amount>0)),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_hours_booking_review(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_hours_booking_review(uuid,text) TO authenticated,service_role;

-- Staff explicitly confirm the existing deduction belongs to this session.
-- Never charge the balance again or infer a booking from notes/dates alone.
CREATE OR REPLACE FUNCTION public.admin_link_hours_booking(_transaction_id uuid,_booking_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE h public.hours_transactions; b public.bookings; p public.profiles; n integer; expected numeric; zone text;
BEGIN
 IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'site_admin')) THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501'; END IF;
 SELECT * INTO b FROM public.bookings WHERE id=_booking_id FOR UPDATE;
 IF b.id IS NULL OR NOT public.has_city_access(auth.uid(),b.city) THEN RAISE EXCEPTION 'Booking location access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO h FROM public.hours_transactions WHERE id=_transaction_id FOR UPDATE;
 SELECT count(*) INTO n FROM public.profiles WHERE h.user_id IN(id,user_id) AND b.user_id IN(id,user_id);
 SELECT * INTO p FROM public.profiles WHERE h.user_id IN(id,user_id) AND b.user_id IN(id,user_id);
 IF h.id IS NULL OR h.type<>'deduction' OR n<>1 THEN RAISE EXCEPTION 'Deduction and booking must belong to one customer'; END IF;
 IF h.booking_id=b.id THEN RETURN; END IF;
 IF h.booking_id IS NOT NULL THEN RAISE EXCEPTION 'Deduction already linked'; END IF;
 IF b.status<>'confirmed' OR b.start_time>now() OR b.billing_status IS DISTINCT FROM 'immediate' OR b.invoice_id IS NOT NULL OR EXISTS(SELECT 1 FROM public.revenue_transactions r WHERE r.booking_id=b.id AND r.status='confirmed' AND r.amount>0) THEN RAISE EXCEPTION 'Select a past confirmed booking without a money payment'; END IF;
 IF EXISTS(SELECT 1 FROM public.hours_transactions WHERE booking_id=b.id) THEN RAISE EXCEPTION 'Booking already has hours history'; END IF;
 SELECT round(b.duration_minutes/60.0*CASE WHEN b.session_type='coaching' THEN coalesce(bay.coaching_hours,1) ELSE coalesce(nullif(bay.member_hours_rate,0),1) END,2) INTO expected FROM public.bays bay WHERE bay.id=b.bay_id AND (b.session_type='coaching' OR bay.member_hours_enabled IS DISTINCT FROM false);
 SELECT coalesce(nullif(timezone,''),'UTC') INTO zone FROM public.bay_config WHERE city=b.city;
 IF expected IS NULL OR h.hours<>expected OR (h.service_date IS NOT NULL AND h.service_date<>(b.start_time AT TIME ZONE coalesce(zone,'UTC'))::date) THEN RAISE EXCEPTION 'Hours or service date do not match the booking'; END IF;
 UPDATE public.hours_transactions SET booking_id=b.id,booking_linked_by=auth.uid(),booking_linked_at=now() WHERE id=h.id;
END $$;
REVOKE ALL ON FUNCTION public.admin_link_hours_booking(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_link_hours_booking(uuid,uuid) TO authenticated,service_role;
