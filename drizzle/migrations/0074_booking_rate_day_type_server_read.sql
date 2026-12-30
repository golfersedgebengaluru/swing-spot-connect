ALTER FUNCTION public.booking_rate_day_type(uuid, timestamptz) SECURITY DEFINER;

COMMENT ON FUNCTION public.booking_rate_day_type(uuid, timestamptz) IS
  'Returns only the applicable weekday/weekend pricing key for a bay start instant; does not expose city configuration.';