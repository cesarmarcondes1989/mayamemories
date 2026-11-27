-- Excluir pessoa do baú: só admin, confirmando o nome; leva o que ela enviou
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000020a1', 'adm20@example.com'),
  ('00000000-0000-0000-0000-0000000020c1', 'c20@example.com');
select public.bootstrap_first_admin('adm20@example.com', 'Admin', 'pai');

select tests.login('00000000-0000-0000-0000-0000000020a1');
insert into public.people (vault_id, id, display_name) values (tests.vault(), '20000000-0000-0000-0000-0000000000c1', 'teste01');
insert into public.people (vault_id, id, display_name) values (tests.vault(), '20000000-0000-0000-0000-0000000000c2', 'Tia Rosa');
select public.admin_create_invitation('20000000-0000-0000-0000-0000000000c1', 'c20@example.com');
reset role;
select tests.login('00000000-0000-0000-0000-0000000020c1');
select public.accept_invitations_for_my_email();
reset role;
-- a pessoa de teste enviou uma memória com arquivo e um comentário numa memória do admin
set local role service_role;
insert into public.memories (id, vault_id, memory_type, author_person_id, created_by_profile_id, moderation_status, visibility)
select '20000000-0000-0000-0000-0000000000a1', vault_id, 'photo', id, profile_id, 'approved', 'family' from public.people where id = '20000000-0000-0000-0000-0000000000c1';
insert into public.media_assets (vault_id, memory_id, media_type, mime_type, storage_path, size_bytes, processing_status, created_by_profile_id)
select vault_id, '20000000-0000-0000-0000-0000000000a1', 'image', 'image/jpeg', vault_id::text || '/x/a.jpg', 10, 'ready', profile_id from public.people where id = '20000000-0000-0000-0000-0000000000c1';
reset role;

-- membro não exclui ninguém
select tests.login('00000000-0000-0000-0000-0000000020c1');
select tests.expect_error($$ select public.admin_delete_person('20000000-0000-0000-0000-0000000000c2', 'Tia Rosa') $$, 'member cannot delete people');
reset role;

select tests.login('00000000-0000-0000-0000-0000000020a1');
select tests.expect_error($$ select public.admin_delete_person('20000000-0000-0000-0000-0000000000c1', 'outro nome') $$, 'name must match');
select tests.expect_error($$ select public.admin_delete_person(public.vault_person_id(tests.vault()), 'Admin') $$, 'admin cannot delete self');
insert into tests.kv select 'r', public.admin_delete_person('20000000-0000-0000-0000-0000000000c1', ' TESTE01 ')::text;
select tests.expect_true((select (v::jsonb -> 'paths' ->> 0) like '%/x/a.jpg' from tests.kv where k = 'r'), 'returns the files to remove');
select tests.expect_true((select (v::jsonb ->> 'auth_user_id') = '00000000-0000-0000-0000-0000000020c1' from tests.kv where k = 'r'), 'returns the login to remove');
-- pessoa sem conta (só cadastrada) também sai
select tests.expect_true((public.admin_delete_person('20000000-0000-0000-0000-0000000000c2', 'Tia Rosa') ->> 'auth_user_id') is null, 'person without login is deleted');
reset role;

select tests.expect_count($$ select 1 from public.people where id in ('20000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-0000000000c2') $$, 0, 'people deleted');
select tests.expect_count($$ select 1 from public.memories where id = '20000000-0000-0000-0000-0000000000a1' $$, 0, 'their memories deleted');
select tests.expect_count($$ select 1 from public.profiles where auth_user_id = '00000000-0000-0000-0000-0000000020c1' and status = 'active' $$, 0, 'profile gone');
select tests.expect_count($$ select 1 from public.audit_events where action = 'person.deleted' $$, 2, 'deletions are audited');

select 'delete person tests passed' as result;
rollback;
