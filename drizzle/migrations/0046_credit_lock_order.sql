DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.finalize_credit_booking(text,text)'::regprocedure);
 d:=replace(d,'SELECT * INTO c FROM public.booking_credit_checkouts WHERE order_ref=p_order FOR UPDATE;','SELECT * INTO c FROM public.booking_credit_checkouts WHERE order_ref=p_order; IF NOT FOUND THEN RAISE EXCEPTION ''Credit checkout not found''; END IF; PERFORM pg_advisory_xact_lock(hashtextextended(''customer-credit:''||c.customer_id,0)); SELECT * INTO c FROM public.booking_credit_checkouts WHERE order_ref=p_order FOR UPDATE;');
 EXECUTE d;
 d:=pg_get_functiondef('public.create_staff_credit_booking(uuid,uuid,uuid,uuid,timestamptz,timestamptz,text,integer,numeric,numeric,text,text,text,uuid,boolean)'::regprocedure);
 d:=replace(d,'IF p_count NOT BETWEEN 1 AND 6','IF p_currency IS DISTINCT FROM coalesce(bay.currency,''INR'') THEN RAISE EXCEPTION ''Booking currency does not match the bay''; END IF; IF p_count IS NULL OR p_session IS NULL OR p_count NOT BETWEEN 1 AND 6');
 EXECUTE d;
END $$;
CREATE OR REPLACE FUNCTION public.guard_customer_credit_delete() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE k uuid; signed numeric;
BEGIN
 IF OLD.entity_type IS DISTINCT FROM 'customer' THEN RETURN OLD; END IF;
 k:=public.credit_customer_key(OLD.customer_id);
 PERFORM pg_advisory_xact_lock(hashtextextended('customer-credit:'||k,0));
 signed:=CASE WHEN OLD.transaction_type='credit' THEN OLD.amount ELSE -OLD.amount END;
 IF public.credit_available(k,OLD.currency,NULL)-signed<0 THEN RAISE EXCEPTION 'Credit is reserved or already spent'; END IF;
 RETURN OLD;
END $$;
CREATE TRIGGER guard_customer_credit_delete BEFORE DELETE ON public.advance_transactions FOR EACH ROW EXECUTE FUNCTION public.guard_customer_credit_delete();
REVOKE ALL ON FUNCTION public.guard_customer_credit_delete() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.guard_customer_credit_delete() TO service_role;