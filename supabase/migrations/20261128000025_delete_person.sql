-- =====================================================================
-- Excluir uma pessoa de dentro do baú (admin do baú)
-- * Apaga a pessoa e TUDO o que ela enviou neste baú: memórias (com os
--   arquivos), comentários e visitas. Confirmação: digitar o nome dela.
-- * Não exclui a si mesmo, o dono do baú nem outro administrador (tire o
--   papel de administrador antes).
-- * Se a pessoa não participa de nenhum outro baú, o perfil some e o login
--   volta para o servidor apagar. Os arquivos também voltam para o servidor.
-- * Fica na auditoria do baú (sem conteúdo).
-- =====================================================================

create or replace function public.admin_delete_person(p_person_id uuid, p_confirm_name text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  p public.people;
  v_admin uuid;
  v_owner uuid;
  v_paths text[];
  v_memories int;
  v_auth uuid;
begin
  select * into p from public.people where id = p_person_id for update;
  if p.id is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  v_admin := public.require_vault_admin(p.vault_id);
  if lower(trim(coalesce(p_confirm_name, ''))) <> lower(trim(p.display_name)) then
    raise exception 'confirmation does not match' using errcode = '22023';
  end if;
  if p.profile_id is not null and p.profile_id = v_admin then
    raise exception 'you cannot delete yourself' using errcode = '42501';
  end if;
  select a.owner_profile_id into v_owner from public.vaults v join public.accounts a on a.id = v.account_id where v.id = p.vault_id;
  if p.profile_id is not null and p.profile_id = v_owner then
    raise exception 'the vault owner cannot be deleted' using errcode = '42501';
  end if;
  if p.profile_id is not null and exists (
    select 1 from public.person_roles r where r.vault_id = p.vault_id and r.profile_id = p.profile_id and r.role = 'admin' and r.revoked_at is null
  ) then
    raise exception 'remove the admin role first' using errcode = '42501';
  end if;

  select coalesce(array_agg(a.storage_path), '{}'), count(distinct m.id)::int into v_paths, v_memories
  from public.memories m left join public.media_assets a on a.memory_id = m.id
  where m.vault_id = p.vault_id and m.author_person_id = p.id;

  insert into public.audit_events (vault_id, actor_profile_id, action, resource_type, resource_id, metadata)
  values (p.vault_id, v_admin, 'person.deleted', 'people', p.id::text,
          jsonb_build_object('memories', v_memories, 'files', coalesce(array_length(v_paths, 1), 0)));

  delete from public.memory_comments where vault_id = p.vault_id and author_person_id = p.id;
  delete from public.visits where vault_id = p.vault_id and person_id = p.id;
  delete from public.memories where vault_id = p.vault_id and author_person_id = p.id;
  if p.profile_id is not null then
    update public.person_roles set revoked_at = now() where vault_id = p.vault_id and profile_id = p.profile_id and revoked_at is null;
  end if;
  delete from public.people where id = p.id;

  -- Sem outro baú: perfil e login vão embora
  if p.profile_id is not null
     and not exists (select 1 from public.people where profile_id = p.profile_id)
     and not exists (select 1 from public.platform_admins where profile_id = p.profile_id)
     and not exists (select 1 from public.accounts where owner_profile_id = p.profile_id) then
    select auth_user_id into v_auth from public.profiles where id = p.profile_id;
    update public.audit_events set actor_profile_id = null where actor_profile_id = p.profile_id;
    begin
      delete from public.profiles where id = p.profile_id;
    exception when foreign_key_violation then
      update public.profiles set status = 'disabled', display_name = 'Conta excluída', avatar_path = null where id = p.profile_id;
    end;
  end if;

  return jsonb_build_object('paths', to_jsonb(v_paths), 'auth_user_id', v_auth, 'memories', v_memories);
end;
$$;
revoke execute on function public.admin_delete_person(uuid, text) from public, anon;
grant execute on function public.admin_delete_person(uuid, text) to authenticated;
