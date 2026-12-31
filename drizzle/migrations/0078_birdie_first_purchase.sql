CREATE OR REPLACE FUNCTION public.complete_birdie_renewal(p_order_id text,p_payment_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.pending_purchases; v_ht uuid; v_rev uuid; v_invoice uuid; v_key uuid; v_day date; v_zone text;
BEGIN
  SELECT * INTO p FROM public.pending_purchases WHERE razorpay_order_id=p_order_id FOR UPDATE;
  IF NOT FOUND OR p.product_snapshot IS NULL THEN RAISE EXCEPTION 'Renewal not found'; END IF;
  IF nullif(btrim(p_payment_id),'') IS NULL THEN RAISE EXCEPTION 'Payment reference missing'; END IF;
  IF p.status='completed' THEN RETURN jsonb_build_object('already_completed',true); END IF;
  IF EXISTS(SELECT 1 FROM public.revenue_transactions WHERE gateway_payment_ref=p_payment_id) THEN
    RAISE EXCEPTION 'Payment reference already used';
  END IF;
  v_key := public.member_hours_key(p.user_id);
  IF v_key IS NULL THEN RAISE EXCEPTION 'Customer not found'; END IF;
  SELECT timezone INTO v_zone FROM public.bay_config WHERE city=p.city;
  v_day := (p.created_at AT TIME ZONE coalesce(v_zone,'UTC'))::date;
  INSERT INTO public.member_hours(user_id,hours_purchased,hours_used) VALUES(v_key,p.package_hours,0)
    ON CONFLICT(user_id) DO UPDATE SET hours_purchased=member_hours.hours_purchased+EXCLUDED.hours_purchased,updated_at=now();
  INSERT INTO public.hours_transactions(user_id,type,hours,note) VALUES(v_key,'purchase',p.package_hours,p.package_label||' online renewal') RETURNING id INTO v_ht;
  INSERT INTO public.revenue_transactions(transaction_type,amount,currency,user_id,hours_transaction_id,gateway_name,gateway_order_ref,gateway_payment_ref,description,status,city,product_id,metadata,revenue_date)
    VALUES('payment',p.package_price,p.currency,p.user_id,v_ht,p.payment_gateway,p_order_id,p_payment_id,p.package_label||' online renewal','confirmed',p.city,(p.product_snapshot->>'id')::uuid,p.product_snapshot||jsonb_build_object('purpose','birdie_renewal'),v_day) RETURNING id INTO v_rev;
  v_invoice := public.auto_create_invoice_for_revenue(v_rev);
  IF v_invoice IS NULL OR NOT EXISTS(SELECT 1 FROM public.invoices WHERE id=v_invoice AND payment_status='paid' AND total=p.package_price) THEN
    RAISE EXCEPTION 'Paid invoice could not be generated; completion will retry';
  END IF;
  PERFORM public.create_membership_record(p.user_id,p.city,p.package_label,(p.product_snapshot->>'id')::uuid,v_rev,NULL,v_day,p.package_price,p.membership_validity_months,NULL,p.package_hours,NULL,false);
  UPDATE public.profiles SET user_type='birdie' WHERE user_id=p.user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Customer profile not found'; END IF;
  UPDATE public.pending_purchases SET status='completed',hours_transaction_id=v_ht,revenue_transaction_id=v_rev,error_message=NULL,updated_at=now() WHERE id=p.id;
  RETURN jsonb_build_object('already_completed',false,'invoice_id',v_invoice,'revenue_transaction_id',v_rev,'hours_transaction_id',v_ht);
END $$;
REVOKE ALL ON FUNCTION public.complete_birdie_renewal(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.complete_birdie_renewal(text,text) TO service_role;

