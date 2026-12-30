DROP POLICY IF EXISTS "Admins manage city weekend rate dates" ON public.city_weekend_rate_dates;
DROP POLICY IF EXISTS "Weekend rate dates viewable by everyone" ON public.city_weekend_rate_dates;

CREATE POLICY "Weekend rate dates public read"
  ON public.city_weekend_rate_dates
  FOR SELECT TO anon
  USING (true);

CREATE POLICY "Weekend rate dates member read"
  ON public.city_weekend_rate_dates
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Admins insert city weekend rate dates"
  ON public.city_weekend_rate_dates
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role((select auth.uid()), 'admin'::public.app_role)
    OR (
      public.has_role((select auth.uid()), 'site_admin'::public.app_role)
      AND public.has_city_access((select auth.uid()), city)
    )
  );

CREATE POLICY "Admins update city weekend rate dates"
  ON public.city_weekend_rate_dates
  FOR UPDATE TO authenticated
  USING (
    public.has_role((select auth.uid()), 'admin'::public.app_role)
    OR (
      public.has_role((select auth.uid()), 'site_admin'::public.app_role)
      AND public.has_city_access((select auth.uid()), city)
    )
  )
  WITH CHECK (
    public.has_role((select auth.uid()), 'admin'::public.app_role)
    OR (
      public.has_role((select auth.uid()), 'site_admin'::public.app_role)
      AND public.has_city_access((select auth.uid()), city)
    )
  );

CREATE POLICY "Admins delete city weekend rate dates"
  ON public.city_weekend_rate_dates
  FOR DELETE TO authenticated
  USING (
    public.has_role((select auth.uid()), 'admin'::public.app_role)
    OR (
      public.has_role((select auth.uid()), 'site_admin'::public.app_role)
      AND public.has_city_access((select auth.uid()), city)
    )
  );

DO $do$
DECLARE
  original text;
  updated text;
BEGIN
  original := pg_get_functiondef('public.resolve_product_for_revenue(uuid,text,text,uuid,uuid,jsonb)'::regprocedure);
  updated := regexp_replace(
    original,
    'CASE WHEN EXTRACT\(DOW FROM \(b\.start_time AT TIME ZONE ''Asia/Kolkata''\)\) IN \(0, 6\)\s+THEN ''weekend'' ELSE ''weekday'' END',
    'public.booking_rate_day_type(b.bay_id, b.start_time)',
    'i'
  );
  IF updated = original OR updated NOT LIKE '%public.booking_rate_day_type(b.bay_id, b.start_time)%' THEN
    RAISE EXCEPTION 'Could not update booking rate-day resolution in resolve_product_for_revenue';
  END IF;
  EXECUTE updated;
END;
$do$;