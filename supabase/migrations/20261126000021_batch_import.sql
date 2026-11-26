-- =====================================================================
-- Importação em lote pelo dono do baú
-- Publica uma memória importada direto (sem fila de aprovação e sem avisos:
-- 500 fotos não viram 500 notificações). Só admin do baú, com tudo verificado.
-- =====================================================================

create or replace function public.admin_import_publish(p_memory_id uuid)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  m public.memories;
  v_admin uuid;
begin
  select * into m from public.memories where id = p_memory_id for update;
  if m.id is null or m.deleted_at is not null then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  v_admin := public.require_vault_admin(m.vault_id);
  if m.created_by_profile_id is distinct from v_admin then
    raise exception 'only the importer can publish' using errcode = '42501';
  end if;
  if m.moderation_status = 'approved' then
    return 'approved';
  end if;
  if m.moderation_status not in ('draft', 'uploading', 'processing') then
    raise exception 'memory is not an import draft' using errcode = '55000';
  end if;
  if exists (select 1 from public.media_assets a where a.memory_id = m.id
             and a.processing_status in ('pending_upload', 'uploaded', 'processing')) then
    raise exception 'uploads still in progress' using errcode = '55000';
  end if;
  if not exists (select 1 from public.media_assets a where a.memory_id = m.id and a.processing_status = 'ready') then
    raise exception 'this memory needs at least one file' using errcode = '22023';
  end if;
  update public.memories set moderation_status = 'approved', submitted_at = now(), reviewed_by = v_admin,
    reviewed_at = now(), published_at = coalesce(published_at, now())
  where id = m.id;
  perform public.write_audit(m.vault_id, 'memory.imported', 'memories', m.id::text, '{}'::jsonb);
  return 'approved';
end;
$$;
revoke execute on function public.admin_import_publish(uuid) from public, anon;
grant execute on function public.admin_import_publish(uuid) to authenticated;
