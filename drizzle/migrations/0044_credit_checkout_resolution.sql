ALTER TABLE public.booking_credit_checkouts ADD COLUMN resolution text;
ALTER TABLE public.booking_credit_checkouts ADD COLUMN refund_claimed_at timestamptz;
DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.cancel_paid_booking_atomic(uuid,uuid,text,boolean)'::regprocedure);
 IF position('RETURN result;' in d)=0 THEN RAISE EXCEPTION 'Cancellation return contract changed'; END IF;
 d:=replace(d,'RETURN result;','SELECT r.result INTO result FROM public.booking_cancellation_receipts r WHERE r.booking_id=b.id; RETURN result;');
 EXECUTE d;
 d:=pg_get_functiondef('public.finalize_credit_booking(text,text)'::regprocedure);
 IF position('IF c.status=''consumed'' THEN' in d)=0 THEN RAISE EXCEPTION 'Credit finalizer contract changed'; END IF;
 d:=replace(d,'IF c.status=''consumed'' THEN','IF c.resolution IS NOT NULL OR (c.status=''released'' AND c.gateway_amount=0) THEN RETURN jsonb_build_object(''unavailable'',true,''reason'',''This checkout was closed''); END IF; IF c.status=''consumed'' THEN');
 EXECUTE d;
END $$;
CREATE OR REPLACE FUNCTION public.capture_membership_credit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE method text;
BEGIN
 IF NEW.status='cancelled' AND OLD.status IS DISTINCT FROM 'cancelled' AND NEW.refund_amount>0 THEN
  SELECT payment_method INTO method FROM public.invoices WHERE id=NEW.credit_note_id;
  IF method='Customer credit' THEN
   UPDATE public.invoices SET credit_note_disposition='advance_credit' WHERE id=NEW.credit_note_id;
   INSERT INTO public.advance_transactions(customer_id,amount,currency,transaction_type,source_type,source_id,description,city,created_by) VALUES(NEW.user_id,NEW.refund_amount,NEW.currency,'credit','credit_note',NEW.id,'Membership cancellation credit',NEW.city,NEW.cancelled_by);
  ELSIF method='Refund request' THEN
   INSERT INTO public.customer_refund_requests(customer_id,city,currency,amount,source_type,source_id,credit_note_id)
   VALUES(NEW.user_id,NEW.city,NEW.currency,NEW.refund_amount,'membership',NEW.id,NEW.credit_note_id);
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.capture_membership_credit() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.capture_membership_credit() TO service_role;