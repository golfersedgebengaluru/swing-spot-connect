DO $migration$
DECLARE definition text;
BEGIN
SELECT pg_get_functiondef('public.customer_report(text,text,text,date,date,text,text,text,uuid,integer,integer,timestamptz,text,text)'::regprocedure) INTO definition;
IF position('), reconciliation AS (' IN definition)=0 OR position($needle$'unlinked_revenue',(SELECT$needle$ IN definition)=0 THEN RAISE EXCEPTION 'Unexpected customer reporting definition'; END IF;
definition:=replace(definition,'), reconciliation AS (',$cte$), exception_candidates AS (
 SELECT e.id,e.profile_id,e.city,e.revenue_date,e.amount,e.currency,e.description,e.original_transaction_id,
 array_remove(ARRAY[CASE WHEN e.profile_id IS NULL THEN 'Customer link unresolved' END,CASE WHEN e.reporting_amount IS NULL THEN 'Tax document missing or ambiguous' END],NULL) reasons
 FROM eligible_revenue e WHERE e.profile_id IS NULL OR (e.reporting_amount IS NULL AND (_from IS NULL OR e.revenue_date>=_from) AND (_to IS NULL OR e.revenue_date<=_to))
 UNION ALL
 SELECT r.id,o.profile_id,r.city,r.revenue_date,r.amount,r.currency,r.description,r.original_transaction_id,ARRAY['Business revenue date missing']::text[]
 FROM public.revenue_transactions r LEFT JOIN revenue_owners o ON o.id=r.id WHERE r.status='confirmed' AND r.city=ANY(v_cities) AND r.revenue_date IS NULL
 ), exception_details AS (
 SELECT e.id,e.profile_id,p.display_name customer,e.city,e.revenue_date AS date,e.amount,e.currency,e.description,e.reasons,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'number',i.invoice_number,'status',i.status,'type',i.invoice_type)) FROM public.invoices i WHERE i.revenue_transaction_id IN(e.id,e.original_transaction_id)),'[]'::jsonb) documents
 FROM exception_candidates e LEFT JOIN public.profiles p ON p.id=e.profile_id ORDER BY e.city,e.revenue_date NULLS LAST,e.id LIMIT 1000
 ), gst_document_reviews AS (
 SELECT i.id,i.invoice_number AS number,i.invoice_type AS type,i.city,i.invoice_date AS date,i.customer_name AS customer,i.total,i.cgst_total+i.sgst_total+i.igst_total AS recorded_gst
 FROM public.invoices i WHERE i.city=ANY(v_cities) AND i.status='issued' AND public.city_has_no_gst(i.city,i.invoice_date) AND i.cgst_total+i.sgst_total+i.igst_total<>0 AND (_from IS NULL OR i.invoice_date>=_from) AND (_to IS NULL OR i.invoice_date<=_to) AND i.invoice_date<=v_day
 ORDER BY i.invoice_date,i.id
 ), reconciliation AS ($cte$);
definition:=replace(definition,$old$'unlinked_revenue',(SELECT$old$,$new$'exception_details',coalesce((SELECT jsonb_agg(to_jsonb(exception_details)) FROM exception_details),'[]'::jsonb),'exception_detail_total',(SELECT count(*) FROM exception_candidates),'gst_document_reviews',coalesce((SELECT jsonb_agg(to_jsonb(d)) FROM (SELECT * FROM gst_document_reviews LIMIT 1000) d),'[]'::jsonb),'gst_document_review_count',(SELECT count(*) FROM gst_document_reviews),'unlinked_revenue',(SELECT$new$);
EXECUTE definition;
END $migration$;