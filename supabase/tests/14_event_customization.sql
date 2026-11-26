-- Festa/viagem: personalização, perfil público do QR e "publicar na hora"
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000014a1', 'adm14@example.com'),
  ('00000000-0000-0000-0000-0000000014e1', 'guest-14@example.com');
select public.bootstrap_first_admin('adm14@example.com', 'Admin', 'pai');

select tests.login('00000000-0000-0000-0000-0000000014a1');
insert into tests.kv select 'ev', (public.admin_create_event(tests.vault(), '80 anos da Vó Lúcia', '2026-12-12', 'Mande sua foto!')).id;
insert into tests.kv select 'table', (public.admin_create_nfc_token(tests.vault(), null, 'Mesa', null, true, (select v::uuid from tests.kv where k = 'ev'))).public_id;
select tests.expect_ok($$ update public.vault_events set kind = 'birthday', palette = 'amarelo', motif = 'baloes', frame_style = 'polaroid',
  frame_text = '80 anos da Vó Lúcia' where id = (select v::uuid from tests.kv where k = 'ev') $$, 'admin customizes the event');
select tests.expect_error($$ update public.vault_events set motif = 'hack' where id = (select v::uuid from tests.kv where k = 'ev') $$, 'motif validated');
select tests.expect_error($$ update public.vault_events set frame_text = repeat('x', 61) where id = (select v::uuid from tests.kv where k = 'ev') $$, 'frame text length validated');
reset role;

-- Página do QR (anônimo) vê o perfil do evento, sem dados pessoais
select tests.login_anon();
select tests.expect_true((select name = '80 anos da Vó Lúcia' and palette = 'amarelo' and motif = 'baloes'
  from public.event_public_profile((select v from tests.kv where k = 'table'))), 'anon sees the public event profile');
select tests.expect_count($$ select 1 from public.event_public_profile('nao-existe-0000000000') $$, 0, 'unknown token shows nothing');
reset role;

-- Convidado entra e envia: com "publicar na hora", já entra no álbum
set local role service_role;
select public.nfc_guest_join((select v from tests.kv where k = 'table'), '00000000-0000-0000-0000-0000000014e1', 'Bia');
reset role;
select tests.login('00000000-0000-0000-0000-0000000014e1');
insert into public.memories (id, vault_id, memory_type, author_person_id, created_by_profile_id, description, event_id)
values ('14000000-0000-0000-0000-0000000000a1', tests.vault(), 'text', public.vault_person_id(tests.vault()), public.current_profile_id(),
        'Parabéns, vó!', (select v::uuid from tests.kv where k = 'ev'));
select tests.expect_true(public.submit_memory('14000000-0000-0000-0000-0000000000a1') = 'approved', 'event with auto approve publishes right away');
reset role;

-- Sem "publicar na hora", volta a passar pela aprovação
select tests.login('00000000-0000-0000-0000-0000000014a1');
update public.vault_events set auto_approve = false where id = (select v::uuid from tests.kv where k = 'ev');
reset role;
select tests.login('00000000-0000-0000-0000-0000000014e1');
insert into public.memories (id, vault_id, memory_type, author_person_id, created_by_profile_id, description, event_id)
values ('14000000-0000-0000-0000-0000000000a2', tests.vault(), 'text', public.vault_person_id(tests.vault()), public.current_profile_id(),
        'Outra', (select v::uuid from tests.kv where k = 'ev'));
select tests.expect_true(public.submit_memory('14000000-0000-0000-0000-0000000000a2') = 'pending_review', 'without auto approve it waits for review');
update public.vault_events set palette = 'azul';
reset role;
select tests.expect_count($$ select 1 from public.vault_events where palette = 'azul' $$, 0, 'guest change did not apply');

select 'event customization tests passed' as result;
rollback;
