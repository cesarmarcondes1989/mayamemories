-- =====================================================================
-- Transformar uma festa (de dentro de um baú) em um baú próprio
-- * Só o dono da plataforma com 2 fatores (operação de suporte).
-- * O baú novo nasce na MESMA conta, do mesmo dono, e recebe: a festa, as
--   memórias dela (com arquivos, análise das fotos e comentários), os QR da
--   festa e os convidados que entraram por ela.
-- * Quem também participa do baú antigo (ex.: a família) ganha uma pessoa
--   no baú novo e continua no antigo.
-- * Os arquivos não mudam de lugar: o acesso é pelo cadastro (media_assets),
--   não pela pasta.
-- * Tudo numa transação: ou move tudo, ou nada.
-- =====================================================================

-- vault_id continua imutável, exceto durante esta operação (marca local da transação)
create or replace function public.freeze_vault_id()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.vault_id is distinct from old.vault_id and current_setting('app.moving_event', true) is distinct from 'on' then
    raise exception 'vault_id is immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.platform_move_event_to_vault(p_event uuid, p_slug text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  e public.vault_events;
  src public.vaults;
  v_owner uuid;
  v_admin uuid := public.current_profile_id();
  v_new uuid;
  v_group uuid;
  v_owner_person uuid;
  r record;
  v_map jsonb := '{}'::jsonb;
  v_target uuid;
  v_memories uuid[];
