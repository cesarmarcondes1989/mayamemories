-- =====================================================================
-- Modo suporte ("ver como o cliente", só leitura)
-- * Só o dono da plataforma com 2 fatores abre, sempre com um motivo.
-- * Entra como o DONO do baú, por 30 minutos, numa sessão marcada: o app
--   bloqueia qualquer gravação enquanto essa sessão estiver ativa.
-- * Fica registrado na auditoria DO BAÚ: a família vê que o suporte entrou,
--   quando e por quê.
-- * Encerrar (ou expirar) derruba a sessão de login criada para o suporte.
-- =====================================================================

create table public.support_sessions (
  id uuid primary key default gen_random_uuid(),
  admin_profile_id uuid not null references public.profiles (id),
  target_profile_id uuid not null references public.profiles (id),
  vault_id uuid not null references public.vaults (id) on delete cascade,
  reason text not null check (char_length(trim(reason)) between 5 and 500),
  token_hash text unique check (token_hash ~ '^[0-9a-f]{64}$'),
  token_expires_at timestamptz,
  auth_session_id uuid unique,
  created_at timestamptz not null default now(),
  entered_at timestamptz,
  expires_at timestamptz not null,
  ended_at timestamptz
);
create index support_sessions_vault_idx on public.support_sessions (vault_id, created_at desc);
alter table public.support_sessions enable row level security;
create policy support_sessions_platform_read on public.support_sessions for select to authenticated
  using (public.is_platform_admin_strong());
revoke insert, update, delete on public.support_sessions from authenticated, anon;

-- Abre o pedido (o servidor cria o link de uso único em seguida)
create or replace function public.platform_support_start(p_vault uuid, p_reason text)
returns table (support_id uuid, target_auth_user_id uuid)
language plpgsql security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.current_profile_id();
  v_target uuid;
  v_auth uuid;
  v_id uuid;
begin
  perform public.require_platform_strong();
  if char_length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'reason required' using errcode = '22023';
  end if;
  select a.owner_profile_id into v_target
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
  values (p_vault, v_admin, 'support.view_started', 'support_sessions', v_id::text,
          jsonb_build_object('reason', left(trim(p_reason), 500), 'read_only', true, 'minutes', 30));
  return query select v_id, v_auth;
end;
$$;

-- Estado da sessão de login ATUAL: 'active', 'expired' ou null (não é suporte)
create or replace function public.support_state()
returns table (state text, vault_id uuid, expires_at timestamptz, reason text)
language sql stable security definer
set search_path = ''
as $$
  select case when s.ended_at is not null or s.expires_at <= now() then 'expired' else 'active' end,
         s.vault_id, s.expires_at, s.reason
  from public.support_sessions s
  where s.auth_session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid
$$;

create or replace function public.drop_auth_session(p_session uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if p_session is not null and to_regclass('auth.sessions') is not null then
    execute 'delete from auth.sessions where id = $1' using p_session;
  end if;
end;
$$;
revoke execute on function public.drop_auth_session(uuid) from public, anon, authenticated;

-- Encerrar pela própria sessão de suporte (botão "Sair do modo suporte")
create or replace function public.support_end()
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  s public.support_sessions;
begin
  select * into s from public.support_sessions
  where auth_session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid;
  if s.id is null then
    return;
  end if;
  if s.ended_at is null then
    update public.support_sessions set ended_at = now() where id = s.id;
    insert into public.audit_events (vault_id, actor_profile_id, action, resource_type, resource_id, metadata)
    values (s.vault_id, s.admin_profile_id, 'support.view_ended', 'support_sessions', s.id::text, '{}'::jsonb);
  end if;
  perform public.drop_auth_session(s.auth_session_id);
end;
$$;

-- Faxina: sessões vencidas perdem o login (chamado pelo cron, service role)
create or replace function public.support_expire()
returns int
language plpgsql security definer
set search_path = ''
as $$
declare
  s record;
  n int := 0;
begin
  for s in select * from public.support_sessions
           where (ended_at is null and expires_at <= now()) or (ended_at is not null and auth_session_id is not null and ended_at > now() - interval '2 days')
  loop
    if s.ended_at is null then
      update public.support_sessions set ended_at = now() where id = s.id;
      insert into public.audit_events (vault_id, actor_profile_id, action, resource_type, resource_id, metadata)
      values (s.vault_id, s.admin_profile_id, 'support.view_ended', 'support_sessions', s.id::text, '{"expired": true}'::jsonb);
    end if;
    perform public.drop_auth_session(s.auth_session_id);
    n := n + 1;
  end loop;
  return n;
end;
$$;

revoke execute on function public.platform_support_start(uuid, text) from public, anon;
revoke execute on function public.support_state() from public, anon;
revoke execute on function public.support_end() from public, anon;
revoke execute on function public.support_expire() from public, anon, authenticated;
grant execute on function public.platform_support_start(uuid, text) to authenticated;
grant execute on function public.support_state() to authenticated;
grant execute on function public.support_end() to authenticated;
