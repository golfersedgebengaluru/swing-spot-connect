ALTER TABLE public.gst_profiles ADD COLUMN non_gst_from date;
COMMENT ON COLUMN public.gst_profiles.non_gst_from IS 'Owner-confirmed beginning of non-GST billing history; NULL means no historical exemption is assumed. Issued documents are not rewritten.';
UPDATE public.gst_profiles SET non_gst_from='0001-01-01' WHERE city='Chennai' AND is_gst_registered=false;
CREATE OR REPLACE FUNCTION public.city_has_no_gst(p_city text,p_day date) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.gst_profiles g WHERE g.city=p_city AND g.is_gst_registered=false AND g.non_gst_from IS NOT NULL AND p_day>=g.non_gst_from)
$$;
REVOKE ALL ON FUNCTION public.city_has_no_gst(text,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.city_has_no_gst(text,date) TO authenticated,service_role;
CREATE OR REPLACE VIEW public.admin_revenue_tax_rows WITH (security_invoker=true) AS
SELECT r.*,CASE WHEN public.city_has_no_gst(r.city,r.revenue_date) THEN CASE WHEN r.transaction_type='refund' THEN -abs(r.amount) ELSE r.amount END ELSE public.recorded_taxable_amount(CASE WHEN r.transaction_type='refund' THEN -abs(r.amount) ELSE r.amount END,CASE WHEN own.n=1 THEN own.total WHEN own.n=0 AND original.n=1 THEN original.total END,CASE WHEN own.n=1 THEN own.cgst WHEN own.n=0 AND original.n=1 THEN original.cgst END,CASE WHEN own.n=1 THEN own.sgst WHEN own.n=0 AND original.n=1 THEN original.sgst END,CASE WHEN own.n=1 THEN own.igst WHEN own.n=0 AND original.n=1 THEN original.igst END) END AS net_amount,
CASE WHEN own.n=1 THEN own.doc_id WHEN own.n=0 AND original.n=1 THEN original.doc_id END AS tax_document_id,
CASE WHEN own.n=1 THEN own.total WHEN own.n=0 AND original.n=1 THEN original.total END AS tax_document_total,
CASE WHEN own.n=1 THEN own.cgst+own.sgst+own.igst WHEN own.n=0 AND original.n=1 THEN original.cgst+original.sgst+original.igst END AS tax_document_gst,
CASE WHEN public.city_has_no_gst(r.city,r.revenue_date) THEN 'location_non_gst' WHEN own.n=1 THEN 'document' WHEN own.n=0 AND original.n=1 THEN 'original_invoice_proportion' ELSE 'missing_or_ambiguous' END AS tax_source
FROM public.revenue_transactions r
LEFT JOIN LATERAL (SELECT count(*) AS n,min(i.id::text)::uuid AS doc_id,min(i.total) AS total,min(i.cgst_total) AS cgst,min(i.sgst_total) AS sgst,min(i.igst_total) AS igst FROM public.invoices i WHERE i.revenue_transaction_id=r.id AND i.city=r.city AND i.status='issued' AND i.invoice_type=CASE WHEN r.transaction_type='refund' THEN 'credit_note' ELSE 'invoice' END) own ON true
LEFT JOIN LATERAL (SELECT count(*) AS n,min(i.id::text)::uuid AS doc_id,min(i.total) AS total,min(i.cgst_total) AS cgst,min(i.sgst_total) AS sgst,min(i.igst_total) AS igst FROM public.invoices i WHERE r.transaction_type='refund' AND i.revenue_transaction_id=r.original_transaction_id AND i.city=r.city AND i.status='issued' AND i.invoice_type='invoice') original ON true
WHERE r.transaction_type<>'hours_deduction' AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'site_admin'));
CREATE VIEW public.admin_membership_tax_terms WITH (security_invoker=true) AS
SELECT m.id,m.user_id,m.city,m.label,m.product_id,m.revenue_transaction_id,m.refund_transaction_id,m.invoice_line_item_id,m.sold_on,m.amount,
 CASE WHEN public.city_has_no_gst(m.city,m.sold_on) THEN m.amount ELSE m.taxable_amount END taxable_amount,
 CASE WHEN public.city_has_no_gst(m.city,m.sold_on) THEN 0 ELSE m.gst_amount END gst_amount,
 m.starts_on,m.ends_on,m.status,m.cancelled_on,m.refund_amount
FROM public.memberships m WHERE public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'site_admin');
REVOKE ALL ON public.admin_membership_tax_terms FROM PUBLIC,anon;
GRANT SELECT ON public.admin_membership_tax_terms TO authenticated,service_role;
COMMENT ON VIEW public.admin_membership_tax_terms IS 'Read-only location tax policy for membership recognition; sale amounts, validity, hours and issued tax documents stay unchanged.';
CREATE OR REPLACE FUNCTION public.guard_new_non_gst_invoice() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.invoice_type='invoice' AND EXISTS(SELECT 1 FROM public.gst_profiles g WHERE g.city=NEW.city AND g.is_gst_registered=false) AND
 (coalesce(NEW.cgst_total,0)<>0 OR coalesce(NEW.sgst_total,0)<>0 OR coalesce(NEW.igst_total,0)<>0 OR nullif(trim(NEW.business_gstin),'') IS NOT NULL) THEN
 RAISE EXCEPTION 'This billing location is not GST registered; new invoices must have zero GST and no business GSTIN'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_new_non_gst_invoice() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_new_non_gst_invoice BEFORE INSERT ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.guard_new_non_gst_invoice();