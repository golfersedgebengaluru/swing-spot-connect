ALTER TABLE public.pending_purchases ADD COLUMN product_snapshot jsonb;
COMMENT ON COLUMN public.pending_purchases.product_snapshot IS 'Server-priced Birdie renewal terms; immutable to members';
CREATE OR REPLACE FUNCTION public.auto_create_invoice_for_revenue(p_revenue_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_rev RECORD;
  v_profile RECORD;
  v_fy RECORD;
  v_existing uuid;
  v_invoice_number text;
  v_invoice_id uuid;
  v_gst_rate numeric;
  v_taxable numeric;
  v_total_gst numeric;
  v_cgst numeric := 0;
  v_sgst numeric := 0;
  v_igst numeric := 0;
  v_seq_gstin text;
  v_gst_registered boolean;
  v_customer_user_id uuid;
  v_customer_name text;
  v_customer_email text;
  v_customer_phone text;
  v_booking RECORD;
  v_item_name text;
  v_billing_status text;
  v_has_product boolean := false;
  v_product_id uuid;
  v_product_name text;
  v_product_gst_rate numeric;
  v_product_hsn_code text;
  v_product_sac_code text;
  v_product_item_type text;
  v_hsn_code text;
  v_sac_code text;
  v_item_type text;
  v_category text;
BEGIN
  SELECT * INTO v_rev FROM public.revenue_transactions WHERE id = p_revenue_id;
  IF NOT FOUND THEN RETURN NULL; END IF;

  IF v_rev.transaction_type = 'refund' OR COALESCE(v_rev.amount, 0) <= 0 OR v_rev.status <> 'confirmed' THEN
    RETURN NULL;
  END IF;

  IF v_rev.booking_id IS NOT NULL THEN
    SELECT billing_status INTO v_billing_status FROM public.bookings WHERE id = v_rev.booking_id;
    IF v_billing_status = 'deferred' THEN RETURN NULL; END IF;
  END IF;

  -- Serialise concurrent callers for this revenue row so the existence check
  -- below cannot be bypassed by a parallel transaction.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_revenue_id::text, 0));

  SELECT id INTO v_existing FROM public.invoices
   WHERE revenue_transaction_id = p_revenue_id AND invoice_type = 'invoice'
   LIMIT 1;
  IF v_existing IS NOT NULL THEN RETURN v_existing; END IF;

  IF v_rev.city IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO v_profile FROM public.gst_profiles WHERE city = v_rev.city;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT * INTO v_fy FROM public.financial_years
   WHERE is_active = true AND city = v_rev.city LIMIT 1;
  IF NOT FOUND THEN
    SELECT * INTO v_fy FROM public.financial_years
     WHERE is_active = true AND city IS NULL LIMIT 1;
  END IF;
  IF NOT FOUND THEN RETURN NULL; END IF;

  v_gst_registered := COALESCE(v_profile.is_gst_registered, true)
                      AND COALESCE(NULLIF(btrim(v_profile.gstin), ''), '') <> ''
                      AND v_profile.gstin !~ '^0+$';
  v_seq_gstin := CASE WHEN v_gst_registered THEN v_profile.gstin ELSE 'NOGST-' || v_rev.city END;

  v_product_id := v_rev.product_id;

  IF v_product_id IS NULL THEN
    BEGIN
      v_product_id := NULLIF(v_rev.metadata->>'product_id', '')::uuid;
    EXCEPTION WHEN OTHERS THEN
      v_product_id := NULL;
    END;
  END IF;

  IF v_product_id IS NULL AND v_rev.booking_id IS NOT NULL THEN
    SELECT b.* INTO v_booking FROM public.bookings b WHERE b.id = v_rev.booking_id;
    IF FOUND AND v_booking.session_type IS NOT NULL THEN
      SELECT bp.service_product_id
        INTO v_product_id
        FROM public.bay_pricing bp
       WHERE bp.city = v_rev.city
         AND bp.session_type = v_booking.session_type
         AND bp.service_product_id IS NOT NULL
       LIMIT 1;
    END IF;
  END IF;

  IF v_product_id IS NOT NULL THEN
    SELECT id, name, gst_rate, hsn_code, sac_code, item_type
      INTO v_product_id, v_product_name, v_product_gst_rate,
           v_product_hsn_code, v_product_sac_code, v_product_item_type
      FROM public.products
     WHERE id = v_product_id;
    IF FOUND THEN
      v_has_product := true;
    ELSE
      RAISE WARNING 'auto_create_invoice_for_revenue(%): referenced product_id not found; falling back to profile defaults', p_revenue_id;
    END IF;
  END IF;

  IF v_rev.metadata->>'purpose' = 'birdie_renewal' THEN
    v_has_product := true;
    v_product_name := v_rev.metadata->>'name';
    v_product_gst_rate := (v_rev.metadata->>'gst_rate')::numeric;
    v_product_hsn_code := v_rev.metadata->>'hsn_code';
    v_product_sac_code := v_rev.metadata->>'sac_code';
    v_product_item_type := 'service';
  END IF;

  IF v_has_product THEN
    v_gst_rate  := COALESCE(v_product_gst_rate, v_profile.default_service_gst_rate, 18);
    v_hsn_code  := v_product_hsn_code;
    v_sac_code  := COALESCE(v_product_sac_code, v_profile.default_sac_code);
    v_item_type := COALESCE(v_product_item_type, 'service');
  ELSE
    v_gst_rate  := COALESCE(v_profile.default_service_gst_rate, 18);
    v_hsn_code  := NULL;
    v_sac_code  := v_profile.default_sac_code;
    v_item_type := 'service';
  END IF;

  IF NOT v_gst_registered THEN
    v_gst_rate  := 0;
    v_taxable   := v_rev.amount;
    v_total_gst := 0;
    v_cgst      := 0;
    v_sgst      := 0;
    v_igst      := 0;
  ELSE
    v_taxable   := round((v_rev.amount / (1 + v_gst_rate / 100))::numeric, 2);
    v_total_gst := round((v_rev.amount - v_taxable)::numeric, 2);
    v_cgst      := round((v_total_gst / 2)::numeric, 2);
    v_sgst      := round((v_total_gst - v_cgst)::numeric, 2);
    v_igst      := 0;
  END IF;

  v_customer_user_id := v_rev.user_id;
  IF v_customer_user_id IS NOT NULL THEN
    SELECT display_name, email, phone INTO v_customer_name, v_customer_email, v_customer_phone
      FROM public.profiles
     WHERE user_id = v_customer_user_id OR id = v_customer_user_id
     ORDER BY (user_id = v_customer_user_id) DESC
     LIMIT 1;
  END IF;
  IF v_customer_name  IS NULL THEN v_customer_name  := COALESCE(v_rev.guest_name, 'Customer'); END IF;
  IF v_customer_email IS NULL THEN v_customer_email := v_rev.guest_email; END IF;
  IF v_customer_phone IS NULL THEN v_customer_phone := v_rev.guest_phone; END IF;

  IF v_has_product AND v_product_name IS NOT NULL THEN
    v_item_name := v_product_name;
  ELSIF v_rev.transaction_type IN ('guest_booking','payment') THEN
    v_item_name := COALESCE(v_rev.description, 'Bay booking');
  ELSE
    v_item_name := COALESCE(v_rev.description, 'Service');
  END IF;

  v_category := CASE
    WHEN v_rev.booking_id IS NOT NULL THEN 'booking'
    WHEN v_rev.transaction_type = 'league_registration' THEN 'league'
    WHEN v_rev.transaction_type = 'qc_entry' THEN 'competition'
    WHEN v_rev.transaction_type = 'product_order' THEN 'shop'
    ELSE 'purchase'
  END;

  v_invoice_number := public.get_next_invoice_number(
    v_seq_gstin, v_fy.id,
    COALESCE(v_profile.invoice_prefix, 'INV'),
    COALESCE(v_profile.invoice_start_number, 1)
  );

  INSERT INTO public.invoices (
    invoice_number, invoice_date, financial_year_id,
    customer_user_id, customer_name, customer_email, customer_phone,
    business_name, business_gstin, business_address, business_state, business_state_code,
    subtotal, cgst_total, sgst_total, igst_total, total,
    status, invoice_type, payment_method, revenue_transaction_id,
    city, invoice_category, payment_reference, amount_paid, payment_status, due_date
  ) VALUES (
    v_invoice_number, COALESCE(v_rev.created_at::date, CURRENT_DATE), v_fy.id,
    v_customer_user_id, v_customer_name, v_customer_email, v_customer_phone,
    v_profile.legal_name,
    CASE WHEN v_gst_registered THEN v_profile.gstin ELSE '' END,
    v_profile.address, v_profile.state, v_profile.state_code,
    v_taxable, v_cgst, v_sgst, v_igst, v_rev.amount,
    'issued', 'invoice', COALESCE(v_rev.gateway_name, 'razorpay'), v_rev.id,
    v_rev.city,
    v_category,
    v_rev.gateway_payment_ref, v_rev.amount, 'paid',
    COALESCE(v_rev.created_at::date, CURRENT_DATE)
  ) RETURNING id INTO v_invoice_id;

  INSERT INTO public.invoice_line_items (
    invoice_id, item_name, item_type, hsn_code, sac_code, product_id,
    quantity, unit_price, gst_rate,
    cgst_amount, sgst_amount, igst_amount, line_total, sort_order
  ) VALUES (
    v_invoice_id, v_item_name, v_item_type, v_hsn_code, v_sac_code,
    CASE WHEN v_has_product THEN v_product_id ELSE NULL END,
    1, v_rev.amount, v_gst_rate,
    v_cgst, v_sgst, v_igst, v_rev.amount, 0
  );

  IF v_rev.booking_id IS NOT NULL THEN
    UPDATE public.bookings SET invoice_id = v_invoice_id
     WHERE id = v_rev.booking_id AND invoice_id IS NULL;
  END IF;

  RETURN v_invoice_id;
