-- =====================================================================
-- Plataforma: ver TODOS os baús e os cadastros recentes
-- * Todos os baús (inclusive de contas sem dono, arquivados e de evento),
--   com o e-mail do dono e números de uso — nunca o conteúdo.
-- * Cadastros recentes: quem criou login e se tem (ou não) baú próprio,
--   para achar o "criei e não apareceu".
-- * Só o dono da plataforma com 2 fatores.
-- =====================================================================
create or replace function public.platform_all_vaults(p_query text default null, p_limit int default 500)
returns table (
  vault_id uuid, title text, subject_name text, kind text, status text, is_demo boolean, created_at timestamptz,
  account_id uuid, account_name text, owner_name text, owner_email text, plan_key text,
  people int, memories int, events int, last_activity timestamptz
)
language plpgsql stable security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.require_platform_strong();
  return query
  select v.id, v.title, v.subject_name, v.kind, v.status, v.is_demo, v.created_at,
         a.id, a.name, pr.display_name, lower(u.email), a.plan_key,
         (select count(*) from public.people p where p.vault_id = v.id and p.status = 'active')::int,
         (select count(*) from public.memories m where m.vault_id = v.id and m.deleted_at is null and m.moderation_status not in ('draft', 'uploading'))::int,
         (select count(*) from public.vault_events e where e.vault_id = v.id)::int,
         (select max(m.created_at) from public.memories m where m.vault_id = v.id)
  from public.vaults v
  left join public.accounts a on a.id = v.account_id
  left join public.profiles pr on pr.id = a.owner_profile_id
  left join auth.users u on u.id = pr.auth_user_id
  where p_query is null or p_query = ''
     or v.title ilike '%' || p_query || '%' or v.subject_name ilike '%' || p_query || '%'
     or u.email ilike '%' || p_query || '%' or pr.display_name ilike '%' || p_query || '%'
  order by v.created_at desc
  limit greatest(1, least(p_limit, 2000));
end;
$$;

create or replace function public.platform_recent_signups(p_days int default 60)
returns table (
  profile_id uuid, display_name text, email text, created_at timestamptz, last_seen_at timestamptz,
  via text, owns_vaults int, member_vaults int, account_id uuid
)
language plpgsql stable security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.require_platform_strong();
  return query
  select pr.id, pr.display_name, lower(u.email), pr.created_at, pr.last_seen_at,
         coalesce(u.raw_user_meta_data ->> 'via', 'convite'),
         (select count(*) from public.vaults v join public.accounts a on a.id = v.account_id where a.owner_profile_id = pr.id)::int,
         (select count(*) from public.people p where p.profile_id = pr.id and p.status = 'active')::int,
         (select a.id from public.accounts a where a.owner_profile_id = pr.id order by a.created_at limit 1)
  from public.profiles pr
  left join auth.users u on u.id = pr.auth_user_id
  where pr.created_at > now() - make_interval(days => greatest(1, least(p_days, 365)))
    and not coalesce(pr.is_demo, false)
    and (u.email is null or u.email not like 'nfc-%')
  order by pr.created_at desc
  limit 500;
end;
$$;

revoke execute on function public.platform_all_vaults(text, int) from public, anon;
revoke execute on function public.platform_recent_signups(int) from public, anon;
grant execute on function public.platform_all_vaults(text, int) to authenticated;
grant execute on function public.platform_recent_signups(int) to authenticated;

-- Modo suporte vale para a CONTA inteira do cliente: a visita fica registrada
-- na auditoria de todos os baús dele (a família de cada um vê).
create or replace function public.platform_support_start(p_vault uuid, p_reason text)
returns table (support_id uuid, target_auth_user_id uuid)
language plpgsql security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.current_profile_id();
  v_target uuid;
  v_account uuid;
  v_auth uuid;
  v_id uuid;
begin
  perform public.require_platform_strong();
  if char_length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'reason required' using errcode = '22023';
  end if;
  select a.owner_profile_id, a.id into v_target, v_account
  from public.vaults v join public.accounts a on a.id = v.account_id
  where v.id = p_vault and not v.is_demo;
  if v_target is null then
    raise exception 'vault not found' using errcode = 'P0002';
  end if;
  if v_target = v_admin then
    raise exception 'this is your own vault' using errcode = '22023';
  end if;
  select auth_user_id into v_auth from public.profiles where id = v_target;
  insert into public.support_sessions (admin_profile_id, target_profile_id, vault_id, reason, expires_at)
  values (v_admin, v_target, p_vault, left(trim(p_reason), 500), now() + interval '30 minutes')
  returning id into v_id;
  insert into public.audit_events (vault_id, actor_profile_id, action, resource_type, resource_id, metadata)
  select v.id, v_admin, 'support.view_started', 'support_sessions', v_id::text,
         jsonb_build_object('reason', left(trim(p_reason), 500), 'read_only', true, 'minutes', 30, 'whole_account', true)
  from public.vaults v where v.account_id = v_account and not v.is_demo;
  return query select v_id, v_auth;
end;
$$;
