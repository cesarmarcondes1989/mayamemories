-- =====================================================================
-- Clientes na plataforma
-- * Cada conta (cliente) tem plano, situação e validade
-- * Notas internas do dono da plataforma (o cliente não vê)
-- * Funções só para o dono com 2 fatores: lista de clientes, ficha com números
--   de uso (nunca o conteúdo das famílias), trocar plano e situação do baú
-- * O limite de baús que o cliente pode criar segue o plano dele
-- =====================================================================

alter table public.accounts
  add column plan_key text default 'gratis' references public.plans (key) on update cascade on delete set null,
  add column plan_status text not null default 'free'
    check (plan_status in ('free', 'trial', 'active', 'past_due', 'canceled')),
  add column plan_until date;

-- Notas internas ficam fora de accounts (o dono da conta lê a própria linha)
create table public.account_admin_notes (
  account_id uuid primary key references public.accounts (id) on delete cascade,
  notes text not null default '' check (char_length(notes) <= 4000),
  updated_at timestamptz not null default now()
);
alter table public.account_admin_notes enable row level security;
create policy account_notes_platform on public.account_admin_notes for all to authenticated
  using (public.is_platform_admin_strong()) with check (public.is_platform_admin_strong());

create or replace function public.require_platform_strong()
returns void
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin_strong() then
    raise exception 'platform admin with 2FA required' using errcode = '42501';
  end if;
end;
$$;

-- Lista de clientes com números de uso
create or replace function public.platform_customers(p_query text default null, p_limit int default 300)
returns table (
  account_id uuid, account_name text, owner_name text, owner_email text, created_at timestamptz,
  plan_key text, plan_status text, plan_until date,
  vaults int, child_vaults int, event_vaults int, archived_vaults int,
  people int, memories int, storage_bytes bigint, last_activity timestamptz
)
language plpgsql stable security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.require_platform_strong();
  return query
  with v as (
    select v.id, v.account_id, v.kind, v.status from public.vaults v where not v.is_demo
  ),
  agg as (
    select v.account_id,
      count(*)::int as vaults,
      count(*) filter (where v.kind = 'child')::int as child_vaults,
      count(*) filter (where v.kind = 'event')::int as event_vaults,
      count(*) filter (where v.status = 'archived')::int as archived_vaults,
      (select count(*) from public.people p where p.vault_id = any (array_agg(v.id)) and p.status = 'active')::int as people,
      (select count(*) from public.memories m where m.vault_id = any (array_agg(v.id)) and m.deleted_at is null
         and m.moderation_status not in ('draft', 'uploading'))::int as memories,
      (select coalesce(sum(a.size_bytes), 0) from public.media_assets a where a.vault_id = any (array_agg(v.id))
         and a.processing_status = 'ready')::bigint as storage_bytes,
      (select max(m.created_at) from public.memories m where m.vault_id = any (array_agg(v.id))) as last_memory
    from v group by v.account_id
  )
  select a.id, a.name, pr.display_name, lower(u.email), a.created_at,
         a.plan_key, a.plan_status, a.plan_until,
         coalesce(g.vaults, 0), coalesce(g.child_vaults, 0), coalesce(g.event_vaults, 0), coalesce(g.archived_vaults, 0),
         coalesce(g.people, 0), coalesce(g.memories, 0), coalesce(g.storage_bytes, 0),
         greatest(g.last_memory, pr.last_seen_at)
  from public.accounts a
  left join agg g on g.account_id = a.id
  left join public.profiles pr on pr.id = a.owner_profile_id
  left join auth.users u on u.id = pr.auth_user_id
  where not coalesce(pr.is_demo, false)
    and (p_query is null or p_query = ''
         or a.name ilike '%' || p_query || '%' or u.email ilike '%' || p_query || '%' or pr.display_name ilike '%' || p_query || '%')
  order by greatest(g.last_memory, pr.last_seen_at, a.created_at) desc nulls last
  limit greatest(1, least(p_limit, 1000));
end;
$$;

