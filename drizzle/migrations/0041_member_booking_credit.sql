ALTER TABLE public.advance_transactions ADD COLUMN IF NOT EXISTS currency text;
UPDATE public.advance_transactions a SET currency=c.currency FROM (SELECT city,min(coalesce(currency,'INR')) currency FROM public.bays GROUP BY city HAVING count(DISTINCT coalesce(currency,'INR'))=1) c WHERE a.city=c.city AND a.currency IS NULL AND a.entity_type='customer';
CREATE TABLE public.booking_credit_checkouts (
 id uuid PRIMARY KEY, customer_id uuid NOT NULL, city text NOT NULL, currency text NOT NULL,
 total_amount numeric NOT NULL CHECK(total_amount>0), credit_amount numeric NOT NULL CHECK(credit_amount>0),
 gateway_amount numeric NOT NULL CHECK(gateway_amount>=0), payload jsonb NOT NULL,
 order_ref text UNIQUE, status text NOT NULL DEFAULT 'reserved' CHECK(status IN ('reserved','consumed','released')),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '10 minutes', booking_id uuid REFERENCES public.bookings(id),
 created_at timestamptz NOT NULL DEFAULT now(), CHECK(credit_amount+gateway_amount=total_amount)
);
GRANT ALL ON public.booking_credit_checkouts TO service_role;
ALTER TABLE public.booking_credit_checkouts ENABLE ROW LEVEL SECURITY;
CREATE INDEX booking_credit_customer ON public.booking_credit_checkouts(customer_id,status,expires_at);
COMMENT ON TABLE public.booking_credit_checkouts IS 'Service-only checkout reservations, not a second balance; customer money remains in advance_transactions.';
CREATE OR REPLACE FUNCTION public.credit_customer_key(p_id uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT coalesce(user_id,id) FROM public.profiles WHERE id=p_id OR user_id=p_id ORDER BY (user_id=p_id) DESC NULLS LAST LIMIT 1 $$;
REVOKE ALL ON FUNCTION public.credit_customer_key(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.credit_customer_key(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.credit_available(p_customer uuid,p_currency text,p_exclude uuid DEFAULT NULL) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT coalesce((SELECT sum(CASE WHEN a.transaction_type='credit' THEN a.amount ELSE -a.amount END) FROM public.advance_transactions a WHERE a.entity_type='customer' AND a.currency=p_currency AND public.credit_customer_key(a.customer_id)=public.credit_customer_key(p_customer)),0)
 -coalesce((SELECT sum(c.credit_amount) FROM public.booking_credit_checkouts c WHERE c.customer_id=public.credit_customer_key(p_customer) AND c.currency=p_currency AND c.status='reserved' AND c.expires_at>now() AND c.id IS DISTINCT FROM p_exclude),0)
$$;
REVOKE ALL ON FUNCTION public.credit_available(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.credit_available(uuid,text,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.guard_customer_credit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE k uuid; curr text; balance numeric; previous numeric:=0;
BEGIN
 IF NEW.entity_type<>'customer' THEN RETURN NEW; END IF;
 k:=public.credit_customer_key(NEW.customer_id);
 IF k IS NULL THEN RAISE EXCEPTION 'Customer account required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('customer-credit:'||k,0));
 IF TG_OP='UPDATE' AND (OLD.customer_id IS DISTINCT FROM NEW.customer_id OR OLD.entity_type IS DISTINCT FROM NEW.entity_type OR OLD.currency IS DISTINCT FROM NEW.currency) THEN RAISE EXCEPTION 'Credit identity and currency cannot be changed'; END IF;
 IF NEW.currency IS NULL THEN
  SELECT min(coalesce(currency,'INR')) INTO curr FROM public.bays WHERE city=NEW.city HAVING count(DISTINCT coalesce(currency,'INR'))=1;
  NEW.currency:=curr;
 END IF;
 IF NEW.amount IS NULL OR NEW.amount<=0 OR NEW.transaction_type NOT IN ('credit','debit') OR NEW.currency IS NULL THEN RAISE EXCEPTION 'Positive amount and known currency required'; END IF;
 balance:=public.credit_available(k,NEW.currency,NULL);
 IF TG_OP='UPDATE' THEN previous:=CASE WHEN OLD.transaction_type='credit' THEN OLD.amount ELSE -OLD.amount END; END IF;
 IF (NEW.transaction_type='debit' OR TG_OP='UPDATE') AND (balance-previous+(CASE WHEN NEW.transaction_type='credit' THEN NEW.amount ELSE -NEW.amount END)) < 0 THEN RAISE EXCEPTION 'Insufficient available customer credit'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_customer_credit BEFORE INSERT OR UPDATE ON public.advance_transactions FOR EACH ROW EXECUTE FUNCTION public.guard_customer_credit();
REVOKE ALL ON FUNCTION public.guard_customer_credit() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.guard_customer_credit() TO service_role;
CREATE OR REPLACE FUNCTION public.reserve_booking_credit(p_customer uuid,p_request uuid,p_city text,p_currency text,p_total numeric,p_payload jsonb,p_credit numeric DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE k uuid; avail numeric; used numeric; old public.booking_credit_checkouts;
BEGIN
 k:=public.credit_customer_key(p_customer);
 IF k IS NULL OR p_request IS NULL OR p_total IS NULL OR p_total<=0 OR p_total<>round(p_total,2) OR p_currency IS NULL THEN RAISE EXCEPTION 'Invalid credit checkout'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('customer-credit:'||k,0));
 SELECT * INTO old FROM public.booking_credit_checkouts WHERE id=p_request FOR UPDATE;
 IF FOUND THEN
  IF old.customer_id<>k OR old.city<>p_city OR old.currency<>p_currency OR old.total_amount<>p_total OR old.payload<>p_payload THEN RAISE EXCEPTION 'Checkout request does not match'; END IF;
  RETURN to_jsonb(old)||jsonb_build_object('new',false);
 END IF;
 avail:=greatest(public.credit_available(k,p_currency,NULL),0);
 used:=CASE WHEN p_credit IS NULL THEN least(p_total,avail) ELSE round(p_credit,2) END;
 IF used<=0 OR used>avail OR used>p_total THEN RAISE EXCEPTION 'Insufficient available customer credit'; END IF;
 INSERT INTO public.booking_credit_checkouts(id,customer_id,city,currency,total_amount,credit_amount,gateway_amount,payload)
 VALUES(p_request,k,p_city,p_currency,p_total,used,p_total-used,p_payload) RETURNING * INTO old;
 RETURN to_jsonb(old)||jsonb_build_object('new',true);
END $$;
REVOKE ALL ON FUNCTION public.reserve_booking_credit(uuid,uuid,text,text,numeric,jsonb,numeric) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_booking_credit(uuid,uuid,text,text,numeric,jsonb,numeric) TO service_role;
CREATE OR REPLACE FUNCTION public.release_booking_credit(p_request uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN UPDATE public.booking_credit_checkouts SET status='released' WHERE id=p_request AND status='reserved'; END $$;
REVOKE ALL ON FUNCTION public.release_booking_credit(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.release_booking_credit(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.member_credit_summary() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE k uuid; balances jsonb; history jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 k:=public.credit_customer_key(auth.uid());
 SELECT coalesce(jsonb_agg(jsonb_build_object('currency',s.currency,'balance',s.balance,'available',greatest(public.credit_available(k,s.currency,NULL),0),'reserved',greatest(s.balance-public.credit_available(k,s.currency,NULL),0)) ORDER BY s.currency),'[]'::jsonb) INTO balances FROM
 (SELECT a.currency,sum(CASE WHEN a.transaction_type='credit' THEN a.amount ELSE -a.amount END) balance FROM public.advance_transactions a WHERE a.entity_type='customer' AND public.credit_customer_key(a.customer_id)=k AND a.currency IS NOT NULL GROUP BY a.currency) s;
 SELECT coalesce(jsonb_agg(to_jsonb(h) ORDER BY h.created_at DESC),'[]'::jsonb) INTO history FROM
 (SELECT a.id,a.amount,a.currency,a.transaction_type,a.source_type,a.source_id,a.description,a.city,a.created_at FROM public.advance_transactions a WHERE a.entity_type='customer' AND public.credit_customer_key(a.customer_id)=k ORDER BY a.created_at DESC LIMIT 100) h;
 RETURN jsonb_build_object('balances',balances,'history',history,'unknown_currency',EXISTS(SELECT 1 FROM public.advance_transactions a WHERE a.entity_type='customer' AND public.credit_customer_key(a.customer_id)=k AND a.currency IS NULL));
END $$;
REVOKE ALL ON FUNCTION public.member_credit_summary() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.member_credit_summary() TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.get_advance_balance(p_customer_id uuid) RETURNS numeric LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE k uuid; total numeric;
BEGIN
 k:=public.credit_customer_key(p_customer_id);
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 IF public.credit_customer_key(auth.uid()) IS DISTINCT FROM k AND NOT(public.is_admin_or_site_admin(auth.uid()) AND EXISTS(SELECT 1 FROM public.advance_transactions a WHERE public.credit_customer_key(a.customer_id)=k AND public.has_city_access(auth.uid(),a.city))) THEN RAISE EXCEPTION 'Customer credit access denied'; END IF;
 SELECT coalesce(sum(CASE WHEN transaction_type='credit' THEN amount ELSE -amount END),0) INTO total FROM public.advance_transactions WHERE entity_type='customer' AND public.credit_customer_key(customer_id)=k;
 RETURN total-coalesce((SELECT sum(credit_amount) FROM public.booking_credit_checkouts WHERE customer_id=k AND status='reserved' AND expires_at>now()),0);
END $$;
REVOKE ALL ON FUNCTION public.get_advance_balance(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_advance_balance(uuid) TO authenticated,service_role;