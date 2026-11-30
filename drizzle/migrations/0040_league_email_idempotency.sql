ALTER TABLE public.email_log ADD COLUMN idempotency_key text;
COMMENT ON COLUMN public.email_log.idempotency_key IS 'Trusted event/template/recipient send claim; retained on failure or logging outage to prevent automatic resubmission.';
WITH candidates AS (
  SELECT e.id, 'league-registration:' || r.id::text || ':' || e.template || ':' || lower(trim(e.recipient_email)) AS send_key,
    row_number() OVER (PARTITION BY r.id,e.template,lower(trim(e.recipient_email)) ORDER BY e.created_at,e.id) AS n
  FROM public.email_log e
  JOIN public.legacy_league_team_registrations r ON r.razorpay_payment_id = e.metadata->'data'->>'payment_ref'
  WHERE e.template IN ('league_team_created','admin_league_registration') AND e.status IN ('sent','pending')
), invite_candidates AS (
  SELECT e.id, 'league-registration:' || r.id::text || ':' || e.template || ':' || lower(trim(e.recipient_email)) AS send_key,
    row_number() OVER (PARTITION BY r.id,e.template,lower(trim(e.recipient_email)) ORDER BY e.created_at,e.id) AS n
  FROM public.email_log e
  JOIN public.legacy_league_team_registrations r ON r.team_name=e.metadata->'data'->>'team_name'
  JOIN public.leagues l ON l.id=r.league_id AND l.name=e.metadata->'data'->>'league_name'
  WHERE e.template='league_team_invite' AND e.status IN ('sent','pending')
    AND EXISTS (SELECT 1 FROM public.legacy_league_team_invites i WHERE i.team_registration_id=r.id AND lower(trim(i.email))=lower(trim(e.recipient_email)))
    AND (SELECT count(*) FROM public.legacy_league_team_registrations r2 JOIN public.leagues l2 ON l2.id=r2.league_id WHERE r2.team_name=r.team_name AND l2.name=l.name)=1
), claims AS (SELECT id,send_key FROM candidates WHERE n=1 UNION ALL SELECT id,send_key FROM invite_candidates WHERE n=1)
UPDATE public.email_log e SET idempotency_key=c.send_key FROM claims c WHERE e.id=c.id;
CREATE UNIQUE INDEX email_log_idempotency_key_unique ON public.email_log(idempotency_key) WHERE idempotency_key IS NOT NULL;