DROP POLICY "Anyone can read page content" ON public.page_content;
CREATE POLICY "Published information pages readable" ON public.page_content FOR SELECT TO anon, authenticated USING (slug IN ('about', 'contact', 'terms', 'cookies', 'package-terms', 'privacy', 'booking-terms'));
CREATE POLICY "Admins can review all page content" ON public.page_content FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY "Config viewable by authenticated" ON public.loyalty_config;
CREATE POLICY "Member loyalty settings readable" ON public.loyalty_config FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL AND key IN ('program_name', 'usage_gate_percentage', 'points_currency_name', 'is_program_active'));

DROP POLICY "Bay config viewable by everyone" ON public.bay_config;
CREATE POLICY "Active bay settings readable" ON public.bay_config FOR SELECT TO anon, authenticated USING (is_active = true);

DROP POLICY "focus_drills readable by signed-in" ON public.focus_drills;
CREATE POLICY "Active coaching drill links readable" ON public.focus_drills FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.coaching_focuses f WHERE f.id = focus_id AND f.active = true) AND EXISTS (SELECT 1 FROM public.coaching_drills d WHERE d.id = drill_id AND d.active = true));

DROP POLICY "Products are viewable by everyone" ON public.products;
CREATE POLICY "Available public catalogue readable" ON public.products FOR SELECT TO anon, authenticated USING (corporate_account_id IS NULL AND (in_stock = true OR item_type = 'service'));
CREATE POLICY "Corporate members can read their catalogue" ON public.products FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL AND corporate_account_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.corporate_account_members m JOIN public.profiles p ON p.id = m.profile_id WHERE m.corporate_account_id = products.corporate_account_id AND (p.user_id = auth.uid() OR p.id = auth.uid())));
CREATE POLICY "Admins can review all products" ON public.products FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY "Events are viewable by everyone" ON public.events;
CREATE POLICY "Active events publicly readable" ON public.events FOR SELECT TO anon, authenticated USING (is_active = true);
CREATE POLICY "Admins can review all events" ON public.events FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY "Multipliers viewable by authenticated" ON public.loyalty_multipliers;
CREATE POLICY "Active loyalty multipliers readable" ON public.loyalty_multipliers FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL AND is_active = true);

DROP POLICY "Community posts viewable by authenticated" ON public.community_posts;
CREATE POLICY "Members can read shared community posts" ON public.community_posts FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = auth.uid() OR p.id = auth.uid()));
COMMENT ON POLICY "Members can read shared community posts" ON public.community_posts IS 'The community feed is shared among members, not private to each author. Require an authenticated identity with an existing member profile; existing ownership write rules remain unchanged.';

DROP POLICY "Bonuses viewable by authenticated" ON public.loyalty_bonuses;
CREATE POLICY "Active loyalty bonuses readable" ON public.loyalty_bonuses FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL AND is_active = true);

DROP POLICY "qc public read" ON public.quick_competitions;
CREATE POLICY "Published quick competitions readable" ON public.quick_competitions FOR SELECT TO anon, authenticated USING (status IN ('active', 'completed'));

DROP POLICY "Earning rules viewable by authenticated" ON public.loyalty_earning_rules;
CREATE POLICY "Active loyalty earning rules readable" ON public.loyalty_earning_rules FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL AND is_active = true);