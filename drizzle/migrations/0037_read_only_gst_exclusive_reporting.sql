CREATE OR REPLACE FUNCTION public.recorded_taxable_amount(p_amount numeric,p_total numeric,p_cgst numeric,p_sgst numeric,p_igst numeric) RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT CASE WHEN p_amount IS NULL OR p_total IS NULL OR p_cgst IS NULL OR p_sgst IS NULL OR p_igst IS NULL THEN NULL WHEN p_cgst<0 OR p_sgst<0 OR p_igst<0 OR p_cgst+p_sgst+p_igst>abs(p_total) THEN NULL WHEN p_total=0 THEN CASE WHEN p_amount=0 THEN 0 ELSE NULL END ELSE round(p_amount*(abs(p_total)-p_cgst-p_sgst-p_igst)/abs(p_total),2) END $$;
REVOKE ALL ON FUNCTION public.recorded_taxable_amount(numeric,numeric,numeric,numeric,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.recorded_taxable_amount(numeric,numeric,numeric,numeric,numeric) TO authenticated,service_role;
CREATE VIEW public.admin_revenue_tax_rows WITH (security_invoker=true) AS
SELECT r.*,public.recorded_taxable_amount(CASE WHEN r.transaction_type='refund' THEN -abs(r.amount) ELSE r.amount END,CASE WHEN own.n=1 THEN own.total WHEN own.n=0 AND original.n=1 THEN original.total END,CASE WHEN own.n=1 THEN own.cgst WHEN own.n=0 AND original.n=1 THEN original.cgst END,CASE WHEN own.n=1 THEN own.sgst WHEN own.n=0 AND original.n=1 THEN original.sgst END,CASE WHEN own.n=1 THEN own.igst WHEN own.n=0 AND original.n=1 THEN original.igst END) AS net_amount,
CASE WHEN own.n=1 THEN own.doc_id WHEN own.n=0 AND original.n=1 THEN original.doc_id END AS tax_document_id,
CASE WHEN own.n=1 THEN own.total WHEN own.n=0 AND original.n=1 THEN original.total END AS tax_document_total,
CASE WHEN own.n=1 THEN own.cgst+own.sgst+own.igst WHEN own.n=0 AND original.n=1 THEN original.cgst+original.sgst+original.igst END AS tax_document_gst,
CASE WHEN own.n=1 THEN 'document' WHEN own.n=0 AND original.n=1 THEN 'original_invoice_proportion' ELSE 'missing_or_ambiguous' END AS tax_source
FROM public.revenue_transactions r
LEFT JOIN LATERAL (SELECT count(*) AS n,min(i.id::text)::uuid AS doc_id,min(i.total) AS total,min(i.cgst_total) AS cgst,min(i.sgst_total) AS sgst,min(i.igst_total) AS igst FROM public.invoices i WHERE i.revenue_transaction_id=r.id AND i.city=r.city AND i.status='issued' AND i.invoice_type=CASE WHEN r.transaction_type='refund' THEN 'credit_note' ELSE 'invoice' END) own ON true
LEFT JOIN LATERAL (SELECT count(*) AS n,min(i.id::text)::uuid AS doc_id,min(i.total) AS total,min(i.cgst_total) AS cgst,min(i.sgst_total) AS sgst,min(i.igst_total) AS igst FROM public.invoices i WHERE r.transaction_type='refund' AND i.revenue_transaction_id=r.original_transaction_id AND i.city=r.city AND i.status='issued' AND i.invoice_type='invoice') original ON true
WHERE r.transaction_type<>'hours_deduction' AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'site_admin'));
REVOKE ALL ON public.admin_revenue_tax_rows FROM PUBLIC,anon;
GRANT SELECT ON public.admin_revenue_tax_rows TO authenticated,service_role;
COMMENT ON VIEW public.admin_revenue_tax_rows IS 'Read-only staff reporting: amount is original gross money; net_amount excludes recorded GST and is NULL if evidence is missing/ambiguous. Refunds without a linked credit note use the explicitly linked original invoice tax proportion. Underlying RLS and staff authorization remain enforced.';
DO $migration$
DECLARE definition text;
BEGIN
SELECT pg_get_functiondef('public.customer_report(text,text,text,date,date,text,text,text,uuid,integer,integer,timestamptz,text,text)'::regprocedure) INTO definition;
IF position('SELECT r.*,o.profile_id FROM public.revenue_transactions r LEFT JOIN revenue_owners' IN definition)=0 THEN RAISE EXCEPTION 'Unexpected customer report projection'; END IF;
definition:=replace(definition,'SELECT r.*,o.profile_id FROM public.revenue_transactions r LEFT JOIN revenue_owners','SELECT r.*,tax.net_amount AS reporting_amount,tax.tax_source,o.profile_id FROM public.revenue_transactions r LEFT JOIN public.admin_revenue_tax_rows tax ON tax.id=r.id LEFT JOIN revenue_owners');
definition:=replace(definition,'sum(amount) AS lifetime,sum(amount) FILTER(WHERE (_from IS NULL OR revenue_date>=_from) AND (_to IS NULL OR revenue_date<=_to)) AS period','coalesce(sum(reporting_amount),0) AS lifetime,sum(reporting_amount) FILTER(WHERE (_from IS NULL OR revenue_date>=_from) AND (_to IS NULL OR revenue_date<=_to)) AS period,count(*) FILTER(WHERE reporting_amount IS NULL) AS lifetime_missing_tax,count(*) FILTER(WHERE reporting_amount IS NULL AND (_from IS NULL OR revenue_date>=_from) AND (_to IS NULL OR revenue_date<=_to)) AS period_missing_tax');
definition:=replace(definition,'AS lifetime_spend FROM currency_totals','AS lifetime_spend,sum(lifetime_missing_tax) AS lifetime_missing_tax,sum(period_missing_tax) AS period_missing_tax FROM currency_totals');
definition:=replace(definition,$old$coalesce(s.lifetime_spend,'{}'::jsonb) AS lifetime_spend,CASE$old$,$new$coalesce(s.lifetime_spend,'{}'::jsonb) AS lifetime_spend,coalesce(s.lifetime_missing_tax,0) AS lifetime_missing_tax,coalesce(s.period_missing_tax,0) AS period_missing_tax,CASE$new$);
definition:=replace(definition,$old$'unlinked_revenue',(SELECT$old$,$new$'spend_tax_basis','exclusive','missing_tax_data',(SELECT count(*) FROM eligible_revenue WHERE reporting_amount IS NULL AND (_from IS NULL OR revenue_date>=_from) AND (_to IS NULL OR revenue_date<=_to)),'unlinked_revenue',(SELECT$new$);
EXECUTE definition;
END $migration$;