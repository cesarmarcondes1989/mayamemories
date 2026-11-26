-- =====================================================================
-- Álbuns e avaliação das fotos para o livro
-- * Álbum = um "evento" do tipo 'album': sem convidados, sem QR, só para
--   organizar (a viagem, o primeiro ano…). Fica fechado para entrada de
--   convidados desde o nascimento.
-- * Mover várias memórias de uma vez para um álbum (só admin do baú).
-- * media_analysis: o que o sistema aprendeu de cada foto (assinatura
--   visual para achar repetidas, nitidez, luz e, se a família permitir,
--   uma legenda e uma nota da IA). Só o servidor escreve; só admin lê.
-- * vaults.ai_vision: a família escolhe se a IA pode olhar as fotos.
-- * Livro/filme também por álbum: período "a-<uuid do álbum>".
-- =====================================================================

alter table public.vault_events drop constraint if exists vault_events_kind_check;
alter table public.vault_events add constraint vault_events_kind_check
  check (kind in ('party', 'birthday', 'wedding', 'trip', 'other', 'album'));

alter table public.vaults add column ai_vision boolean not null default false;

create table public.media_analysis (
  asset_id uuid primary key references public.media_assets (id) on delete cascade,
  vault_id uuid not null references public.vaults (id) on delete cascade,
  phash text check (phash ~ '^[0-9a-f]{16}$'),
  width int,
  height int,
  sharpness real,
  brightness real,
  caption text check (char_length(caption) <= 300),
  score real check (score between 0 and 10),
  category text check (category in ('pessoa', 'grupo', 'lugar', 'objeto', 'documento', 'print', 'meme', 'outro')),
  bad boolean not null default false,
  ai_model text,
  error text,
  analyzed_at timestamptz not null default now()
);
create index media_analysis_vault_idx on public.media_analysis (vault_id);
alter table public.media_analysis enable row level security;
create policy media_analysis_admin_read on public.media_analysis for select to authenticated
  using (public.is_vault_admin(vault_id));
revoke insert, update, delete on public.media_analysis from authenticated, anon;

-- Mover memórias para um álbum (ou tirar de qualquer álbum, com p_event null)
create or replace function public.admin_move_to_album(p_vault uuid, p_memory_ids uuid[], p_event uuid)
returns int
language plpgsql security definer
set search_path = ''
as $$
declare
  v_admin uuid;
  v_count int;
begin
  v_admin := public.require_vault_admin(p_vault);
  if coalesce(array_length(p_memory_ids, 1), 0) = 0 then
    return 0;
  end if;
  if array_length(p_memory_ids, 1) > 2000 then
    raise exception 'too many memories at once' using errcode = '54000';
  end if;
  if p_event is not null and not exists (select 1 from public.vault_events where id = p_event and vault_id = p_vault) then
    raise exception 'album not found' using errcode = 'P0002';
  end if;
  update public.memories set event_id = p_event
  where vault_id = p_vault and id = any (p_memory_ids) and deleted_at is null
    and event_id is distinct from p_event;
  get diagnostics v_count = row_count;
  insert into public.audit_events (vault_id, actor_profile_id, action, resource_type, resource_id, metadata)
  values (p_vault, v_admin, 'memory.moved_to_album', 'vault_events', coalesce(p_event::text, 'none'),
          jsonb_build_object('count', v_count));
  return v_count;
end;
$$;
revoke execute on function public.admin_move_to_album(uuid, uuid[], uuid) from public, anon;
grant execute on function public.admin_move_to_album(uuid, uuid[], uuid) to authenticated;

-- Livro/filme por álbum
alter table public.story_texts drop constraint if exists story_texts_period_check;
alter table public.story_texts add constraint story_texts_period_check
  check (period ~ '^(\d{4}|tudo|a-[0-9a-f-]{36})$');
alter table public.story_selections drop constraint if exists story_selections_period_check;
alter table public.story_selections add constraint story_selections_period_check
  check (period ~ '^(\d{4}|tudo|a-[0-9a-f-]{36})$');
alter table public.story_films drop constraint if exists story_films_period_check;
alter table public.story_films add constraint story_films_period_check
  check (period ~ '^(\d{4}|tudo|a-[0-9a-f-]{36})$');
