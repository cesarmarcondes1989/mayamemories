-- =====================================================================
-- Plano "Ilimitado": definido pelo dono da plataforma para um cliente.
-- * Não aparece na vitrine (active = false); só na ficha do cliente.
-- * Sem limite de baús, eventos, álbuns, convidados ou espaço por pessoa.
-- * A marca é limits.unlimited = true (explícita: plano sem a chave NÃO é
--   ilimitado por engano).
-- =====================================================================
insert into public.plans (key, name, tagline, audience, billing, features, limits, highlight, sort_order, active)
values ('ilimitado', 'Ilimitado', 'Plano especial definido pela plataforma', 'any', 'one_time',
        '["Baús ilimitados", "Eventos e álbuns ilimitados", "Convidados ilimitados", "Sem limite de espaço por pessoa"]',
        '{"unlimited": true, "vaults": null, "guests": null, "storage_gb": null}', false, 900, false)
on conflict (key) do update set limits = excluded.limits, active = false;

-- A conta dona deste baú está num plano ilimitado (e em dia)?
create or replace function public.vault_unlimited(p_vault uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.vaults v
    join public.accounts a on a.id = v.account_id
    join public.plans p on p.key = a.plan_key
    where v.id = p_vault and (p.limits ->> 'unlimited') = 'true'
      and a.plan_status in ('free', 'trial', 'active', 'past_due')
  )
$$;
revoke execute on function public.vault_unlimited(uuid) from public, anon;
grant execute on function public.vault_unlimited(uuid) to authenticated;

-- Criar baús: plano ilimitado não tem teto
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
  if (select count(*) from public.vaults where created_at > now() - interval '1 minute') >= 20 then
    raise exception 'too many requests' using errcode = '53400';
  end if;
  if exists (
    select 1 from public.accounts a join public.plans p on p.key = a.plan_key
    where a.owner_profile_id = v_profile and (p.limits ->> 'unlimited') = 'true'
      and a.plan_status in ('free', 'trial', 'active', 'past_due')
  ) then
    return new;
  end if;
  select (p.limits ->> 'vaults')::int into v_limit
  from public.accounts a join public.plans p on p.key = a.plan_key
  where a.owner_profile_id = v_profile and a.plan_status in ('free', 'trial', 'active', 'past_due')
  order by a.created_at limit 1;
  v_limit := greatest(coalesce(v_limit, 0), (select self_service_vault_limit from public.app_settings where id));
  if (select count(*) from public.vaults v join public.accounts a on a.id = v.account_id
      where a.owner_profile_id = v_profile and v.status <> 'archived') >= v_limit then
    raise exception 'vault limit reached' using errcode = '53400';
  end if;
  return new;
end;
$$;
