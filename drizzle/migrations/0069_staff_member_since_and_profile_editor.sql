ALTER TABLE public.profiles ADD COLUMN member_since date;
COMMENT ON COLUMN public.profiles.member_since IS 'Optional staff-confirmed original joining date; does not alter purchased membership validity or finances.';
CREATE OR REPLACE FUNCTION public.guard_member_since() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF current_user IN ('anon','authenticated') AND ((TG_OP='INSERT' AND NEW.member_since IS NOT NULL) OR (TG_OP='UPDATE' AND NEW.member_since IS DISTINCT FROM OLD.member_since)) THEN
  IF TG_OP='INSERT' OR NOT public.member_document_access(OLD.id::text) THEN RAISE EXCEPTION 'Only authorized staff can correct Member since' USING ERRCODE='42501'; END IF;
 END IF;
 IF NEW.member_since > CURRENT_DATE THEN RAISE EXCEPTION 'Member since cannot be in the future'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_member_since BEFORE INSERT OR UPDATE OF member_since ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_member_since();
CREATE OR REPLACE FUNCTION public.update_staff_member_profile(p_profile uuid,p_name text,p_email text,p_phone text,p_city text,p_member_since date) RETURNS public.profiles LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result public.profiles;
BEGIN
 IF NOT public.member_document_access(p_profile::text) THEN RAISE EXCEPTION 'This member is outside your permitted locations' USING ERRCODE='42501'; END IF;
 IF nullif(trim(p_name),'') IS NULL THEN RAISE EXCEPTION 'Name is required'; END IF;
 IF p_member_since > CURRENT_DATE THEN RAISE EXCEPTION 'Member since cannot be in the future'; END IF;
 IF nullif(trim(p_city),'') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.bays WHERE city=trim(p_city)) THEN RAISE EXCEPTION 'Choose a configured location'; END IF;
 IF NOT public.has_role(auth.uid(),'admin') AND NOT public.has_city_access(auth.uid(),nullif(trim(p_city),'')) THEN RAISE EXCEPTION 'Choose one of your permitted locations' USING ERRCODE='42501'; END IF;
 UPDATE public.profiles SET display_name=trim(p_name),email=nullif(lower(trim(p_email)),''),phone=nullif(trim(p_phone),''),preferred_city=nullif(trim(p_city),''),member_since=p_member_since WHERE id=p_profile RETURNING * INTO result;
 IF NOT FOUND THEN RAISE EXCEPTION 'Member no longer exists'; END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.update_staff_member_profile(uuid,text,text,text,text,date) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.update_staff_member_profile(uuid,text,text,text,text,date) TO authenticated,service_role;