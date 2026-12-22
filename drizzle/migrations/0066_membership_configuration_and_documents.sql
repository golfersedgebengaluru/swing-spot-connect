CREATE TABLE public.member_categories (
 key text PRIMARY KEY CHECK(key ~ '^[a-z][a-z0-9-]*$'),
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 80),
 active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX member_categories_name_idx ON public.member_categories(lower(name));
GRANT SELECT,INSERT,UPDATE ON public.member_categories TO authenticated;
GRANT ALL ON public.member_categories TO service_role;
ALTER TABLE public.member_categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read categories" ON public.member_categories FOR SELECT TO authenticated USING(public.is_admin_or_site_admin((select auth.uid())));
CREATE POLICY "Admin adds categories" ON public.member_categories FOR INSERT TO authenticated WITH CHECK(public.has_role((select auth.uid()),'admin'));
CREATE POLICY "Admin edits categories" ON public.member_categories FOR UPDATE TO authenticated USING(public.has_role((select auth.uid()),'admin')) WITH CHECK(public.has_role((select auth.uid()),'admin'));
INSERT INTO public.member_categories(key,name) VALUES ('member','Member'),('registered','Registered'),('non-registered','Guest'),('birdie','Birdie Member'),('coaching','Coaching Member'),('guest','Pre-registered'),('founder','Founder Member');
ALTER TABLE public.products ADD COLUMN member_category_key text REFERENCES public.member_categories(key);
CREATE INDEX products_member_category_idx ON public.products(member_category_key);
DO $$ DECLARE d text; BEGIN
 d:=pg_get_viewdef('public.products_public'::regclass,true);
 IF strpos(d,'FROM products')=0 THEN RAISE EXCEPTION 'Unexpected catalogue view'; END IF;
 d:=replace(d,'FROM products',', products.member_category_key FROM products');
 EXECUTE 'CREATE OR REPLACE VIEW public.products_public WITH (security_invoker=true) AS '||d;
END $$;
CREATE FUNCTION public.guard_member_category() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.user_type IS DISTINCT FROM OLD.user_type AND NOT EXISTS(SELECT 1 FROM public.member_categories WHERE key=NEW.user_type AND active) THEN RAISE EXCEPTION 'Choose an active member category'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER profiles_member_category BEFORE UPDATE OF user_type ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_member_category();
REVOKE ALL ON FUNCTION public.guard_member_category() FROM PUBLIC,anon,authenticated;
DO $$ DECLARE d text; old_sort text := $s$CASE coalesce(user_type,'registered') WHEN 'birdie' THEN 'Birdie Member' WHEN 'coaching' THEN 'Coaching Member' WHEN 'non-registered' THEN 'Guest' WHEN 'member' THEN 'Member' WHEN 'guest' THEN 'Pre-registered' ELSE 'Registered' END$s$; BEGIN
 d:=pg_get_functiondef('public.customer_report(text,text,text,date,date,text,text,text,uuid,integer,integer,timestamptz,text,text)'::regprocedure);
 IF strpos(d,$s$_type NOT IN ('all','pre-registered','registered','member')$s$)=0 OR strpos(d,$s$(_type='all' OR customer_status=_type)$s$)=0 THEN RAISE EXCEPTION 'Unexpected report filter'; END IF;
 d:=replace(d,$s$_type NOT IN ('all','pre-registered','registered','member')$s$,$s$(_type NOT IN ('all','pre-registered','registered','member') AND NOT EXISTS(SELECT 1 FROM public.member_categories WHERE 'category:'||key=_type))$s$);
 d:=replace(d,$s$(_type='all' OR customer_status=_type)$s$,$s$(_type='all' OR customer_status=_type OR 'category:'||user_type=_type)$s$);
 IF strpos(d,old_sort)=0 THEN RAISE EXCEPTION 'Unexpected category sort'; END IF;
 d:=replace(d,old_sort,$s$coalesce((SELECT mc.name FROM public.member_categories mc WHERE mc.key=coalesce(user_type,'registered')),user_type,'Registered')$s$);
 EXECUTE d;
END $$;
CREATE FUNCTION public.member_document_access(p_profile text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.profiles; uid uuid:=auth.uid();
BEGIN
 IF uid IS NULL OR NOT public.is_admin_or_site_admin(uid) OR p_profile !~ '^[0-9a-fA-F-]{36}$' THEN RETURN false; END IF;
 SELECT * INTO p FROM public.profiles WHERE id=p_profile::uuid;
 IF NOT FOUND THEN RETURN false; END IF;
 RETURN public.has_role(uid,'admin') OR public.has_city_access(uid,p.preferred_city) OR EXISTS(SELECT 1 FROM public.bookings b WHERE b.user_id IN(p.id,p.user_id) AND public.has_city_access(uid,b.city));
EXCEPTION WHEN invalid_text_representation THEN RETURN false;
END $$;
REVOKE ALL ON FUNCTION public.member_document_access(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.member_document_access(text) TO authenticated,service_role;
CREATE POLICY "Staff view member documents" ON storage.objects FOR SELECT TO authenticated USING(bucket_id='member-documents' AND public.member_document_access((storage.foldername(name))[1]));
CREATE POLICY "Staff upload member documents" ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='member-documents' AND public.member_document_access((storage.foldername(name))[1]));