EXCEPTION
  WHEN unique_violation THEN
    -- Another writer won the race (e.g. the manual flow inserted its own
    -- invoice for this revenue row). Return theirs; never create a second.
    SELECT id INTO v_existing FROM public.invoices
     WHERE revenue_transaction_id = p_revenue_id AND invoice_type = 'invoice'
     LIMIT 1;
    RETURN v_existing;
  WHEN OTHERS THEN
    RAISE WARNING 'auto_create_invoice_for_revenue(%) failed: %', p_revenue_id, SQLERRM;
    RETURN NULL;
END;
$function$;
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
  UPDATE public.pending_purchases SET status='completed',hours_transaction_id=v_ht,revenue_transaction_id=v_rev,error_message=NULL,updated_at=now() WHERE id=p.id;
  RETURN jsonb_build_object('already_completed',false,'invoice_id',v_invoice,'revenue_transaction_id',v_rev,'hours_transaction_id',v_ht);
END $$;
REVOKE ALL ON FUNCTION public.complete_birdie_renewal(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.complete_birdie_renewal(text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.complete_hour_purchase(p_user_id uuid, p_hours integer, p_amount numeric, p_currency text, p_order_id text, p_payment_id text, p_description text, p_city text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_htxn_id uuid;
  v_rev_id uuid;
  v_existing_rev_id uuid;
  v_existing_htxn_id uuid;
  v_months integer;
  v_label text;
  v_gateway text;
  v_sale public.revenue_transactions;
BEGIN
  IF EXISTS (SELECT 1 FROM public.pending_purchases WHERE razorpay_order_id=p_order_id AND product_snapshot IS NOT NULL) THEN
    RETURN public.complete_birdie_renewal(p_order_id,p_payment_id);
  END IF;
  -- Race-safe finalization: webhooks, the confirm step and the cron reconciler can
  -- fire the same payment in parallel. Hours must never be credited twice.
  PERFORM 1 FROM public.pending_purchases
    WHERE razorpay_order_id = p_order_id
    FOR UPDATE;

  SELECT rt.id, rt.hours_transaction_id
    INTO v_existing_rev_id, v_existing_htxn_id
  FROM public.revenue_transactions rt
  WHERE rt.gateway_payment_ref = p_payment_id
  LIMIT 1;

  IF v_existing_rev_id IS NOT NULL THEN
    UPDATE public.pending_purchases
      SET status = 'completed',
          hours_transaction_id = COALESCE(hours_transaction_id, v_existing_htxn_id),
          revenue_transaction_id = COALESCE(revenue_transaction_id, v_existing_rev_id),
          updated_at = now()
      WHERE razorpay_order_id = p_order_id
        AND status IS DISTINCT FROM 'completed';
    RETURN jsonb_build_object(
      'hours_transaction_id', v_existing_htxn_id,
      'revenue_transaction_id', v_existing_rev_id,
      'already_completed', true
    );
  END IF;

  INSERT INTO public.member_hours (user_id, hours_purchased, hours_used)
  VALUES (p_user_id, p_hours, 0)
  ON CONFLICT (user_id) DO UPDATE
  SET hours_purchased = member_hours.hours_purchased + p_hours,
      updated_at = now();

  INSERT INTO public.hours_transactions (user_id, type, hours, note)
  VALUES (p_user_id, 'purchase', p_hours, p_description)
  RETURNING id INTO v_htxn_id;

  SELECT membership_validity_months, package_label, payment_gateway INTO v_months, v_label, v_gateway
    FROM public.pending_purchases WHERE razorpay_order_id = p_order_id;

  INSERT INTO public.revenue_transactions (
    transaction_type, amount, currency, user_id,
    hours_transaction_id, gateway_name,
    gateway_order_ref, gateway_payment_ref,
    description, status, city
  ) VALUES (
    'payment', p_amount, p_currency, p_user_id,
    v_htxn_id, coalesce(v_gateway, 'razorpay'),
    p_order_id, p_payment_id,
    p_description, 'confirmed', p_city
  ) RETURNING id INTO v_rev_id;

  -- A package with a validity period is a membership: record its term. Hours were added above.
  IF v_months IS NOT NULL THEN
    SELECT * INTO v_sale FROM public.revenue_transactions WHERE id = v_rev_id;
    PERFORM public.create_membership_record(
      p_user_id, v_sale.city, coalesce(nullif(v_label,''), p_description), v_sale.product_id, v_rev_id, NULL,
      coalesce(v_sale.revenue_date, (v_sale.created_at AT TIME ZONE 'Asia/Kolkata')::date), p_amount, v_months,
      NULL, p_hours, NULL, false);
  END IF;

  UPDATE public.pending_purchases
  SET status = 'completed',
      hours_transaction_id = v_htxn_id,
      revenue_transaction_id = v_rev_id,
      updated_at = now()
  WHERE razorpay_order_id = p_order_id;

  RETURN jsonb_build_object(
    'hours_transaction_id', v_htxn_id,
    'revenue_transaction_id', v_rev_id,
    'already_completed', false
  );
END;
$function$;