-- Ficha de um cliente: conta, notas e cada baú com seus números
create or replace function public.platform_customer(p_account uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_out jsonb;
begin
  perform public.require_platform_strong();
  select jsonb_build_object(
    'account', jsonb_build_object(
      'id', a.id, 'name', a.name, 'created_at', a.created_at,
      'plan_key', a.plan_key, 'plan_status', a.plan_status, 'plan_until', a.plan_until,
      'owner_name', pr.display_name, 'owner_email', lower(u.email), 'owner_last_seen', pr.last_seen_at,
      'notes', coalesce((select n.notes from public.account_admin_notes n where n.account_id = a.id), '')),
    'vaults', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id, 'title', v.title, 'slug', v.slug, 'kind', v.kind, 'status', v.status, 'created_at', v.created_at,
        'people', (select count(*) from public.people p where p.vault_id = v.id and p.status = 'active'),
        'guests', (select count(*) from public.people p where p.vault_id = v.id and p.joined_event_id is not null),
        'admins', (select count(*) from public.person_roles r where r.vault_id = v.id and r.role = 'admin' and r.revoked_at is null),
        'memories', (select count(*) from public.memories m where m.vault_id = v.id and m.deleted_at is null
                     and m.moderation_status not in ('draft', 'uploading')),
        'pending', (select count(*) from public.memories m where m.vault_id = v.id and m.deleted_at is null and m.moderation_status = 'pending_review'),
        'photos', (select count(*) from public.media_assets x where x.vault_id = v.id and x.processing_status = 'ready' and x.media_type = 'image'),
        'videos', (select count(*) from public.media_assets x where x.vault_id = v.id and x.processing_status = 'ready' and x.media_type = 'video'),
        'audios', (select count(*) from public.media_assets x where x.vault_id = v.id and x.processing_status = 'ready' and x.media_type = 'audio'),
        'storage_bytes', (select coalesce(sum(x.size_bytes), 0) from public.media_assets x where x.vault_id = v.id and x.processing_status = 'ready'),
        'events', (select count(*) from public.vault_events e where e.vault_id = v.id),
        'tokens', (select count(*) from public.nfc_tokens t where t.vault_id = v.id and t.status = 'active'),
        'last_memory_at', (select max(m.created_at) from public.memories m where m.vault_id = v.id),
        'last_seen_at', (select max(pp.last_seen_at) from public.people p join public.profiles pp on pp.id = p.profile_id where p.vault_id = v.id),
        'monthly', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(mo, 'YYYY-MM'), 'n',
                      (select count(*) from public.memories m where m.vault_id = v.id and m.deleted_at is null
                         and m.moderation_status not in ('draft', 'uploading')
                         and m.created_at >= mo and m.created_at < mo + interval '1 month')) order by mo), '[]'::jsonb)
                    from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') mo)
      ) order by v.created_at)
      from public.vaults v where v.account_id = a.id), '[]'::jsonb)
  ) into v_out
  from public.accounts a
  left join public.profiles pr on pr.id = a.owner_profile_id
  left join auth.users u on u.id = pr.auth_user_id
  where a.id = p_account;
  return v_out;
end;
$$;

create or replace function public.platform_set_account(p_account uuid, p_plan_key text, p_status text, p_until date, p_notes text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  a public.accounts;
begin
  perform public.require_platform_strong();
  select * into a from public.accounts where id = p_account for update;
  if a.id is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if p_plan_key is not null and not exists (select 1 from public.plans where key = p_plan_key) then
    raise exception 'unknown plan' using errcode = '22023';
  end if;
  update public.accounts set plan_key = p_plan_key, plan_status = p_status, plan_until = p_until where id = p_account;
  insert into public.account_admin_notes (account_id, notes, updated_at) values (p_account, left(coalesce(p_notes, ''), 4000), now())
  on conflict (account_id) do update set notes = excluded.notes, updated_at = now();
  insert into public.audit_events (vault_id, actor_profile_id, action, resource_type, resource_id, metadata)
  values (null, public.current_profile_id(), 'platform.account_plan', 'accounts', p_account::text,
          jsonb_build_object('from', jsonb_build_object('plan', a.plan_key, 'status', a.plan_status, 'until', a.plan_until),
                             'to', jsonb_build_object('plan', p_plan_key, 'status', p_status, 'until', p_until)));
end;
$$;

create or replace function public.platform_set_vault_status(p_vault uuid, p_status text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v public.vaults;
begin
  perform public.require_platform_strong();
  if p_status not in ('active', 'read_only', 'archived') then
    raise exception 'invalid status' using errcode = '22023';
  end if;
  select * into v from public.vaults where id = p_vault for update;
  if v.id is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  update public.vaults set status = p_status where id = p_vault;
  insert into public.audit_events (vault_id, actor_profile_id, action, resource_type, resource_id, metadata)
  values (p_vault, public.current_profile_id(), 'platform.vault_status', 'vaults', p_vault::text,
          jsonb_build_object('from', v.status, 'to', p_status));
end;
$$;

revoke execute on function public.require_platform_strong() from public, anon;
revoke execute on function public.platform_customers(text, int) from public, anon;
revoke execute on function public.platform_customer(uuid) from public, anon;
revoke execute on function public.platform_set_account(uuid, text, text, date, text) from public, anon;
revoke execute on function public.platform_set_vault_status(uuid, text) from public, anon;
grant execute on function public.require_platform_strong() to authenticated;
grant execute on function public.platform_customers(text, int) to authenticated;
grant execute on function public.platform_customer(uuid) to authenticated;
grant execute on function public.platform_set_account(uuid, text, text, date, text) to authenticated;
grant execute on function public.platform_set_vault_status(uuid, text) to authenticated;

-- O limite de baús que o cliente cria sozinho segue o plano dele
create or replace function public.guard_self_service_vault()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_profile uuid := public.current_profile_id();
  v_limit int;
begin
  if v_profile is null or public.is_platform_admin_strong() then
    return new;
  end if;
  if exists (select 1 from public.profiles where id = v_profile and is_demo) then
    raise exception 'demo accounts cannot create vaults' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('self_service_vault:' || v_profile::text));
  select (p.limits ->> 'vaults')::int into v_limit
  from public.accounts a join public.plans p on p.key = a.plan_key
  where a.owner_profile_id = v_profile and a.plan_status in ('free', 'trial', 'active', 'past_due')
  order by a.created_at limit 1;
  v_limit := greatest(coalesce(v_limit, 0), (select self_service_vault_limit from public.app_settings where id));
  if (select count(*) from public.vaults v join public.accounts a on a.id = v.account_id
      where a.owner_profile_id = v_profile and v.status <> 'archived') >= v_limit then
    raise exception 'vault limit reached' using errcode = '53400';
  end if;
  if (select count(*) from public.vaults where created_at > now() - interval '1 minute') >= 20 then
    raise exception 'too many requests' using errcode = '53400';
  end if;
  return new;
end;
$$;
