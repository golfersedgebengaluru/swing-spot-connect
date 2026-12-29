-- Customer credit returns the full booking payment; only an external cash refund
-- carries the city's cancellation charge. Historical receipts are untouched.
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('public.cancel_paid_booking_atomic(uuid,uuid,text,boolean)'::regprocedure) INTO d;
 IF position('refund_amount:=sale.amount;' IN d)>0 THEN RETURN; END IF;
 IF position('refund_amount:=public.booking_cancellation_amount(sale.amount,fee);' IN d)=0 THEN RAISE EXCEPTION 'Unexpected cancellation contract'; END IF;
 -- Each disposition now decides its own entitlement, so drop the shared pre-branch default.
 d:=replace(d,E' refund_amount:=public.booking_cancellation_amount(sale.amount,fee);\n IF p_disposition=''advance_credit'' THEN',E' IF p_disposition=''advance_credit'' THEN');
 -- Store credit: the whole payment comes back, no charge.
 d:=replace(d,E'  refund_amount:=public.booking_cancellation_amount(sale.amount,fee);\n ELSE',E'  refund_amount:=sale.amount;\n ELSE');
 IF position('refund_amount:=sale.amount;' IN d)=0 THEN RAISE EXCEPTION 'Cancellation credit contract not applied'; END IF;
 EXECUTE d;
END $$;
COMMENT ON FUNCTION public.booking_cancellation_amount(numeric,numeric) IS 'One GST-inclusive entitlement after the configured cancellation charge, used for external cash refunds only; customer credit returns the full payment.';
