DROP POLICY IF EXISTS "Bays viewable by everyone" ON public.bays;

CREATE POLICY "Active bays viewable by everyone"
ON public.bays FOR SELECT
USING (is_active = true);

COMMENT ON POLICY "Active bays viewable by everyone" ON public.bays IS
  'Public and member reads are limited to active bays; master admins and authorized city admins retain their separate scoped access to inactive bays.';