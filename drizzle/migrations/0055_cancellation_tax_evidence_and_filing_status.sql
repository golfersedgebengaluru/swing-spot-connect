CREATE FUNCTION public.cancelled_invoice_tax_supported(p_invoice uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.invoices i WHERE i.id=p_invoice AND i.invoice_type='invoice' AND i.status='cancelled' AND (SELECT count(*) FROM public.invoices cn WHERE cn.credit_note_for=i.id AND cn.city=i.city AND cn.invoice_type='credit_note' AND cn.status='issued')=1 AND EXISTS(SELECT 1 FROM public.invoices cn WHERE cn.credit_note_for=i.id AND cn.city=i.city AND cn.invoice_type='credit_note' AND cn.status='issued' AND cn.total>0 AND cn.total<=i.total AND cn.total=(SELECT sum(abs(r.amount)) FROM public.revenue_transactions r WHERE r.original_transaction_id=i.revenue_transaction_id AND r.city=i.city AND r.transaction_type='refund' AND r.status='confirmed')))
$$;
REVOKE ALL ON FUNCTION public.cancelled_invoice_tax_supported(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cancelled_invoice_tax_supported(uuid) TO authenticated,service_role;
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_viewdef('public.admin_revenue_tax_rows'::regclass,true) INTO d;
 IF position('i.status = ''issued''::text' IN d)=0 THEN RAISE EXCEPTION 'Unexpected tax view'; END IF;
 d:=replace(d,'i.status = ''issued''::text','(i.status = ''issued''::text OR public.cancelled_invoice_tax_supported(i.id))');
 EXECUTE 'CREATE OR REPLACE VIEW public.admin_revenue_tax_rows WITH (security_invoker=true) AS '||d;
END $$;
CREATE FUNCTION public.admin_tax_exception_reason(p_transaction uuid) RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
 WITH source AS (SELECT * FROM public.revenue_transactions r WHERE r.id=p_transaction AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'site_admin'))), docs AS (
 SELECT i.* FROM source r JOIN public.invoices i ON i.city=r.city AND (i.revenue_transaction_id=r.id AND i.invoice_type=CASE WHEN r.transaction_type='refund' THEN 'credit_note' ELSE 'invoice' END OR r.transaction_type='refund' AND i.revenue_transaction_id=r.original_transaction_id AND i.invoice_type='invoice')
 ), eligible AS (SELECT * FROM docs WHERE status='issued' OR public.cancelled_invoice_tax_supported(id))
 SELECT CASE WHEN (SELECT count(*) FROM eligible WHERE revenue_transaction_id=p_transaction)>1 THEN 'Multiple eligible tax documents linked' WHEN (SELECT count(*) FROM eligible WHERE revenue_transaction_id=p_transaction)=0 AND (SELECT count(*) FROM eligible)>1 THEN 'Multiple original invoices linked to refund' WHEN EXISTS(SELECT 1 FROM eligible) THEN 'Recorded document tax totals missing or inconsistent' WHEN EXISTS(SELECT 1 FROM docs WHERE status='cancelled') THEN 'Linked invoice cancelled without a supported reversal' WHEN EXISTS(SELECT 1 FROM docs) THEN 'Linked tax document is not issued' WHEN EXISTS(SELECT 1 FROM source WHERE transaction_type='refund') THEN 'No credit note or original invoice linked' ELSE 'No invoice linked to payment' END FROM source
$$;
REVOKE ALL ON FUNCTION public.admin_tax_exception_reason(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_tax_exception_reason(uuid) TO authenticated,service_role;
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('public.customer_report(text,text,text,date,date,text,text,text,uuid,integer,integer,timestamptz,text,text)'::regprocedure) INTO d;
 IF position('THEN ''Tax document missing or ambiguous''' IN d)=0 THEN RAISE EXCEPTION 'Unexpected exception definition'; END IF;
 d:=replace(d,'THEN ''Tax document missing or ambiguous''','THEN public.admin_tax_exception_reason(e.id)');
 EXECUTE d;
END $$;
CREATE TABLE public.gstr1_filing_periods(city text NOT NULL, report_month date NOT NULL, status text NOT NULL DEFAULT 'unfiled', filing_date date, filing_reference text, confirmed_by uuid, updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(city,report_month));
GRANT SELECT,INSERT,UPDATE ON public.gstr1_filing_periods TO authenticated;
GRANT ALL ON public.gstr1_filing_periods TO service_role;
ALTER TABLE public.gstr1_filing_periods ENABLE ROW LEVEL SECURITY;
CREATE POLICY filing_read ON public.gstr1_filing_periods FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()),'admin')) OR ((select public.has_role((select auth.uid()),'site_admin')) AND public.has_city_access((select auth.uid()),city)));
CREATE POLICY filing_insert ON public.gstr1_filing_periods FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()),'admin')) OR ((select public.has_role((select auth.uid()),'site_admin')) AND public.has_city_access((select auth.uid()),city)));
CREATE POLICY filing_update ON public.gstr1_filing_periods FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()),'admin')) OR ((select public.has_role((select auth.uid()),'site_admin')) AND public.has_city_access((select auth.uid()),city))) WITH CHECK ((select public.has_role((select auth.uid()),'admin')) OR ((select public.has_role((select auth.uid()),'site_admin')) AND public.has_city_access((select auth.uid()),city)));
CREATE FUNCTION public.guard_gstr1_filing_period() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$ BEGIN
 IF TG_OP='UPDATE' THEN
  IF OLD.city<>NEW.city OR OLD.report_month<>NEW.report_month THEN RAISE EXCEPTION 'Filing period cannot be moved'; END IF;
  IF OLD.status='filed' THEN RAISE EXCEPTION 'Filed confirmation is locked; accountant review required'; END IF;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.bays b WHERE b.city=NEW.city) THEN RAISE EXCEPTION 'Unknown billing location'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.gst_profiles g WHERE g.city=NEW.city AND g.is_gst_registered=true) THEN RAISE EXCEPTION 'This location is not GST registered'; END IF;
 IF extract(day FROM NEW.report_month)<>1 OR NEW.report_month<'2017-07-01' OR NEW.report_month>date_trunc('month',now() AT TIME ZONE 'UTC')::date THEN RAISE EXCEPTION 'Invalid reporting month'; END IF;
 IF NEW.status NOT IN('unfiled','filed') THEN RAISE EXCEPTION 'Invalid filing status'; END IF;
 IF NEW.status='filed' AND (NEW.filing_date IS NULL OR NEW.filing_date> (now() AT TIME ZONE 'UTC')::date OR NEW.filing_date<NEW.report_month OR nullif(trim(NEW.filing_reference),'') IS NULL) THEN RAISE EXCEPTION 'Actual filing date and reference are required'; END IF;
 IF NEW.status='unfiled' THEN NEW.filing_date:=NULL; NEW.filing_reference:=NULL; END IF;
 NEW.confirmed_by:=auth.uid(); NEW.updated_at:=now(); RETURN NEW;
END $$;
CREATE TRIGGER guard_gstr1_filing BEFORE INSERT OR UPDATE ON public.gstr1_filing_periods FOR EACH ROW EXECUTE FUNCTION public.guard_gstr1_filing_period();
COMMENT ON TABLE public.gstr1_filing_periods IS 'Staff-confirmed filing metadata only; absence means unknown. The fifth is a business checkpoint, never an inferred filing date. Filed records are locked. Does not certify portal filing or change customer credit entitlement.';