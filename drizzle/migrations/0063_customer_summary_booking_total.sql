-- Add a city-wide lifetime count without changing customer filters or visit rules.
DO $migration$
DECLARE definition text; anchor text := $anchor$'as_of',v_as_of$anchor$;
BEGIN
 SELECT pg_get_functiondef('public.customer_report(text,text,text,date,date,text,text,text,uuid,integer,integer,timestamptz,text,text)'::regprocedure) INTO definition;
 IF position($needle$'total_bookings_to_date'$needle$ IN definition)>0 THEN RETURN; END IF;
 IF position(anchor IN definition)=0 THEN RAISE EXCEPTION 'Unexpected customer report definition'; END IF;
 definition:=replace(definition,anchor,$addition$'total_bookings_to_date',(
   SELECT count(DISTINCT coalesce(b.parent_booking_id,b.id))
   FROM public.bookings b
   WHERE b.city=ANY(v_cities)
   AND public.customer_report_visit(b.status,b.start_time,b.billing_status,b.invoice_id,
     EXISTS(SELECT 1 FROM public.hours_transactions h WHERE h.booking_id=b.id),v_as_of)
 ),'as_of',v_as_of$addition$);
 EXECUTE definition;
END $migration$;