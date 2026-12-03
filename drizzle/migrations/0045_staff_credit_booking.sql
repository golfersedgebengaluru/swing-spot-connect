DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.finalize_credit_booking(text,text)'::regprocedure);
 d:=replace(d,'bay:=p.bay_id;','bay:=p.bay_id; IF c.payload ? ''staff_actor'' AND NOT(public.is_admin_or_site_admin((c.payload->>''staff_actor'')::uuid) AND public.has_city_access((c.payload->>''staff_actor'')::uuid,p.city)) THEN RAISE EXCEPTION ''Administrator city access required''; END IF;');
 d:=replace(d,'IF EXISTS(SELECT 1 FROM public.bay_config WHERE city=p.city AND availability_source=''app'') THEN','IF c.payload->>''parent_booking_id'' IS NOT NULL THEN IF NOT EXISTS(SELECT 1 FROM public.bookings parent WHERE parent.id=(c.payload->>''parent_booking_id'')::uuid AND parent.city=p.city AND parent.bay_id=p.bay_id AND parent.start_time=p.start_time AND parent.end_time=p.end_time AND parent.status IN (''confirmed'',''pending'')) THEN RAISE EXCEPTION ''Participant booking does not match its parent''; END IF; ELSIF EXISTS(SELECT 1 FROM public.bay_config WHERE city=p.city AND availability_source=''app'') THEN');
 d:=replace(d,'(SELECT bay_type FROM public.bays WHERE id=p.bay_id)','(CASE WHEN c.payload ? ''staff_actor'' THEN NULL ELSE (SELECT bay_type FROM public.bays WHERE id=p.bay_id) END)');
 d:=replace(d,'num_players,bay_id,note)','num_players,bay_id,note,parent_booking_id)');
 d:=replace(d,'''confirmed'',p.session_type,p.num_players,bay,''[Paid using customer credit]'')','CASE WHEN c.payload->>''staff_backdated''=''true'' THEN ''completed'' ELSE ''confirmed'' END,p.session_type,p.num_players,bay,''[Paid using customer credit]'',(c.payload->>''parent_booking_id'')::uuid)');
 EXECUTE d;
END $$;
CREATE OR REPLACE FUNCTION public.create_staff_credit_booking(p_actor uuid,p_request uuid,p_customer uuid,p_bay uuid,p_start timestamptz,p_end timestamptz,p_session text,p_count integer,p_total numeric,p_credit numeric,p_currency text,p_method text,p_reference text DEFAULT NULL,p_parent uuid DEFAULT NULL,p_backdated boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE bay public.bays; c jsonb; payload jsonb; order_id text; minutes integer; k uuid;
BEGIN
 SELECT * INTO bay FROM public.bays WHERE id=p_bay;
 IF NOT FOUND OR p_actor IS NULL OR NOT(public.is_admin_or_site_admin(p_actor) AND public.has_city_access(p_actor,bay.city)) THEN RAISE EXCEPTION 'Administrator city access required'; END IF;
 IF p_start IS NULL OR p_end IS NULL OR p_end<=p_start OR extract(epoch FROM p_end-p_start)::numeric%1800<>0 OR p_end-p_start>interval '24 hours' THEN RAISE EXCEPTION 'Invalid booking time range'; END IF;
 IF p_count NOT BETWEEN 1 AND 6 OR p_session NOT IN ('individual','couple','group','coaching','practice') OR (p_session='individual' AND p_count<>1) OR (p_session='couple' AND p_count<>2) OR (p_session='group' AND p_count<3) THEN RAISE EXCEPTION 'Invalid booking headcount'; END IF;
 IF p_method IS NULL OR p_method IN ('corporate_deferred','hours','razorpay','cashfree','stripe') THEN RAISE EXCEPTION 'Choose an offline payment method'; END IF;
 k:=public.credit_customer_key(p_customer); minutes:=(extract(epoch FROM p_end-p_start)/60)::integer;
 payload:=jsonb_build_object('staff_actor',p_actor,'bay_id',p_bay,'start_time',p_start,'end_time',p_end,'session_type',p_session,'num_players',p_count,'parent_booking_id',p_parent,'staff_backdated',p_backdated OR p_start<now());
 c:=public.reserve_booking_credit(k,p_request,bay.city,p_currency,p_total,payload,p_credit);
 order_id:='manual_credit_'||p_request;
 IF (c->>'new')::boolean THEN
  UPDATE public.booking_credit_checkouts SET order_ref=order_id WHERE id=p_request;
  INSERT INTO public.pending_bookings(user_id,razorpay_order_id,payment_gateway,city,bay_id,bay_name,start_time,end_time,duration_minutes,session_type,num_players,amount,currency,display_name)
  VALUES(k,order_id,p_method,bay.city,p_bay,bay.name,p_start,p_end,minutes,p_session,p_count,p_total,p_currency,(SELECT display_name FROM public.profiles WHERE id=p_customer OR user_id=p_customer LIMIT 1));
 END IF;
 RETURN public.finalize_credit_booking(order_id,coalesce(nullif(p_reference,''),'manual:'||p_request));
END $$;
REVOKE ALL ON FUNCTION public.create_staff_credit_booking(uuid,uuid,uuid,uuid,timestamptz,timestamptz,text,integer,numeric,numeric,text,text,text,uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_staff_credit_booking(uuid,uuid,uuid,uuid,timestamptz,timestamptz,text,integer,numeric,numeric,text,text,text,uuid,boolean) TO service_role;