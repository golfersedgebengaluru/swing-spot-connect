CREATE OR REPLACE FUNCTION public.get_advance_balance(p_customer_id uuid) RETURNS numeric LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE k uuid; total numeric;
BEGIN
 k:=public.credit_customer_key(p_customer_id);
 IF auth.uid() IS NULL AND auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Sign in required'; END IF;
 IF auth.uid() IS NOT NULL AND public.credit_customer_key(auth.uid()) IS DISTINCT FROM k AND NOT(public.is_admin_or_site_admin(auth.uid()) AND EXISTS(SELECT 1 FROM public.advance_transactions a WHERE public.credit_customer_key(a.customer_id)=k AND public.has_city_access(auth.uid(),a.city))) THEN RAISE EXCEPTION 'Customer credit access denied'; END IF;
 SELECT coalesce(sum(CASE WHEN transaction_type='credit' THEN amount ELSE -amount END),0) INTO total FROM public.advance_transactions WHERE entity_type='customer' AND public.credit_customer_key(customer_id)=k;
 RETURN total-coalesce((SELECT sum(credit_amount) FROM public.booking_credit_checkouts WHERE customer_id=k AND status='reserved' AND expires_at>now()),0);
END $$;
REVOKE ALL ON FUNCTION public.get_advance_balance(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_advance_balance(uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.finalize_credit_booking(p_order text,p_payment text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.booking_credit_checkouts; p public.pending_bookings; b public.bookings; bay uuid; hold uuid; r uuid;
BEGIN
 SELECT * INTO c FROM public.booking_credit_checkouts WHERE order_ref=p_order FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Credit checkout not found'; END IF;
 IF c.status='consumed' THEN SELECT * INTO b FROM public.bookings WHERE id=c.booking_id; RETURN jsonb_build_object('booking',to_jsonb(b),'already_finalized',true); END IF;
 IF c.gateway_amount>0 AND nullif(p_payment,'') IS NULL THEN RAISE EXCEPTION 'Verified payment required'; END IF;
 SELECT * INTO p FROM public.pending_bookings WHERE razorpay_order_id=p_order FOR UPDATE;
 IF NOT FOUND OR p.user_id<>c.customer_id OR p.amount<>c.total_amount OR p.currency<>c.currency THEN RAISE EXCEPTION 'Credit payment snapshot does not match'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('customer-credit:'||c.customer_id,0));
 IF public.credit_available(c.customer_id,c.currency,c.id)<c.credit_amount THEN RETURN jsonb_build_object('unavailable',true,'reason','Credit is no longer available'); END IF;
 PERFORM pg_advisory_xact_lock(hashtext('bay-slots:'||p.city));
 bay:=p.bay_id;
 IF EXISTS(SELECT 1 FROM public.bay_config WHERE city=p.city AND availability_source='app') THEN
  SELECT id INTO hold FROM public.bay_holds WHERE razorpay_order_id=p_order AND released_at IS NULL ORDER BY expires_at DESC LIMIT 1;
  SELECT s.bay_id,s.hold_id INTO bay,hold FROM public.reserve_bay_slot(p.city,(SELECT bay_type FROM public.bays WHERE id=p.bay_id),p.bay_id,p.start_time,p.end_time,2,hold) s;
  IF bay IS NULL THEN RETURN jsonb_build_object('unavailable',true,'reason','This slot is no longer available'); END IF;
 ELSIF EXISTS(SELECT 1 FROM public.bookings existing WHERE existing.bay_id=bay AND existing.status IN ('confirmed','pending') AND existing.start_time<p.end_time AND existing.end_time>p.start_time) THEN
  RETURN jsonb_build_object('unavailable',true,'reason','This slot is no longer available');
 END IF;
 INSERT INTO public.bookings(user_id,city,start_time,end_time,duration_minutes,status,session_type,num_players,bay_id,note)
 VALUES(p.user_id,p.city,p.start_time,p.end_time,p.duration_minutes,'confirmed',p.session_type,p.num_players,bay,'[Paid using customer credit]') RETURNING * INTO b;
 UPDATE public.booking_credit_checkouts SET status='consumed',booking_id=b.id WHERE id=c.id;
 INSERT INTO public.advance_transactions(customer_id,amount,currency,transaction_type,source_type,source_id,description,city,created_by)
 VALUES(c.customer_id,c.credit_amount,c.currency,'debit','drawdown',b.id,'Credit used for bay booking',c.city,c.customer_id);
 INSERT INTO public.revenue_transactions(transaction_type,amount,currency,user_id,gateway_name,gateway_order_ref,gateway_payment_ref,booking_id,description,status,city,metadata)
 VALUES('payment',c.total_amount,c.currency,c.customer_id,CASE WHEN c.gateway_amount=0 THEN 'customer_credit' ELSE p.payment_gateway END,p_order,p_payment,b.id,'Bay booking paid with customer credit','confirmed',c.city,jsonb_build_object('credit_amount',c.credit_amount,'gateway_amount',c.gateway_amount,'credit_checkout_id',c.id)) RETURNING id INTO r;
 IF NOT EXISTS(SELECT 1 FROM public.invoices WHERE revenue_transaction_id=r AND invoice_type='invoice') THEN RAISE EXCEPTION 'Booking invoice could not be created'; END IF;
 UPDATE public.pending_bookings SET status='completed',booking_id=b.id,finalized_at=now(),error_message=NULL,bay_id=bay WHERE id=p.id;
 UPDATE public.bay_holds SET released_at=now() WHERE (id=hold OR razorpay_order_id=p_order) AND released_at IS NULL;
 RETURN jsonb_build_object('booking',to_jsonb(b),'already_finalized',false);
END $$;
REVOKE ALL ON FUNCTION public.finalize_credit_booking(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_credit_booking(text,text) TO service_role;