begin
  perform public.require_platform_strong();
  select * into e from public.vault_events where id = p_event for update;
  if e.id is null then
    raise exception 'event not found' using errcode = 'P0002';
  end if;
  select * into src from public.vaults where id = e.vault_id;
  select owner_profile_id into v_owner from public.accounts where id = src.account_id;
  if v_owner is null then
    raise exception 'account has no owner' using errcode = '55000';
  end if;
  if p_slug !~ '^[a-z0-9][a-z0-9-]{2,60}$' or exists (select 1 from public.vaults where slug = p_slug) then
    raise exception 'invalid or taken slug' using errcode = '22023';
  end if;

  perform set_config('app.moving_event', 'on', true);

  -- 1. O baú novo, com o dono como administrador e o grupo da família
  insert into public.vaults (account_id, slug, kind, title, subject_name, event_date, theme, created_by)
  values (src.account_id, p_slug, 'event', e.name, e.name, e.event_date, src.theme, v_owner)
  returning id into v_new;
  insert into public.access_groups (vault_id, name, description, is_default_family, created_by)
  values (v_new, 'Família autorizada', 'Pessoas que podem ver memórias marcadas como "Família autorizada".', true, v_owner)
  returning id into v_group;
  insert into public.people (vault_id, display_name, relationship_type, profile_id, status, created_by)
  select v_new, coalesce((select display_name from public.people where vault_id = src.id and profile_id = v_owner limit 1),
                         (select display_name from public.profiles where id = v_owner), 'Admin'),
         coalesce((select relationship_type from public.people where vault_id = src.id and profile_id = v_owner limit 1), 'outro'),
         v_owner, 'active', v_owner
  returning id into v_owner_person;
  insert into public.person_roles (vault_id, profile_id, role, created_by)
  values (v_new, v_owner, 'admin', v_owner), (v_new, v_owner, 'contributor', v_owner);
  insert into public.access_group_members (group_id, person_id, added_by) values (v_group, v_owner_person, v_owner);

  select coalesce(array_agg(id), '{}') into v_memories from public.memories where event_id = e.id and vault_id = src.id;

  -- 2. Pessoas envolvidas: convidados da festa, autores e comentaristas das memórias, donos dos QR da festa
  for r in
    select distinct p.* from public.people p
    where p.vault_id = src.id and (
      p.joined_event_id = e.id
      or p.id in (select author_person_id from public.memories where id = any (v_memories))
      or p.id in (select author_person_id from public.memory_comments where memory_id = any (v_memories))
      or p.id in (select person_id from public.nfc_tokens where event_id = e.id and person_id is not null)
    )
  loop
    if r.profile_id is not distinct from v_owner and r.profile_id is not null then
      v_target := v_owner_person;
    elsif r.joined_event_id = e.id
      and not exists (select 1 from public.memories m where m.author_person_id = r.id and not (m.id = any (v_memories)))
      and not exists (select 1 from public.memory_comments c where c.author_person_id = r.id and not (c.memory_id = any (v_memories)))
      and not exists (select 1 from public.person_roles pr where pr.vault_id = src.id and pr.profile_id = r.profile_id and pr.role = 'admin' and pr.revoked_at is null)
    then
      -- Só existia por causa da festa: muda de baú inteira
      delete from public.access_group_members m using public.access_groups g
        where m.person_id = r.id and g.id = m.group_id and g.vault_id = src.id and g.id <> e.access_group_id;
      update public.people set vault_id = v_new where id = r.id;
      if r.profile_id is not null then
        update public.person_roles set vault_id = v_new where vault_id = src.id and profile_id = r.profile_id;
      end if;
      update public.consents set vault_id = v_new where person_id = r.id;
      update public.invitations set vault_id = v_new where person_id = r.id;
      update public.nfc_tokens set vault_id = v_new where person_id = r.id and vault_id = src.id;
      v_target := r.id;
    else
      -- Participa dos dois: ganha uma pessoa no baú novo e continua no antigo
      insert into public.people (vault_id, display_name, relationship_type, profile_id, status, joined_event_id, created_by)
      values (v_new, r.display_name, r.relationship_type, r.profile_id, r.status, case when r.joined_event_id = e.id then e.id end, v_owner)
      returning id into v_target;
      if r.profile_id is not null then
        insert into public.person_roles (vault_id, profile_id, role, created_by)
        values (v_new, r.profile_id, 'contributor', v_owner) on conflict do nothing;
      end if;
    end if;
    v_map := v_map || jsonb_build_object(r.id::text, v_target);
  end loop;

  -- 3. A festa e o grupo de convidados dela
  update public.vault_events set vault_id = v_new where id = e.id;
  update public.access_groups set vault_id = v_new where id = e.access_group_id;
  delete from public.access_group_members m
    where m.group_id = e.access_group_id
      and not exists (select 1 from public.people p where p.id = m.person_id and p.vault_id = v_new);
  insert into public.access_group_members (group_id, person_id, added_by)
  select e.access_group_id, (value #>> '{}')::uuid, v_owner from jsonb_each(v_map)
  on conflict do nothing;

  -- 4. Memórias, arquivos, análise, comentários, visitas
  delete from public.capsule_items where memory_id = any (v_memories);
  delete from public.access_grants where resource_type = 'memory' and resource_id = any (v_memories);
  update public.memories m
    set vault_id = v_new,
        author_person_id = coalesce((v_map ->> m.author_person_id::text)::uuid, v_owner_person),
        requested_capsule_id = null
    where m.id = any (v_memories);
  update public.media_assets set vault_id = v_new where memory_id = any (v_memories);
  update public.media_analysis set vault_id = v_new
    where asset_id in (select id from public.media_assets where memory_id = any (v_memories));
  update public.memory_comments c
    set vault_id = v_new,
        author_person_id = coalesce((v_map ->> c.author_person_id::text)::uuid, v_owner_person)
    where c.memory_id = any (v_memories);
  update public.visits vi
    set vault_id = v_new, person_id = coalesce((v_map ->> vi.person_id::text)::uuid, v_owner_person)
    where vi.memory_id = any (v_memories);

  -- 5. QR da festa
  update public.nfc_tokens t
    set vault_id = v_new,
        person_id = case when t.person_id is null then null else coalesce((v_map ->> t.person_id::text)::uuid, null) end
    where t.event_id = e.id;

  perform set_config('app.moving_event', 'off', true);

  insert into public.audit_events (vault_id, actor_profile_id, action, resource_type, resource_id, metadata)
  values (src.id, v_admin, 'platform.event_moved_out', 'vault_events', e.id::text, jsonb_build_object('to_vault', v_new, 'memories', coalesce(array_length(v_memories, 1), 0))),
         (v_new, v_admin, 'platform.event_moved_in', 'vault_events', e.id::text, jsonb_build_object('from_vault', src.id, 'memories', coalesce(array_length(v_memories, 1), 0)));
  return v_new;
end;
$$;
revoke execute on function public.platform_move_event_to_vault(uuid, text) from public, anon;
grant execute on function public.platform_move_event_to_vault(uuid, text) to authenticated;
