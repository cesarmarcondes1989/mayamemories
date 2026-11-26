-- Álbuns: mover memórias em lote (só admin, só do próprio baú); análise de fotos só o servidor escreve
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000017a1', 'adm17@example.com'),
  ('00000000-0000-0000-0000-0000000017c1', 'c17@example.com'),
  ('00000000-0000-0000-0000-0000000017b1', 'adm17b@example.com');
select public.bootstrap_first_admin('adm17@example.com', 'Admin', 'pai');

select tests.login('00000000-0000-0000-0000-0000000017a1');
insert into public.people (vault_id, id, display_name) values (tests.vault(), '17000000-0000-0000-0000-0000000000c1', 'Tia');
select public.admin_create_invitation('17000000-0000-0000-0000-0000000000c1', 'c17@example.com');
insert into public.memories (id, vault_id, memory_type, author_person_id, created_by_profile_id, moderation_status, visibility)
values ('17000000-0000-0000-0000-0000000000a1', tests.vault(), 'photo', public.vault_person_id(tests.vault()), public.current_profile_id(), 'draft', 'family'),
       ('17000000-0000-0000-0000-0000000000a2', tests.vault(), 'photo', public.vault_person_id(tests.vault()), public.current_profile_id(), 'draft', 'family');
select (public.admin_create_event(tests.vault(), 'Viagem', '2021-03-03', null)).id as ev \gset
update public.vault_events set kind = 'album', status = 'closed' where id = :'ev';
select tests.expect_true(public.admin_move_to_album(tests.vault(), array['17000000-0000-0000-0000-0000000000a1', '17000000-0000-0000-0000-0000000000a2']::uuid[], :'ev') = 2, 'admin moves memories into an album');
select tests.expect_true(public.admin_move_to_album(tests.vault(), array['17000000-0000-0000-0000-0000000000a1']::uuid[], null) = 1, 'admin removes a memory from the album');
update public.vaults set ai_vision = true where id = tests.vault();
select tests.expect_error($$ insert into public.media_analysis (asset_id, vault_id) values (gen_random_uuid(), tests.vault()) $$, 'admin cannot write analysis directly');
reset role;
select tests.expect_count(format($$ select 1 from public.memories where event_id = %L $$, :'ev'), 1, 'one memory left in the album');
select tests.expect_count($$ select 1 from public.vaults where ai_vision $$, 1, 'admin can allow AI to look at photos');

-- membro da família não move
select tests.login('00000000-0000-0000-0000-0000000017c1');
select public.accept_invitations_for_my_email();
select tests.expect_error(format($$ select public.admin_move_to_album(%L, array['17000000-0000-0000-0000-0000000000a1']::uuid[], %L) $$, tests.vault(), :'ev'), 'family member cannot move memories');
reset role;

-- admin de outro baú não move para cá nem usa álbum alheio
select tests.login('00000000-0000-0000-0000-0000000017b1');
select tests.expect_error(format($$ select public.admin_move_to_album(%L, array['17000000-0000-0000-0000-0000000000a1']::uuid[], %L) $$, tests.vault(), :'ev'), 'outsider cannot move memories');
reset role;

-- livro por álbum é um período válido
set local role service_role;
insert into public.story_selections (vault_id, period, kind, memory_ids) values (tests.vault(), 'a-' || :'ev', 'book', '{}');
reset role;

select 'albums tests passed' as result;
rollback;
