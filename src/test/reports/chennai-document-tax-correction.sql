-- Owner approved 12 December 2026: Chennai has never been GST registered.
-- Atomic, replay-safe correction: never change the money or attribution.
DO $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.gst_profiles WHERE city='Chennai'
 AND is_gst_registered=false AND non_gst_from='0001-01-01') THEN
  RAISE EXCEPTION 'Confirmed historical Chennai zero-GST policy required';
 END IF;
 PERFORM i.id FROM public.invoices i WHERE i.city='Chennai' FOR UPDATE;
 PERFORM l.id FROM public.invoice_line_items l JOIN public.invoices i ON i.id=l.invoice_id
 WHERE i.city='Chennai' FOR UPDATE OF l;

 INSERT INTO public.invoice_tax_corrections(invoice_id,city,reason,before_document,before_lines)
 SELECT i.id,i.city,'Owner-confirmed Chennai has never been GST registered; full selling amount is net of zero GST.',
 to_jsonb(i),coalesce((SELECT jsonb_agg(to_jsonb(l) ORDER BY l.id) FROM public.invoice_line_items l WHERE l.invoice_id=i.id),'[]'::jsonb)
 FROM public.invoices i WHERE i.city='Chennai'
 AND (coalesce(i.cgst_total,0)<>0 OR coalesce(i.sgst_total,0)<>0 OR coalesce(i.igst_total,0)<>0
 OR nullif(trim(i.business_gstin),'') IS NOT NULL OR i.subtotal IS DISTINCT FROM i.total
 OR EXISTS(SELECT 1 FROM public.invoice_line_items l WHERE l.invoice_id=i.id
 AND (coalesce(l.gst_rate,0)<>0 OR coalesce(l.cgst_amount,0)<>0 OR coalesce(l.sgst_amount,0)<>0 OR coalesce(l.igst_amount,0)<>0)))
 ON CONFLICT(invoice_id) DO NOTHING;

 UPDATE public.invoice_line_items l SET gst_rate=0,cgst_amount=0,sgst_amount=0,igst_amount=0
 FROM public.invoices i WHERE i.id=l.invoice_id AND i.city='Chennai'
 AND (l.gst_rate IS DISTINCT FROM 0 OR l.cgst_amount IS DISTINCT FROM 0 OR l.sgst_amount IS DISTINCT FROM 0 OR l.igst_amount IS DISTINCT FROM 0);

 UPDATE public.invoices SET subtotal=total,cgst_total=0,sgst_total=0,igst_total=0,business_gstin=''
 WHERE city='Chennai' AND (subtotal IS DISTINCT FROM total OR cgst_total IS DISTINCT FROM 0
 OR sgst_total IS DISTINCT FROM 0 OR igst_total IS DISTINCT FROM 0 OR business_gstin IS DISTINCT FROM '');
END $$;