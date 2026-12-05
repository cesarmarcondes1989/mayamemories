-- Busca de "Todos os baús" também acha festas/álbuns de dentro dos baús (pelo nome)
drop function if exists public.platform_all_vaults(text, int);
create or replace function public.platform_all_vaults(p_query text default null, p_limit int default 500)
returns table (
  vault_id uuid, title text, subject_name text, kind text, status text, is_demo boolean, created_at timestamptz,
  account_id uuid, account_name text, owner_name text, owner_email text, plan_key text,
  people int, memories int, events int, last_activity timestamptz, event_names text
)
language plpgsql stable security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.require_platform_strong();
  return query
  select v.id, v.title, v.subject_name, v.kind, v.status, v.is_demo, v.created_at,
         a.id, a.name, pr.display_name, lower(u.email), a.plan_key,
         (select count(*) from public.people p where p.vault_id = v.id and p.status = 'active')::int,
         (select count(*) from public.memories m where m.vault_id = v.id and m.deleted_at is null and m.moderation_status not in ('draft', 'uploading'))::int,
         (select count(*) from public.vault_events e where e.vault_id = v.id)::int,
         (select max(m.created_at) from public.memories m where m.vault_id = v.id),
         (select string_agg(e.name, ' · ' order by e.created_at) from public.vault_events e where e.vault_id = v.id)
  from public.vaults v
  left join public.accounts a on a.id = v.account_id
  left join public.profiles pr on pr.id = a.owner_profile_id
  left join auth.users u on u.id = pr.auth_user_id
  where p_query is null or p_query = ''
     or v.title ilike '%' || p_query || '%' or v.subject_name ilike '%' || p_query || '%'
     or u.email ilike '%' || p_query || '%' or pr.display_name ilike '%' || p_query || '%'
     or exists (select 1 from public.vault_events e where e.vault_id = v.id and e.name ilike '%' || p_query || '%')
  order by v.created_at desc
  limit greatest(1, least(p_limit, 2000));
end;
$$;
revoke execute on function public.platform_all_vaults(text, int) from public, anon;
grant execute on function public.platform_all_vaults(text, int) to authenticated;
