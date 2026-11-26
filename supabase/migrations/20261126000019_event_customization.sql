-- =====================================================================
-- Festa e viagem com a cara do evento
-- * Personalização por evento: tipo (festa/viagem/…), cores (os temas dos
--   baús), tema decorativo, moldura das fotos com texto, capa, boas-vindas e
--   quais envios aceitar
-- * "Publicar na hora": envios de convidados entram direto no álbum (telão)
-- * event_public_profile: o que a página do QR mostra antes de entrar
-- =====================================================================

alter table public.vault_events
  add column kind text not null default 'party' check (kind in ('party', 'birthday', 'wedding', 'trip', 'other')),
  add column subtitle text check (char_length(subtitle) <= 140),
  add column palette text not null default 'rosa'
    check (palette in ('rosa', 'azul', 'salvia', 'marronzinho', 'lavanda', 'vermelho', 'amarelo', 'noite')),
  add column motif text not null default 'confete'
    check (motif in ('confete', 'floral', 'estrelas', 'baloes', 'praia', 'montanha', 'elegante', 'nenhum')),
  add column frame_style text not null default 'polaroid'
    check (frame_style in ('polaroid', 'floral', 'postal', 'cinema', 'confete', 'minimal', 'nenhum')),
  add column frame_text text check (char_length(frame_text) <= 60),
  add column cover_memory_id uuid references public.memories (id) on delete set null,
  add column allow_photo boolean not null default true,
  add column allow_video boolean not null default true,
  add column allow_audio boolean not null default true,
  add column allow_letter boolean not null default true,
  add column auto_approve boolean not null default true;

-- A capa precisa ser uma memória do mesmo baú
create or replace function public.check_event_cover()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.cover_memory_id is not null and not exists (
    select 1 from public.memories m where m.id = new.cover_memory_id and m.vault_id = new.vault_id) then
    raise exception 'cover must belong to the vault' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger vault_events_cover_check before insert or update of cover_memory_id on public.vault_events
  for each row execute function public.check_event_cover();

-- Envio de convidado/família num evento com "publicar na hora": já entra aprovado
create or replace function public.submit_memory(p_memory_id uuid)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  m public.memories;
  v_profile uuid := public.current_profile_id();
  v_auto boolean := false;
begin
  select * into m from public.memories where id = p_memory_id for update;
  if m.id is null or m.created_by_profile_id is distinct from v_profile or m.deleted_at is not null then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if not public.can_contribute_in(m.vault_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if m.moderation_status not in ('draft', 'uploading', 'processing', 'changes_requested') then
    return m.moderation_status;
  end if;
  if exists (select 1 from public.media_assets a where a.memory_id = m.id
             and a.processing_status in ('pending_upload', 'uploaded', 'processing')) then
    raise exception 'uploads still in progress' using errcode = '55000';
  end if;
  if m.memory_type in ('photo', 'album', 'video', 'audio', 'drawing') and not exists (
    select 1 from public.media_assets a where a.memory_id = m.id and a.processing_status = 'ready') then
    raise exception 'this memory needs at least one file' using errcode = '22023';
  end if;
  if m.memory_type in ('text', 'letter') and coalesce(length(trim(m.description)), 0) = 0
     and not exists (select 1 from public.media_assets a where a.memory_id = m.id and a.processing_status = 'ready') then
    raise exception 'message is empty' using errcode = '22023';
  end if;
  if m.event_id is not null then
    select e.auto_approve and e.status = 'open' into v_auto from public.vault_events e
    where e.id = m.event_id and e.vault_id = m.vault_id;
  end if;
  if coalesce(v_auto, false) then
    update public.memories set moderation_status = 'approved', submitted_at = now(),
      published_at = coalesce(published_at, now()), reviewed_at = now()
    where id = m.id;
    perform public.write_audit(m.vault_id, 'memory.auto_approved', 'memories', m.id::text,
      jsonb_build_object('event_id', m.event_id));
    return 'approved';
  end if;
  update public.memories set moderation_status = 'pending_review', submitted_at = now() where id = m.id;
  perform public.notify_vault_admins(m.vault_id, 'memory.submitted',
    jsonb_build_object('memory_id', m.id, 'memory_type', m.memory_type),
    'memory.submitted:' || m.id::text || ':' || extract(epoch from now())::bigint::text);
  return 'pending_review';
end;
$$;

-- O que a página do QR mostra antes de a pessoa entrar (sem dados pessoais)
create or replace function public.event_public_profile(p_public_id text)
returns table (
  event_id uuid, vault_id uuid, name text, event_date date, kind text, subtitle text, welcome text,
  palette text, motif text, frame_style text, frame_text text, cover_memory_id uuid,
  allow_photo boolean, allow_video boolean, allow_audio boolean, allow_letter boolean, status text
)
language sql stable security definer
set search_path = ''
as $$
  select e.id, e.vault_id, e.name, e.event_date, e.kind, e.subtitle, e.description,
         e.palette, e.motif, e.frame_style, e.frame_text, e.cover_memory_id,
         e.allow_photo, e.allow_video, e.allow_audio, e.allow_letter, e.status
  from public.nfc_tokens t
  join public.vault_events e on e.id = t.event_id
  join public.vaults v on v.id = t.vault_id
  where p_public_id ~ '^[A-Za-z0-9_-]{16,64}$'
    and t.public_id = p_public_id and t.status = 'active' and t.person_id is null
    and v.status <> 'archived' and e.status <> 'archived'
$$;
revoke execute on function public.event_public_profile(text) from public;
grant execute on function public.event_public_profile(text) to anon, authenticated, service_role;
