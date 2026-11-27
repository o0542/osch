DO $$
DECLARE school_uuid uuid; school_count integer;
BEGIN
 SELECT count(*) INTO school_count FROM public.schools;
 IF school_count > 1 THEN RAISE EXCEPTION 'Account repair requires an unambiguous school.'; END IF;
 IF school_count = 0 THEN
  INSERT INTO public.schools(name,code) VALUES ('School Management Portal','SMP') RETURNING id INTO school_uuid;
 ELSE SELECT id INTO school_uuid FROM public.schools; END IF;
 INSERT INTO public.profiles(id,full_name,email,role,access_level,status,school_id)
 SELECT u.id,coalesce(u.raw_user_meta_data->>'full_name',''),u.email,
 CASE WHEN u.id='95aeb939-a1d9-46c4-ba5f-1c53d2ea12a6'::uuid THEN 'super_admin'::public.app_role ELSE 'school_manager'::public.app_role END,
 CASE WHEN u.id='95aeb939-a1d9-46c4-ba5f-1c53d2ea12a6'::uuid THEN 'super_administrator'::public.access_level ELSE 'administrator'::public.access_level END,
 'active',school_uuid
 FROM auth.users u WHERE u.id IN ('95aeb939-a1d9-46c4-ba5f-1c53d2ea12a6'::uuid,'44aa8b09-bdfa-4549-bdb3-ced6c399443f'::uuid)
 ON CONFLICT(id) DO NOTHING;
 INSERT INTO public.user_roles(user_id,role,school_id)
 VALUES ('44aa8b09-bdfa-4549-bdb3-ced6c399443f','school_manager',school_uuid)
 ON CONFLICT(user_id,role) DO NOTHING;
 INSERT INTO public.school_memberships(user_id,school_id)
 SELECT id,school_id FROM public.profiles WHERE id IN ('95aeb939-a1d9-46c4-ba5f-1c53d2ea12a6','44aa8b09-bdfa-4549-bdb3-ced6c399443f')
 ON CONFLICT(user_id,school_id) DO NOTHING;
END $$;