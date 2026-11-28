create table public.admin_face_factors (
  user_id uuid primary key references public.users(id) on delete cascade,
  version uuid not null default gen_random_uuid(),
  template text,
  enrolled_at timestamptz,
  check ((template is null) = (enrolled_at is null))
);

create table public.admin_face_codes (
  user_id uuid not null references public.users(id) on delete cascade,
  digest text not null check (digest ~ '^[0-9a-f]{64}$'),
  purpose text not null check (purpose in ('login', 'enroll', 'delete')),
  expires_at timestamptz not null default (now() + interval '7 days'),
  primary key (user_id, digest)
);

alter table public.admin_face_factors enable row level security;
alter table public.admin_face_codes enable row level security;
revoke all on public.admin_face_factors, public.admin_face_codes from public, anon, authenticated;
grant select, insert, update, delete on public.admin_face_factors, public.admin_face_codes to service_role;

create function public.consume_admin_face_code(
  p_user uuid, p_digest text, p_purpose text, p_template text default null
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  result_version uuid;
begin
  -- Serialize enrollment, deletion and code redemption for the same administrator.
  perform 1 from public.users where id = p_user and role = 'admin' for update;
  if not found or p_purpose not in ('login', 'enroll', 'delete') then
    return null;
  end if;

  if p_purpose = 'enroll' and (
    p_template is null or length(p_template) not between 100 and 4096
    or exists (select 1 from public.admin_face_factors where user_id = p_user and template is not null)
  ) then
    return null;
  end if;
  if p_purpose = 'delete' and not exists (
    select 1 from public.admin_face_factors where user_id = p_user and template is not null
  ) then
    return null;
  end if;

  delete from public.admin_face_codes
    where user_id = p_user and digest = p_digest and purpose = p_purpose and expires_at > now();
  if not found then
    return null;
  end if;

  if p_purpose = 'enroll' then
    insert into public.admin_face_factors (user_id, template, enrolled_at)
      values (p_user, p_template, now())
      on conflict (user_id) do update
        set template = excluded.template, enrolled_at = excluded.enrolled_at, version = gen_random_uuid()
      returning version into result_version;
  elsif p_purpose = 'delete' then
    update public.admin_face_factors
      set template = null, enrolled_at = null, version = gen_random_uuid()
      where user_id = p_user returning version into result_version;
    -- Invalidate any outstanding enrollment grants for the deleted template.
    delete from public.admin_face_codes where user_id = p_user and purpose = 'enroll';
  else
    insert into public.admin_face_factors (user_id) values (p_user) on conflict do nothing;
    select version into result_version from public.admin_face_factors where user_id = p_user;
  end if;
  return result_version;
end;
$$;

revoke all on function public.consume_admin_face_code(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.consume_admin_face_code(uuid, text, text, text) to service_role;
