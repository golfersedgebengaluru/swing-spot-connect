-- Shared read-only attribution; no contact/name guessing in routine reporting.
CREATE VIEW public.admin_named_sales_billing_rows WITH (security_invoker=true) AS
SELECT r.id,
 CASE WHEN payer.n=1 THEN 'member' WHEN payer.n>1 THEN 'unattributed'
 WHEN doc.n<=1 AND coalesce(nullif(trim(doc.billing_name),''),nullif(trim(origin.guest_name),'')) IS NOT NULL THEN 'non_member' ELSE 'unattributed' END AS billing_kind,
 CASE WHEN payer.n=1 THEN payer.profile_id END AS payer_profile_id,
 coalesce(nullif(trim(doc.billing_name),''),nullif(trim(origin.guest_name),'')) AS billing_name,
 CASE WHEN coalesce(r.booking_id,origin.booking_id) IS NOT NULL OR origin.transaction_type IN ('booking','guest_booking') THEN 'walk_in' ELSE 'sale' END AS billing_context
FROM public.revenue_transactions r
JOIN public.revenue_transactions origin ON origin.id=coalesce(r.original_transaction_id,r.id) AND origin.city=r.city
LEFT JOIN LATERAL (SELECT count(*) n,CASE WHEN count(*)=1 THEN min(i.customer_name) END billing_name FROM public.invoices i WHERE i.revenue_transaction_id=origin.id AND i.city=r.city AND i.invoice_type='invoice') doc ON true
LEFT JOIN LATERAL (
 SELECT count(DISTINCT p.id) n,min(p.id::text)::uuid profile_id FROM public.profiles p JOIN (
 SELECT r.user_id identity UNION SELECT origin.user_id
 UNION SELECT b.user_id FROM public.bookings b WHERE b.id IN(r.booking_id,origin.booking_id) AND b.city=r.city
 UNION SELECT i.customer_user_id FROM public.invoices i WHERE i.revenue_transaction_id IN(r.id,origin.id) AND i.city=r.city
 UNION SELECT h.user_id FROM public.hours_transactions h WHERE h.id IN(r.hours_transaction_id,origin.hours_transaction_id)
 ) candidate ON p.id=candidate.identity OR p.user_id=candidate.identity
) payer ON true
WHERE origin.transaction_type<>'league_registration'
 AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'site_admin'));
REVOKE ALL ON public.admin_named_sales_billing_rows FROM PUBLIC,anon;
GRANT SELECT ON public.admin_named_sales_billing_rows TO authenticated,service_role;
COMMENT ON VIEW public.admin_named_sales_billing_rows IS 'Read-only named non-member sales and walk-ins. Explicit identities take precedence; conflicting identities stay unresolved. Underlying city RLS applies.';
DO $migration$
DECLARE d text;
BEGIN
 SELECT pg_get_functiondef('public.customer_report(text,text,text,date,date,text,text,text,uuid,integer,integer,timestamptz,text,text)'::regprocedure) INTO d;
 IF position('lb.billing_kind,lb.billing_name,lb.team_name,lb.registration_id FROM' IN d)=0 THEN RAISE EXCEPTION 'Unexpected customer report attribution'; END IF;
 d:=replace(d,'CASE WHEN lb.id IS NOT NULL THEN lb.payer_profile_id ELSE o.profile_id END AS profile_id,lb.billing_kind,lb.billing_name,lb.team_name,lb.registration_id FROM',
 'CASE WHEN lb.id IS NOT NULL THEN lb.payer_profile_id WHEN nb.id IS NOT NULL THEN nb.payer_profile_id ELSE o.profile_id END AS profile_id,coalesce(lb.billing_kind,nb.billing_kind) AS billing_kind,coalesce(lb.billing_name,nb.billing_name) AS billing_name,lb.team_name,lb.registration_id,CASE WHEN lb.id IS NOT NULL THEN ''team'' ELSE nb.billing_context END AS billing_context FROM');
 d:=replace(d,'LEFT JOIN public.admin_league_billing_rows lb ON lb.id=r.id','LEFT JOIN public.admin_league_billing_rows lb ON lb.id=r.id LEFT JOIN public.admin_named_sales_billing_rows nb ON nb.id=r.id');
 d:=replace(d,'e.billing_name AS customer,e.team_name,e.registration_id,e.city','e.billing_name AS customer,e.team_name,e.registration_id,e.billing_context,e.city');
 d:=replace(d,'coalesce(p.display_name,(SELECT lb.billing_name FROM public.admin_league_billing_rows lb WHERE lb.id=e.id)) customer',
 'coalesce(p.display_name,(SELECT lb.billing_name FROM public.admin_league_billing_rows lb WHERE lb.id=e.id),(SELECT nb.billing_name FROM public.admin_named_sales_billing_rows nb WHERE nb.id=e.id)) customer');
 IF position('nb.payer_profile_id' IN d)=0 OR position('e.registration_id,e.billing_context' IN d)=0 THEN RAISE EXCEPTION 'Named attribution patch failed'; END IF;
 EXECUTE d;
END $migration$;
