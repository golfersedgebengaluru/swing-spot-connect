-- Historical corrections are deliberately separate from read-only reporting.
CREATE TABLE public.invoice_tax_corrections (
 invoice_id uuid PRIMARY KEY REFERENCES public.invoices(id),
 city text NOT NULL,
 reason text NOT NULL,
 before_document jsonb NOT NULL,
 before_lines jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.invoice_tax_corrections TO authenticated;
GRANT ALL ON public.invoice_tax_corrections TO service_role;
ALTER TABLE public.invoice_tax_corrections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read city tax corrections" ON public.invoice_tax_corrections
 FOR SELECT TO authenticated USING (
 (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'site_admin'))
 AND public.has_city_access(auth.uid(),city)
 );
COMMENT ON TABLE public.invoice_tax_corrections IS 'Before-value audit of explicitly approved non-GST document corrections; no member access or browser writes.';

CREATE OR REPLACE FUNCTION public.guard_new_non_gst_invoice() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.gst_profiles g WHERE g.city=NEW.city AND g.is_gst_registered=false)
 AND (coalesce(NEW.cgst_total,0)<>0 OR coalesce(NEW.sgst_total,0)<>0 OR coalesce(NEW.igst_total,0)<>0
 OR nullif(trim(NEW.business_gstin),'') IS NOT NULL) THEN
  RAISE EXCEPTION 'This billing location is not GST registered; invoices and credit notes must have zero GST and no business GSTIN';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_new_non_gst_invoice() FROM PUBLIC,anon,authenticated;
DROP TRIGGER guard_new_non_gst_invoice ON public.invoices;
CREATE TRIGGER guard_new_non_gst_invoice BEFORE INSERT OR UPDATE OF city,cgst_total,sgst_total,igst_total,business_gstin
 ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.guard_new_non_gst_invoice();

CREATE FUNCTION public.guard_non_gst_invoice_line() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.invoices i JOIN public.gst_profiles g ON g.city=i.city
 WHERE i.id=NEW.invoice_id AND g.is_gst_registered=false)
 AND (coalesce(NEW.gst_rate,0)<>0 OR coalesce(NEW.cgst_amount,0)<>0
 OR coalesce(NEW.sgst_amount,0)<>0 OR coalesce(NEW.igst_amount,0)<>0) THEN
  RAISE EXCEPTION 'This billing location is not GST registered; invoice and credit-note lines must have zero GST';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_non_gst_invoice_line() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_non_gst_invoice_line BEFORE INSERT OR UPDATE OF invoice_id,gst_rate,cgst_amount,sgst_amount,igst_amount
 ON public.invoice_line_items FOR EACH ROW EXECUTE FUNCTION public.guard_non_gst_invoice_line();