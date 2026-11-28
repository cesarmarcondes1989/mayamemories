-- =====================================================================
-- Sugestões e comentários sobre o app (ex.: convidados de uma festa).
-- Qualquer pessoa envia (com limite); só o dono da plataforma com 2
-- fatores lê. Guarda de onde veio (evento) para dar contexto.
-- =====================================================================
create table public.app_feedback (
  id uuid primary key default gen_random_uuid(),
  message text not null check (char_length(trim(message)) between 3 and 1000),
  name text check (char_length(name) <= 120),
  contact text check (char_length(contact) <= 160),
  event_id uuid references public.vault_events (id) on delete set null,
  page text check (char_length(page) <= 200),
  profile_id uuid references public.profiles (id) on delete set null,
  status text not null default 'new' check (status in ('new', 'read')),
  created_at timestamptz not null default now()
);
create index app_feedback_created_idx on public.app_feedback (created_at desc);
alter table public.app_feedback enable row level security;
create policy app_feedback_platform on public.app_feedback for all to authenticated
  using (public.is_platform_admin_strong()) with check (public.is_platform_admin_strong());

create or replace function public.submit_feedback(p_message text, p_name text, p_contact text, p_event uuid, p_page text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if char_length(trim(coalesce(p_message, ''))) < 3 then
    raise exception 'message required' using errcode = '22023';
  end if;
  -- Proteção simples contra enxurrada
  if (select count(*) from public.app_feedback where created_at > now() - interval '1 minute') >= 30 then
    raise exception 'too many requests' using errcode = '53400';
  end if;
  insert into public.app_feedback (message, name, contact, event_id, page, profile_id)
  values (left(trim(p_message), 1000), nullif(left(trim(coalesce(p_name, '')), 120), ''), nullif(left(trim(coalesce(p_contact, '')), 160), ''),
          case when exists (select 1 from public.vault_events where id = p_event) then p_event end,
          left(p_page, 200), public.current_profile_id());
end;
$$;
revoke execute on function public.submit_feedback(text, text, text, uuid, text) from public;
grant execute on function public.submit_feedback(text, text, text, uuid, text) to anon, authenticated;
