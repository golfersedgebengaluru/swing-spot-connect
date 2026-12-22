CREATE TABLE public.booking_date_changes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), booking_id uuid NOT NULL REFERENCES public.bookings(id),
 city text NOT NULL, old_start timestamptz NOT NULL, old_end timestamptz NOT NULL,
 new_start timestamptz NOT NULL, new_end timestamptz NOT NULL,
 reason text NOT NULL, changed_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX booking_date_changes_booking_idx ON public.booking_date_changes(booking_id);
CREATE INDEX booking_date_changes_city_idx ON public.booking_date_changes(city);
GRANT SELECT ON public.booking_date_changes TO authenticated;
GRANT ALL ON public.booking_date_changes TO service_role;
ALTER TABLE public.booking_date_changes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff view booking corrections" ON public.booking_date_changes FOR SELECT TO authenticated USING(public.is_admin_or_site_admin((select auth.uid())) AND public.has_city_access((select auth.uid()),city));
CREATE FUNCTION public.correct_booking_date(p_actor uuid,p_booking uuid,p_start timestamptz,p_expected_start timestamptz,p_expected_end timestamptz,p_reason text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b public.bookings; v_end timestamptz; zone text;
BEGIN
 SELECT * INTO b FROM public.bookings WHERE id=p_booking;
 IF NOT FOUND THEN RAISE EXCEPTION 'Booking not found'; END IF;
 IF NOT public.is_admin_or_site_admin(p_actor) OR NOT public.has_city_access(p_actor,b.city) THEN RAISE EXCEPTION 'Staff access required' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('bay-slots:'||b.city));
 SELECT * INTO b FROM public.bookings WHERE id=p_booking FOR UPDATE;
 IF b.status NOT IN ('confirmed','pending') OR b.parent_booking_id IS NOT NULL OR b.bay_id IS NULL OR b.end_time<=b.start_time THEN RAISE EXCEPTION 'Only valid active primary bookings can be corrected'; END IF;
 IF p_start IS NULL OR p_expected_start IS DISTINCT FROM b.start_time OR p_expected_end IS DISTINCT FROM b.end_time THEN RAISE EXCEPTION 'Booking changed; refresh and try again'; END IF;
 IF length(trim(coalesce(p_reason,''))) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Enter a correction reason'; END IF;
 v_end:=p_start+(b.end_time-b.start_time);
 IF p_start=b.start_time THEN RETURN jsonb_build_object('success',true,'unchanged',true); END IF;
 IF EXISTS(SELECT 1 FROM public.bookings x WHERE x.city=b.city AND x.bay_id=b.bay_id AND x.status IN ('confirmed','pending') AND x.id<>b.id AND coalesce(x.parent_booking_id,x.id)<>b.id AND x.start_time<v_end AND x.end_time>p_start)
 OR EXISTS(SELECT 1 FROM public.bay_busy_ranges(b.city,p_start,v_end) r WHERE r.bay_id=b.bay_id AND r.kind<>'booking') THEN RAISE EXCEPTION 'This bay is already booked or blocked at the new time'; END IF;
 INSERT INTO public.booking_date_changes(booking_id,city,old_start,old_end,new_start,new_end,reason,changed_by) VALUES(b.id,b.city,b.start_time,b.end_time,p_start,v_end,trim(p_reason),p_actor);
 UPDATE public.bookings SET start_time=p_start,end_time=v_end,updated_at=now() WHERE id=b.id;
 UPDATE public.bookings SET start_time=start_time+(p_start-b.start_time),end_time=end_time+(p_start-b.start_time),updated_at=now() WHERE parent_booking_id=b.id;
 SELECT coalesce(timezone,'Asia/Kolkata') INTO zone FROM public.bay_config WHERE city=b.city;
 UPDATE public.coaching_sessions SET session_date=(p_start AT TIME ZONE coalesce(zone,'Asia/Kolkata'))::date,updated_at=now() WHERE booking_id=b.id OR booking_id IN(SELECT id FROM public.bookings WHERE parent_booking_id=b.id);
 RETURN jsonb_build_object('success',true,'start_time',p_start,'end_time',v_end);
END $$;
REVOKE ALL ON FUNCTION public.correct_booking_date(uuid,uuid,timestamptz,timestamptz,timestamptz,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.correct_booking_date(uuid,uuid,timestamptz,timestamptz,timestamptz,text) TO service_role;
