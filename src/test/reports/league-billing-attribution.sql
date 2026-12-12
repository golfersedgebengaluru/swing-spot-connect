-- Reporting attribution only: issued documents and money are never changed.
CREATE VIEW public.admin_league_billing_rows WITH (security_invoker=true) AS
SELECT r.id,t.id AS registration_id,coalesce(nullif(trim(origin.metadata->>'team_name'),''),t.team_name) AS team_name,t.created_by_admin_user_id AS created_by,
 CASE WHEN payer.n>1 THEN 'unattributed' WHEN payer.n=1 THEN 'member' WHEN nullif(trim(doc.billing_name),'') IS NOT NULL OR nullif(trim(r.guest_name),'') IS NOT NULL THEN 'non_member' ELSE 'unattributed' END AS billing_kind,
 CASE WHEN payer.n=1 THEN payer.profile_id END AS payer_profile_id,
 coalesce(nullif(trim(doc.billing_name),''),nullif(trim(r.guest_name),'')) AS billing_name
FROM public.revenue_transactions r
JOIN public.revenue_transactions origin ON origin.id=coalesce(r.original_transaction_id,r.id)
JOIN public.legacy_league_team_registrations t ON t.id::text=origin.metadata->>'registration_id'
 AND origin.source_ref='league_reg:'||t.id::text AND origin.metadata->>'league_id'=t.league_id::text

LEFT JOIN LATERAL (SELECT CASE WHEN count(*)=1 THEN min(i.customer_name) END billing_name FROM public.invoices i WHERE i.revenue_transaction_id=origin.id AND i.city=r.city AND i.invoice_type='invoice') doc ON true
LEFT JOIN LATERAL (
 SELECT count(DISTINCT p.id) n,min(p.id::text)::uuid profile_id FROM public.profiles p
 WHERE p.id IN (SELECT p2.id FROM public.profiles p2 WHERE (p2.id=origin.user_id OR p2.user_id=origin.user_id) AND (NOT t.created_by_admin OR origin.user_id IS DISTINCT FROM t.created_by_admin_user_id)
 UNION SELECT p2.id FROM public.invoices i JOIN public.profiles p2 ON p2.id=i.customer_user_id OR p2.user_id=i.customer_user_id WHERE i.revenue_transaction_id=origin.id AND i.city=r.city AND i.invoice_type='invoice' AND (NOT t.created_by_admin OR i.customer_user_id IS DISTINCT FROM t.created_by_admin_user_id))
) payer ON true
WHERE origin.transaction_type='league_registration' AND r.city=origin.city
 AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'site_admin'));
REVOKE ALL ON public.admin_league_billing_rows FROM PUBLIC,anon;
GRANT SELECT ON public.admin_league_billing_rows TO authenticated,service_role;
COMMENT ON VIEW public.admin_league_billing_rows IS 'Read-only exact registration/source attribution. Named non-member invoice recipients remain named billing parties, not inferred payers. A managed registration creator is never a customer identity. Missing or conflicting source references remain unresolved. Underlying RLS applies.';
DO $migration$
DECLARE d text;
BEGIN
 SELECT pg_get_functiondef('public.customer_report(text,text,text,date,date,text,text,text,uuid,integer,integer,timestamptz,text,text)'::regprocedure) INTO d;
 IF position('tax.tax_source,o.profile_id FROM' IN d)=0 OR position('exception_candidates AS (' IN d)=0 THEN RAISE EXCEPTION 'Unexpected customer report'; END IF;
 d:=replace(d,'tax.tax_source,o.profile_id FROM','tax.tax_source,CASE WHEN lb.id IS NOT NULL THEN lb.payer_profile_id ELSE o.profile_id END AS profile_id,lb.billing_kind,lb.billing_name,lb.team_name,lb.registration_id FROM');
 d:=replace(d,'LEFT JOIN public.admin_revenue_tax_rows tax ON tax.id=r.id','LEFT JOIN public.admin_revenue_tax_rows tax ON tax.id=r.id LEFT JOIN public.admin_league_billing_rows lb ON lb.id=r.id');
 d:=replace(d,'FROM eligible_revenue WHERE profile_id IS NOT NULL','FROM eligible_revenue WHERE profile_id IS NOT NULL AND coalesce(billing_kind,'''') NOT IN(''non_member'',''unattributed'')');
 d:=replace(d,'CASE WHEN e.profile_id IS NULL THEN ''Customer link unresolved'' END','CASE WHEN e.profile_id IS NULL AND coalesce(e.billing_kind,'''')<>''non_member'' THEN ''Customer link unresolved'' END');
 d:=replace(d,'FROM eligible_revenue e WHERE e.profile_id IS NULL OR','FROM eligible_revenue e WHERE (e.profile_id IS NULL AND coalesce(e.billing_kind,'''')<>''non_member'') OR');
 -- Existing tax exceptions are preserved, including non-member sales with missing tax.
 d:=replace(d,'p.display_name customer,e.city','coalesce(p.display_name,(SELECT lb.billing_name FROM public.admin_league_billing_rows lb WHERE lb.id=e.id)) customer,e.city');
 d:=replace(d,'), exception_candidates AS (',$cte$), non_member_billing AS (
 SELECT e.id,e.profile_id,e.billing_name AS customer,e.team_name,e.registration_id,e.city,e.revenue_date AS date,e.amount,e.currency,e.description,ARRAY[]::text[] AS reasons,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'number',i.invoice_number,'status',i.status,'type',i.invoice_type)) FROM public.invoices i WHERE i.revenue_transaction_id IN(e.id,e.original_transaction_id) AND i.city=ANY(v_cities)),'[]'::jsonb) AS documents
 FROM eligible_revenue e WHERE e.billing_kind='non_member' AND (_from IS NULL OR e.revenue_date>=_from) AND (_to IS NULL OR e.revenue_date<=_to)
 ), exception_candidates AS ($cte$);
 d:=replace(d,$old$'unlinked_revenue',(SELECT count(*) FROM eligible_revenue WHERE profile_id IS NULL)$old$,$new$'non_member_billing',coalesce((SELECT jsonb_agg(to_jsonb(n)) FROM (SELECT * FROM non_member_billing ORDER BY city,date,id LIMIT 1000) n),'[]'::jsonb),'non_member_billing_count',(SELECT count(*) FROM non_member_billing),'unlinked_revenue',(SELECT count(*) FROM eligible_revenue WHERE profile_id IS NULL AND coalesce(billing_kind,'')<>'non_member')$new$);
 IF position('''non_member_billing_count''' IN d)=0 THEN RAISE EXCEPTION 'Billing summary patch failed'; END IF;
 EXECUTE d;
END $migration$;
