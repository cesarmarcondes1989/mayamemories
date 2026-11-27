-- =====================================================================
-- Excluir um cliente (conta de teste, pedido de exclusão pela LGPD)
-- * Só o dono da plataforma com 2 fatores, digitando o e-mail do cliente
--   para confirmar. Nunca a própria conta nem a conta de demonstração.
-- * Apaga os baús da conta (com tudo dentro), a conta e as pessoas que só
--   existiam nesses baús. Devolve os logins (auth) que o servidor deve
--   apagar em seguida; os arquivos o servidor apaga antes de chamar.
-- * A auditoria continua só de acréscimo, com duas exceções controladas:
--   some junto com o baú apagado e pode perder o autor (anonimizar).
-- * Fica um registro na auditoria da plataforma (sem conteúdo).
-- =====================================================================

create or replace function public.forbid_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- O baú foi apagado: o registro dele vai junto (exclusão de conta)
  if tg_op = 'DELETE' and old.vault_id is not null
     and not exists (select 1 from public.vaults where id = old.vault_id) then
    return old;
  end if;
  -- Pessoa excluída: o registro fica, sem o autor
  if tg_op = 'UPDATE' and old.actor_profile_id is not null and new.actor_profile_id is null
     and new.id = old.id and new.action = old.action and new.resource_type = old.resource_type
     and new.resource_id is not distinct from old.resource_id and new.metadata = old.metadata
     and new.created_at = old.created_at and new.vault_id is not distinct from old.vault_id then
    return new;
  end if;
  raise exception 'audit_events is append-only' using errcode = '42501';
end;
$$;

-- Os gatilhos de auditoria por linha não registram o que a exclusão apaga
create or replace function public.audit_row_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else '{}'::jsonb end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else '{}'::jsonb end;
  v_changed text[];
  v_meta jsonb := '{}'::jsonb;
  v_id text;
  v_key text;
  v_vault uuid;
begin
  -- Exclusão de conta pela plataforma: o baú inteiro some junto com o registro dele
  if current_setting('app.deleting_account', true) = 'on' then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' then
    select array_agg(k) into v_changed
    from jsonb_object_keys(v_new) k
    where k not in ('updated_at', 'last_scanned_at', 'last_seen_at')
      and (v_new -> k) is distinct from (v_old -> k);
    if v_changed is null then
      return new;
    end if;
    v_meta := jsonb_build_object('changed', to_jsonb(v_changed));
  end if;
  foreach v_key in array array['status', 'moderation_status', 'visibility', 'processing_status', 'role'] loop
    if (v_new ? v_key or v_old ? v_key) and (v_new -> v_key) is distinct from (v_old -> v_key) then
      v_meta := v_meta || jsonb_build_object(v_key, jsonb_build_object('from', v_old -> v_key, 'to', v_new -> v_key));
    end if;
  end loop;
  v_id := coalesce(v_new ->> 'id', v_old ->> 'id', v_new ->> 'group_id', v_old ->> 'group_id');
  v_vault := coalesce(v_new ->> 'vault_id', v_old ->> 'vault_id')::uuid;
  if v_vault is null and tg_table_name = 'vaults' then
    v_vault := v_id::uuid;
  end if;
  if v_vault is null and tg_table_name = 'access_group_members' then
    select vault_id into v_vault from public.access_groups where id = coalesce(v_new ->> 'group_id', v_old ->> 'group_id')::uuid;
  end if;
  insert into public.audit_events (vault_id, actor_profile_id, action, resource_type, resource_id, metadata)
  values (v_vault, public.current_profile_id(), tg_table_name || '.' || lower(tg_op), tg_table_name, v_id, v_meta);
  return coalesce(new, old);
end;
$$;


create or replace function public.platform_delete_account(p_account uuid, p_confirm text)
returns table (deleted_auth_user_id uuid)
language plpgsql security definer
set search_path = ''
as $$
declare
  a public.accounts;
  v_admin uuid := public.current_profile_id();
  v_email text;
  v_vaults uuid[];
  v_people uuid[];
  v_profile uuid;
  v_auth uuid;
begin
  perform public.require_platform_strong();
  select * into a from public.accounts where id = p_account for update;
  if a.id is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if a.owner_profile_id = v_admin then
    raise exception 'you cannot delete your own account' using errcode = '42501';
  end if;
  if exists (select 1 from public.vaults where account_id = a.id and is_demo) then
    raise exception 'demo account cannot be deleted' using errcode = '42501';
  end if;
  select lower(u.email) into v_email
  from public.profiles p join auth.users u on u.id = p.auth_user_id where p.id = a.owner_profile_id;
  if lower(trim(coalesce(p_confirm, ''))) is distinct from coalesce(v_email, lower(a.name)) then
    raise exception 'confirmation does not match' using errcode = '22023';
  end if;

  select coalesce(array_agg(id), '{}') into v_vaults from public.vaults where account_id = a.id;
  -- Quem participa destes baús (e o dono), antes de apagar
  select coalesce(array_agg(distinct x), '{}') into v_people from (
    select profile_id as x from public.people where vault_id = any (v_vaults) and profile_id is not null
    union select a.owner_profile_id where a.owner_profile_id is not null
  ) s;

  insert into public.audit_events (vault_id, actor_profile_id, action, resource_type, resource_id, metadata)
  values (null, v_admin, 'platform.account_deleted', 'accounts', a.id::text,
          jsonb_build_object('account_name', a.name, 'vaults', coalesce(array_length(v_vaults, 1), 0)));

  perform set_config('app.deleting_account', 'on', true);
  delete from public.vaults where id = any (v_vaults);
  delete from public.account_admin_notes where account_id = a.id;
  delete from public.accounts where id = a.id;

  -- Pessoas que só existiam nestes baús: some o perfil e o login
  foreach v_profile in array v_people loop
    if exists (select 1 from public.people where profile_id = v_profile)
       or exists (select 1 from public.platform_admins where profile_id = v_profile)
       or exists (select 1 from public.accounts where owner_profile_id = v_profile) then
      continue;
    end if;
    select auth_user_id into v_auth from public.profiles where id = v_profile;
    update public.audit_events set actor_profile_id = null where actor_profile_id = v_profile;
    delete from public.support_sessions where admin_profile_id = v_profile or target_profile_id = v_profile;
    begin
      delete from public.profiles where id = v_profile;
    exception when foreign_key_violation then
      -- Ainda citado em outro lugar: fica desativado e sem nome
      update public.profiles set status = 'disabled', display_name = 'Conta excluída', avatar_path = null where id = v_profile;
    end;
    if v_auth is not null then
      deleted_auth_user_id := v_auth;
      return next;
    end if;
  end loop;
  perform set_config('app.deleting_account', 'off', true);
end;
$$;
revoke execute on function public.platform_delete_account(uuid, text) from public, anon;
grant execute on function public.platform_delete_account(uuid, text) to authenticated;
