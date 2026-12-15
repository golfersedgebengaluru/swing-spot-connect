-- Preserve public legal-policy history, but do not expose drafts or internal slugs.
ALTER POLICY "Anyone can read policy versions" ON public.policy_versions
  TO anon, authenticated
  USING (slug IN ('terms', 'privacy') AND published_at <= now());

-- Public image URLs remain public; listing and authenticated downloads are scoped.
-- Retain the same staff scopes as the existing upload/update/delete rules.
ALTER POLICY "League assets publicly readable" ON storage.objects
  TO authenticated
  USING (
    bucket_id = 'league-assets'
    AND (
      owner_id = (SELECT auth.uid()::text)
      OR (SELECT public.is_admin_or_site_admin((SELECT auth.uid())))
      OR EXISTS (
        SELECT 1 FROM public.league_roles lr
        WHERE lr.user_id = (SELECT auth.uid())
          AND lr.role IN ('franchise_admin', 'league_admin')
          AND lr.tenant_id::text = (storage.foldername(objects.name))[1]
      )
    )
  );

ALTER POLICY "qc sponsor public read" ON storage.objects
  TO authenticated
  USING (
    bucket_id = 'quick-comp-sponsors'
    AND (
      owner_id = (SELECT auth.uid()::text)
      OR (SELECT public.is_admin_or_site_admin((SELECT auth.uid())))
    )
  );