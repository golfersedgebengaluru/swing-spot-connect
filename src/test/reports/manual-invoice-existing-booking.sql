-- Extend the existing atomic writer without replacing membership or billing logic.
DO $migration$
DECLARE
  definition text := pg_get_functiondef('public.create_manual_invoice_atomic(uuid,jsonb,jsonb,jsonb,boolean)'::regprocedure);
  old_guard text := $old$    IF EXISTS(SELECT 1 FROM public.bookings WHERE user_id=v_booking_user AND bay_id=nullif(p_booking->>'bay_id','')::uuid AND start_time=(p_booking->>'start_time')::timestamptz AND status IN ('confirmed','completed','pending')) THEN RAISE EXCEPTION 'A booking already exists for this customer at this bay and time'; END IF;$old$;
  new_guard text := $new$    IF nullif(p_booking->>'existing_booking_id','') IS NOT NULL THEN
      SELECT b.id INTO v_booking FROM public.bookings b
      WHERE b.id=(p_booking->>'existing_booking_id')::uuid
        AND b.status='confirmed' AND b.city=v_city
        AND b.bay_id=nullif(p_booking->>'bay_id','')::uuid
        AND b.start_time <= (p_booking->>'start_time')::timestamptz
        AND b.end_time >= (p_booking->>'end_time')::timestamptz
        AND (p_booking->>'end_time')::timestamptz > (p_booking->>'start_time')::timestamptz
        AND (b.user_id=v_booking_user OR EXISTS (
          SELECT 1 FROM public.profiles p WHERE b.user_id IN (p.id,p.user_id) AND v_booking_user IN (p.id,p.user_id)))
        AND (b.user_id=v_customer OR EXISTS (
          SELECT 1 FROM public.profiles p WHERE b.user_id IN (p.id,p.user_id) AND v_customer IN (p.id,p.user_id)))
      FOR UPDATE OF b;
      IF v_booking IS NULL THEN RAISE EXCEPTION 'Existing booking no longer matches this customer, city, bay and timeslot. Refresh and select a confirmed booking.'; END IF;
    ELSE
$old_guard$
    END IF;$new$;
  old_insert text := $old$  IF p_booking IS NOT NULL THEN
    INSERT INTO public.bookings$old$;
  old_tail text := $old$    IF v_revenue IS NOT NULL THEN UPDATE public.revenue_transactions SET booking_id=v_booking WHERE id=v_revenue; END IF;
  END IF;$old$;
BEGIN
  IF position('Existing booking no longer matches' IN definition)>0 THEN RETURN; END IF;
  IF position(old_guard IN definition)=0 OR position(old_insert IN definition)=0 OR position(old_tail IN definition)=0 THEN
    RAISE EXCEPTION 'Manual invoice writer changed; review before extending booking links';
  END IF;
  new_guard := replace(new_guard,'$old_guard$',old_guard);
  definition := replace(definition,old_guard,new_guard);
  definition := replace(definition,old_insert,$new$  IF p_booking IS NOT NULL THEN
    IF v_booking IS NULL THEN
    INSERT INTO public.bookings$new$);
  definition := replace(definition,old_tail,$new$    END IF;
    IF v_revenue IS NOT NULL THEN
      UPDATE public.revenue_transactions SET booking_id=v_booking,
        metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object(
          'existing_booking_link',nullif(p_booking->>'existing_booking_id','') IS NOT NULL,
          'invoice_session_type',p_booking->>'session_type','invoice_coach_name',p_booking->>'coach_name')
      WHERE id=v_revenue;
    END IF;
  END IF;$new$);
  EXECUTE definition;
END;
$migration$;
