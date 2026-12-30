ALTER TABLE public.bay_config
  ADD COLUMN weekend_rate_peak_enabled boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.bay_config.weekend_rate_peak_enabled IS
  'When true, weekday bookings starting in the bay''s peak window use weekend pricing.';

CREATE TABLE public.city_weekend_rate_dates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  city text NOT NULL,
  override_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT city_weekend_rate_dates_city_date_key UNIQUE (city, override_date)
);

GRANT SELECT ON public.city_weekend_rate_dates TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.city_weekend_rate_dates TO authenticated;
GRANT ALL ON public.city_weekend_rate_dates TO service_role;

ALTER TABLE public.city_weekend_rate_dates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Weekend rate dates viewable by everyone"
  ON public.city_weekend_rate_dates
  FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Admins manage city weekend rate dates"
  ON public.city_weekend_rate_dates
  FOR ALL TO authenticated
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

CREATE OR REPLACE FUNCTION public.booking_rate_day_type(
  p_bay_id uuid,
  p_start_time timestamptz
)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_city text;
  v_timezone text;
  v_peak_enabled boolean := false;
  v_date date;
  v_dow integer;
  v_local_time time;
BEGIN
  IF p_bay_id IS NULL OR p_start_time IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT b.city,
         COALESCE(bc.timezone, 'Asia/Kolkata'),
         COALESCE(bc.weekend_rate_peak_enabled, false)
    INTO v_city, v_timezone, v_peak_enabled
    FROM public.bays b
    LEFT JOIN public.bay_config bc ON bc.city = b.city
   WHERE b.id = p_bay_id;

  IF v_city IS NULL THEN
    RETURN NULL;
  END IF;

  v_date := (p_start_time AT TIME ZONE v_timezone)::date;
  v_dow := EXTRACT(DOW FROM v_date)::integer;

  IF v_dow IN (0, 6) THEN
    RETURN 'weekend';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.city_weekend_rate_dates d
     WHERE d.city = v_city
       AND d.override_date = v_date
  ) THEN
    RETURN 'weekend';
  END IF;

  IF v_peak_enabled THEN
    v_local_time := (p_start_time AT TIME ZONE v_timezone)::time;
    IF EXISTS (
      SELECT 1
        FROM public.bay_peak_hours ph
       WHERE ph.bay_id = p_bay_id
         AND (
           ph.day_of_week = v_dow
           OR (
             ph.day_of_week IS NULL
             AND NOT EXISTS (
               SELECT 1
                 FROM public.bay_peak_hours specific
                WHERE specific.bay_id = p_bay_id
                  AND specific.day_of_week = v_dow
             )
           )
         )
         AND v_local_time >= ph.peak_start
         AND v_local_time < ph.peak_end
    ) THEN
      RETURN 'weekend';
    END IF;
  END IF;

  RETURN 'weekday';
END;
$$;

REVOKE ALL ON FUNCTION public.booking_rate_day_type(uuid, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.booking_rate_day_type(uuid, timestamptz) TO anon, authenticated, service_role;