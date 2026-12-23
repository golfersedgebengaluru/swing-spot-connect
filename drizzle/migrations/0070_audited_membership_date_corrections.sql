-- Ordinary new sales still require a start on or after the sale date. Only the
-- audited correction operation below may backdate an existing purchased term.
ALTER TABLE public.memberships DROP CONSTRAINT memberships_dates_check;
ALTER TABLE public.memberships ADD CONSTRAINT memberships_dates_check CHECK (ends_on >= starts_on);

CREATE TABLE public.membership_date_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  membership_id uuid NOT NULL REFERENCES public.memberships(id),
  city text NOT NULL,
  old_starts_on date NOT NULL,
  old_ends_on date NOT NULL,
  old_validity_months integer NOT NULL,
  new_starts_on date NOT NULL,
  new_ends_on date NOT NULL,
  new_validity_months integer NOT NULL,
  reason text NOT NULL,
  changed_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX membership_date_changes_membership_idx ON public.membership_date_changes(membership_id);
CREATE INDEX membership_date_changes_city_idx ON public.membership_date_changes(city);
GRANT SELECT ON public.membership_date_changes TO authenticated;
GRANT ALL ON public.membership_date_changes TO service_role;
ALTER TABLE public.membership_date_changes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff view membership date corrections" ON public.membership_date_changes FOR SELECT TO authenticated
  USING (public.is_admin_or_site_admin((select auth.uid())) AND public.has_city_access((select auth.uid()), city));

CREATE FUNCTION public.correct_membership_dates(
  p_membership_id uuid,
  p_starts_on date,
  p_validity_months integer,
  p_expected_starts_on date,
  p_expected_ends_on date,
  p_expected_validity_months integer,
  p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  v_actor uuid := auth.uid();
  m public.memberships;
  v_end date;
  v_today date;
  v_tz text;
  v_auto_expire boolean := false;
  v_hours_closed numeric := 0;
BEGIN
  SELECT * INTO m FROM public.memberships WHERE id = p_membership_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Membership not found'; END IF;
  IF v_actor IS NULL OR NOT (public.is_admin_or_site_admin(v_actor) AND public.has_city_access(v_actor, m.city)) THEN
    RAISE EXCEPTION 'Administrator city access required' USING ERRCODE='42501';
  END IF;
  IF m.status <> 'active' THEN RAISE EXCEPTION 'Only an active membership can have its dates corrected'; END IF;
  IF p_expected_starts_on IS DISTINCT FROM m.starts_on
    OR p_expected_ends_on IS DISTINCT FROM m.ends_on
    OR p_expected_validity_months IS DISTINCT FROM m.validity_months THEN
    RAISE EXCEPTION 'Membership dates changed; refresh and try again';
  END IF;
  IF p_starts_on IS NULL THEN RAISE EXCEPTION 'Choose a membership start date'; END IF;
  IF p_validity_months IS NULL OR p_validity_months NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'Membership validity must be 1 to 60 months';
  END IF;
  IF length(trim(coalesce(p_reason,''))) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'Enter a correction reason';
  END IF;

  v_end := public.membership_end_date(p_starts_on, p_validity_months);
  IF p_starts_on = m.starts_on AND p_validity_months = m.validity_months THEN
    RETURN jsonb_build_object('success', true, 'unchanged', true, 'starts_on', m.starts_on, 'ends_on', m.ends_on,
      'validity_months', m.validity_months, 'hours_closed', 0);
  END IF;

  INSERT INTO public.membership_date_changes(
    membership_id, city, old_starts_on, old_ends_on, old_validity_months,
    new_starts_on, new_ends_on, new_validity_months, reason, changed_by
  ) VALUES (
    m.id, m.city, m.starts_on, m.ends_on, m.validity_months,
    p_starts_on, v_end, p_validity_months, trim(p_reason), v_actor
  );
  UPDATE public.memberships
    SET starts_on = p_starts_on, ends_on = v_end, validity_months = p_validity_months, updated_at = now()
    WHERE id = m.id;

  -- Apply the same city-timezone and expiry switch as the scheduled expiry job.
  -- Moving an ended plan forward never resurrects hours that were already closed.
  SELECT nullif(timezone,'') INTO v_tz FROM public.bay_config WHERE city = m.city;
  v_today := (now() AT TIME ZONE coalesce(v_tz, 'Asia/Kolkata'))::date;
  IF m.hours_state = 'active' AND v_end < v_today THEN
    SELECT coalesce(membership_hours_auto_expire, false) INTO v_auto_expire FROM public.bay_config WHERE city = m.city;
    v_hours_closed := public.close_membership_hours(m.id,
      CASE WHEN coalesce(v_auto_expire, false) THEN 'expired' ELSE 'kept' END,
      m.label || ' membership ended ' || to_char(v_end, 'DD Mon YYYY') || ' after date correction', v_actor);
  END IF;

  RETURN jsonb_build_object('success', true, 'unchanged', false, 'starts_on', p_starts_on, 'ends_on', v_end,
    'validity_months', p_validity_months, 'hours_closed', v_hours_closed);
END $$;
REVOKE ALL ON FUNCTION public.correct_membership_dates(uuid,date,integer,date,date,integer,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.correct_membership_dates(uuid,date,integer,date,date,integer,text) TO authenticated, service_role;
COMMENT ON COLUMN public.memberships.starts_on IS 'Purchased term start; existing terms may be changed only through the audited staff correction operation.';
COMMENT ON COLUMN public.memberships.ends_on IS 'Purchased term end derived from start and validity; drives recognition and configured hour expiry.';