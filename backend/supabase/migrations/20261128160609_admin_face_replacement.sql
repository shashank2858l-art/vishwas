alter table public.admin_face_codes drop constraint admin_face_codes_purpose_check;
alter table public.admin_face_codes add column factor_version uuid;
alter table public.admin_face_codes add constraint admin_face_codes_purpose_check
  check (purpose in ('login', 'enroll', 'delete', 'replace'));
alter table public.admin_face_codes add constraint admin_face_codes_replacement_version_check
  check ((purpose = 'replace') = (factor_version is not null));

create function public.replace_admin_face(
  p_user uuid, p_digest text, p_template text, p_expected_version uuid
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_version uuid;
begin
  -- Use the same per-admin lock as enrollment and deletion.
  perform 1 from public.users where id = p_user and role = 'admin' for update;
  if not found or p_template is null or length(p_template) not between 100 and 4096 then
    return null;
  end if;

  perform 1 from public.admin_face_factors
    where user_id = p_user and version = p_expected_version and template is not null
    for update;
  if not found then
    return null;
  end if;

  delete from public.admin_face_codes
    where user_id = p_user and digest = p_digest and purpose = 'replace'
      and factor_version = p_expected_version and expires_at > clock_timestamp();
  if not found then
    return null;
  end if;

  update public.admin_face_factors
    set template = p_template, enrolled_at = now(), version = gen_random_uuid()
    where user_id = p_user
    returning version into new_version;
  return new_version;
end;
$$;

revoke all on function public.replace_admin_face(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.replace_admin_face(uuid, text, text, uuid) to service_role;
