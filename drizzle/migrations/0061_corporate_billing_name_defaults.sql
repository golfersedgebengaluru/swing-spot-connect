-- Name-only enrichment from explicit corporate booking/document evidence.
-- No member identity, invoice, payment, tax or amount is changed.
CREATE OR REPLACE FUNCTION public.resolve_corporate_revenue_name(_revenue uuid,_booking uuid,_city text,_original uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 WITH docs AS (
  SELECT i.id,i.customer_name FROM public.invoices i
  WHERE i.revenue_transaction_id IN (_revenue,_original) AND i.city=_city AND i.invoice_type='invoice'
 ), candidates AS (
  SELECT c.id,c.name FROM public.bookings b JOIN public.corporate_accounts c ON c.id=b.corporate_account_id
  WHERE b.city=_city AND (b.id=_booking OR b.corporate_invoice_id IN (SELECT id FROM docs) OR b.invoice_id IN (SELECT id FROM docs))
  UNION
  SELECT c.id,c.name FROM docs d JOIN public.corporate_accounts c
  ON lower(trim(d.customer_name))=lower(trim(c.name))
 ) SELECT CASE WHEN count(DISTINCT id)=1 THEN min(name) END FROM candidates;
$$;
REVOKE ALL ON FUNCTION public.resolve_corporate_revenue_name(uuid,uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_corporate_revenue_name(uuid,uuid,text,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.fill_corporate_revenue_name()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.user_id IS NULL AND nullif(trim(NEW.guest_name),'') IS NULL THEN
  NEW.guest_name:=public.resolve_corporate_revenue_name(NEW.id,NEW.booking_id,NEW.city,NEW.original_transaction_id);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.fill_corporate_revenue_name() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER fill_corporate_revenue_name BEFORE INSERT OR UPDATE OF guest_name,booking_id,original_transaction_id ON public.revenue_transactions
FOR EACH ROW EXECUTE FUNCTION public.fill_corporate_revenue_name();

CREATE OR REPLACE FUNCTION public.fill_invoice_corporate_revenue_name()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.revenue_transaction_id IS NOT NULL AND NEW.invoice_type='invoice' THEN
  UPDATE public.revenue_transactions r
  SET guest_name=public.resolve_corporate_revenue_name(r.id,r.booking_id,r.city,r.original_transaction_id)
  WHERE r.id=NEW.revenue_transaction_id AND r.city=NEW.city AND r.user_id IS NULL AND nullif(trim(r.guest_name),'') IS NULL
  AND public.resolve_corporate_revenue_name(r.id,r.booking_id,r.city,r.original_transaction_id) IS NOT NULL;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.fill_invoice_corporate_revenue_name() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER fill_invoice_corporate_revenue_name AFTER INSERT OR UPDATE OF revenue_transaction_id,customer_name ON public.invoices
FOR EACH ROW EXECUTE FUNCTION public.fill_invoice_corporate_revenue_name();

-- Backfill existing unnamed corporate billing; refuse ambiguous company evidence.
UPDATE public.revenue_transactions r
SET guest_name=public.resolve_corporate_revenue_name(r.id,r.booking_id,r.city,r.original_transaction_id)
WHERE r.user_id IS NULL AND nullif(trim(r.guest_name),'') IS NULL
AND public.resolve_corporate_revenue_name(r.id,r.booking_id,r.city,r.original_transaction_id) IS NOT NULL;
