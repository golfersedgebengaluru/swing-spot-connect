CREATE OR REPLACE FUNCTION public.guard_customer_credit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE k uuid; curr text; balance numeric; previous numeric:=0; legacy_assignment boolean:=false;
BEGIN
 IF NEW.entity_type IS DISTINCT FROM 'customer' THEN RETURN NEW; END IF;
 k:=public.credit_customer_key(NEW.customer_id);
 IF k IS NULL THEN RAISE EXCEPTION 'Customer account required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('customer-credit:'||k,0));
 IF nullif(btrim(NEW.currency),'') IS NULL THEN
  SELECT min(coalesce(nullif(btrim(currency),''),'INR')) INTO curr FROM public.bays WHERE city=NEW.city HAVING count(DISTINCT coalesce(nullif(btrim(currency),''),'INR'))=1;
  NEW.currency:=coalesce(curr,'INR');
 END IF;
 IF TG_OP='UPDATE' THEN
  legacy_assignment:=nullif(btrim(OLD.currency),'') IS NULL AND NEW.currency='INR';
  IF OLD.customer_id IS DISTINCT FROM NEW.customer_id OR OLD.entity_type IS DISTINCT FROM NEW.entity_type OR (OLD.currency IS DISTINCT FROM NEW.currency AND NOT legacy_assignment) THEN RAISE EXCEPTION 'Credit identity and currency cannot be changed'; END IF;
  IF legacy_assignment AND (OLD.amount IS DISTINCT FROM NEW.amount OR OLD.transaction_type IS DISTINCT FROM NEW.transaction_type OR OLD.city IS DISTINCT FROM NEW.city OR OLD.source_type IS DISTINCT FROM NEW.source_type OR OLD.source_id IS DISTINCT FROM NEW.source_id) THEN RAISE EXCEPTION 'Legacy currency assignment must preserve the original transaction'; END IF;
 END IF;
 IF NEW.amount IS NULL OR NEW.amount<=0 OR NEW.transaction_type NOT IN ('credit','debit') OR NEW.currency IS NULL THEN RAISE EXCEPTION 'Positive amount and known currency required'; END IF;
 balance:=public.credit_available(k,NEW.currency,NULL);
 IF TG_OP='UPDATE' AND NOT legacy_assignment THEN previous:=CASE WHEN OLD.transaction_type='credit' THEN OLD.amount ELSE -OLD.amount END; END IF;
 IF (NEW.transaction_type='debit' OR TG_OP='UPDATE') AND (balance-previous+(CASE WHEN NEW.transaction_type='credit' THEN NEW.amount ELSE -NEW.amount END)) < 0 THEN RAISE EXCEPTION 'Insufficient available customer credit'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_customer_credit() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.guard_customer_credit() TO service_role;