CREATE TABLE public.customer_refund_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid, city text NOT NULL, currency text NOT NULL,
 amount numeric NOT NULL CHECK(amount>0), source_type text NOT NULL CHECK(source_type IN ('booking','membership','checkout')),
 source_id uuid NOT NULL, payment_reference text, credit_note_id uuid REFERENCES public.invoices(id),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','completed')), created_at timestamptz NOT NULL DEFAULT now(),
 completed_at timestamptz, completed_by uuid, payment_method text, completion_reference text, UNIQUE(source_type,source_id)
);
GRANT SELECT ON public.customer_refund_requests TO authenticated;
GRANT ALL ON public.customer_refund_requests TO service_role;
ALTER TABLE public.customer_refund_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read own refunds" ON public.customer_refund_requests FOR SELECT TO authenticated USING(customer_id=auth.uid() OR customer_id IN (SELECT id FROM public.profiles WHERE user_id=auth.uid()));
CREATE POLICY "Staff read city refunds" ON public.customer_refund_requests FOR SELECT TO authenticated USING(public.is_admin_or_site_admin(auth.uid()) AND public.has_city_access(auth.uid(),city));
CREATE OR REPLACE FUNCTION public.complete_customer_refund(p_request uuid,p_method text,p_reference text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.customer_refund_requests;
BEGIN
 SELECT * INTO r FROM public.customer_refund_requests WHERE id=p_request FOR UPDATE;
 IF NOT FOUND OR auth.uid() IS NULL OR NOT(public.is_admin_or_site_admin(auth.uid()) AND public.has_city_access(auth.uid(),r.city)) THEN RAISE EXCEPTION 'Administrator city access required'; END IF;
 IF r.status='completed' THEN RETURN to_jsonb(r); END IF;
 IF nullif(btrim(p_method),'') IS NULL OR nullif(btrim(p_reference),'') IS NULL OR length(p_method)>100 OR length(p_reference)>255 THEN RAISE EXCEPTION 'Payment method and refund reference required'; END IF;
 UPDATE public.customer_refund_requests SET status='completed',completed_at=now(),completed_by=auth.uid(),payment_method=btrim(p_method),completion_reference=btrim(p_reference) WHERE id=r.id RETURNING * INTO r;
 RETURN to_jsonb(r);
END $$;
REVOKE ALL ON FUNCTION public.complete_customer_refund(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.complete_customer_refund(uuid,text,text) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.capture_booking_refund_request() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE sale public.revenue_transactions; inv public.invoices; refund numeric; restored numeric:=0; spent numeric:=0; cn uuid; fy uuid; num text; ratio numeric; tax numeric; cg numeric; sg numeric; ig numeric; refund_id uuid; request_id uuid;
BEGIN
 IF NEW.disposition<>'external_refund' THEN RETURN NEW; END IF;
 SELECT * INTO sale FROM public.revenue_transactions WHERE booking_id=NEW.booking_id AND amount>0 AND status='confirmed' AND transaction_type IN ('payment','guest_booking');
 refund:=coalesce((NEW.result->>'refund_amount')::numeric,0);
 IF refund<=0 THEN RETURN NEW; END IF;
 SELECT credit_amount INTO spent FROM public.booking_credit_checkouts WHERE booking_id=NEW.booking_id AND status='consumed';
 restored:=round(refund*coalesce(spent,0)/sale.amount,2);
 SELECT * INTO inv FROM public.invoices WHERE revenue_transaction_id=sale.id AND invoice_type='invoice';
 IF inv.id IS NULL OR inv.status<>'issued' OR abs(inv.total-sale.amount)>0.01 OR EXISTS(SELECT 1 FROM public.invoices WHERE credit_note_for=inv.id AND status<>'cancelled') THEN RAISE EXCEPTION 'Paid invoice requires financial review'; END IF;
 SELECT id INTO fy FROM public.financial_years WHERE is_active AND (city=inv.city OR city IS NULL) ORDER BY (city=inv.city) DESC NULLS LAST LIMIT 1;
 IF fy IS NULL THEN RAISE EXCEPTION 'No active financial year for credit note'; END IF;
 ratio:=refund/inv.total; cg:=round(inv.cgst_total*ratio,2); sg:=round(inv.sgst_total*ratio,2); ig:=round(inv.igst_total*ratio,2); tax:=cg+sg+ig;
 SELECT id INTO refund_id FROM public.revenue_transactions WHERE original_transaction_id=sale.id AND transaction_type='refund' AND status='confirmed';
 cn:=gen_random_uuid(); num:=public.get_next_invoice_number(CASE WHEN coalesce(inv.business_gstin,'')<>'' THEN inv.business_gstin ELSE 'NOGST-'||inv.city END,fy,'CN',1,'credit_note');
 INSERT INTO public.invoices SELECT r.* FROM jsonb_populate_record(NULL::public.invoices,to_jsonb(inv)||jsonb_build_object('id',cn,'invoice_number',num,'invoice_type','credit_note','credit_note_for',inv.id,'invoice_date',(now() AT TIME ZONE 'UTC')::date,'financial_year_id',fy,'revenue_transaction_id',refund_id,'credit_note_disposition','external_refund','total',refund,'subtotal',refund-tax,'cgst_total',cg,'sgst_total',sg,'igst_total',ig,'amount_paid',refund,'payment_status','paid','status','issued','notes','Booking cancellation refund request','due_date',NULL,'created_at',now(),'updated_at',now())) r;
 INSERT INTO public.invoice_line_items SELECT r.* FROM public.invoice_line_items l CROSS JOIN LATERAL jsonb_populate_record(NULL::public.invoice_line_items,to_jsonb(l)||jsonb_build_object('id',gen_random_uuid(),'invoice_id',cn,'unit_price',round(l.unit_price*ratio,2),'line_total',round(l.line_total*ratio,2),'cgst_amount',round(l.cgst_amount*ratio,2),'sgst_amount',round(l.sgst_amount*ratio,2),'igst_amount',round(l.igst_amount*ratio,2),'created_at',now())) r WHERE l.invoice_id=inv.id;
 IF NOT EXISTS(SELECT 1 FROM public.invoice_line_items WHERE invoice_id=cn) THEN RAISE EXCEPTION 'Invoice line items missing'; END IF;
 IF refund=inv.total THEN UPDATE public.invoices SET status='cancelled',updated_at=now() WHERE id=inv.id; END IF;
 IF restored>0 THEN
  INSERT INTO public.advance_transactions(customer_id,amount,currency,transaction_type,source_type,source_id,description,city,created_by) VALUES(sale.user_id,restored,sale.currency,'credit','credit_note',NEW.booking_id,'Credit restored after cancellation charge',sale.city,NEW.actor_id);
 END IF;
 IF refund-restored>0 THEN
  INSERT INTO public.customer_refund_requests(customer_id,city,currency,amount,source_type,source_id,payment_reference,credit_note_id) VALUES(sale.user_id,sale.city,sale.currency,refund-restored,'booking',NEW.booking_id,sale.gateway_payment_ref,cn) RETURNING id INTO request_id;
 END IF;
 NEW.result:=NEW.result||jsonb_build_object('credit_amount',restored,'external_refund_amount',refund-restored,'credit_note_id',cn,'refund_request_id',request_id);
 RETURN NEW;
END $$;
CREATE TRIGGER capture_booking_refund_request BEFORE INSERT ON public.booking_cancellation_receipts FOR EACH ROW EXECUTE FUNCTION public.capture_booking_refund_request();
REVOKE ALL ON FUNCTION public.capture_booking_refund_request() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.capture_booking_refund_request() TO service_role;
CREATE OR REPLACE FUNCTION public.capture_membership_credit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE method text;
BEGIN
 IF NEW.status='cancelled' AND OLD.status IS DISTINCT FROM 'cancelled' AND NEW.refund_amount>0 THEN
  SELECT payment_method INTO method FROM public.invoices WHERE id=NEW.credit_note_id;
  IF method='Customer credit' THEN
   UPDATE public.invoices SET credit_note_disposition='advance_credit' WHERE id=NEW.credit_note_id;
   INSERT INTO public.advance_transactions(customer_id,amount,currency,transaction_type,source_type,source_id,description,city,created_by) VALUES(NEW.user_id,NEW.refund_amount,NEW.currency,'credit','credit_note',NEW.id,'Membership cancellation credit',NEW.city,NEW.cancelled_by);
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER capture_membership_credit AFTER UPDATE ON public.memberships FOR EACH ROW EXECUTE FUNCTION public.capture_membership_credit();
REVOKE ALL ON FUNCTION public.capture_membership_credit() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.capture_membership_credit() TO service_role;