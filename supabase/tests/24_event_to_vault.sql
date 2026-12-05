-- Transformar festa em baú próprio: leva festa, memórias, arquivos, comentários, QR e convidados
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000024a1', 'owner24@example.com'),
  ('00000000-0000-0000-0000-0000000024f1', 'familia24@example.com');
select public.bootstrap_first_admin('owner24@example.com', 'Dono', 'pai');

select tests.login('00000000-0000-0000-0000-0000000024a1');
insert into tests.kv select 'src', tests.vault()::text;
insert into tests.kv select 'ev', (public.admin_create_event(tests.vault(), 'Festa Grand Splendor', '2026-12-20', null)).id::text;
insert into public.people (vault_id, id, display_name) values (tests.vault(), '24000000-0000-0000-0000-0000000000f1', 'Tia');
select public.admin_create_invitation('24000000-0000-0000-0000-0000000000f1', 'familia24@example.com');
reset role;
select tests.login('00000000-0000-0000-0000-0000000024f1');
select public.accept_invitations_for_my_email();
reset role;

set local role service_role;
-- convidado que só existe por causa da festa
insert into public.people (vault_id, id, display_name, relationship_type, status, joined_event_id)
values ((select v::uuid from tests.kv where k = 'src'), '24000000-0000-0000-0000-0000000000c1', 'Convidado', 'convidado', 'active', (select v::uuid from tests.kv where k = 'ev'));
-- memória do convidado na festa (com arquivo) e do dono na festa
insert into public.memories (id, vault_id, memory_type, author_person_id, created_by_profile_id, moderation_status, visibility, event_id)
values ('24000000-0000-0000-0000-0000000000a1', (select v::uuid from tests.kv where k = 'src'), 'photo', '24000000-0000-0000-0000-0000000000c1',
        (select id from public.profiles where auth_user_id = '00000000-0000-0000-0000-0000000024a1'), 'approved', 'family', (select v::uuid from tests.kv where k = 'ev')),
       ('24000000-0000-0000-0000-0000000000a2', (select v::uuid from tests.kv where k = 'src'), 'text',
        (select id from public.people where vault_id = (select v::uuid from tests.kv where k = 'src') and profile_id = (select id from public.profiles where auth_user_id = '00000000-0000-0000-0000-0000000024a1')),
        (select id from public.profiles where auth_user_id = '00000000-0000-0000-0000-0000000024a1'), 'approved', 'family', (select v::uuid from tests.kv where k = 'ev')),
       -- memória da Tia FORA da festa (a Tia fica no baú antigo)
       ('24000000-0000-0000-0000-0000000000a3', (select v::uuid from tests.kv where k = 'src'), 'text', '24000000-0000-0000-0000-0000000000f1',
        (select id from public.profiles where auth_user_id = '00000000-0000-0000-0000-0000000024f1'), 'approved', 'family', null);
insert into public.media_assets (vault_id, memory_id, media_type, mime_type, storage_path, size_bytes, processing_status, created_by_profile_id)
values ((select v::uuid from tests.kv where k = 'src'), '24000000-0000-0000-0000-0000000000a1', 'image', 'image/jpeg', 'x/y.jpg', 10, 'ready',
        (select id from public.profiles where auth_user_id = '00000000-0000-0000-0000-0000000024a1'));
-- a Tia comenta na foto da festa
insert into public.memory_comments (vault_id, memory_id, author_person_id, created_by_profile_id, body, status)
values ((select v::uuid from tests.kv where k = 'src'), '24000000-0000-0000-0000-0000000000a1', '24000000-0000-0000-0000-0000000000f1',
        (select id from public.profiles where auth_user_id = '00000000-0000-0000-0000-0000000024f1'), 'Linda!', 'approved');
reset role;

-- só o dono da plataforma com 2 fatores
select tests.login('00000000-0000-0000-0000-0000000024f1');
select tests.expect_error($$ select public.platform_move_event_to_vault((select v::uuid from tests.kv where k = 'ev'), 'festa-grand-splendor') $$, 'family member cannot move events');
reset role;
select tests.login('00000000-0000-0000-0000-0000000024a1');
-- o dono da conta (admin do baú) pode, mesmo sem 2FA de plataforma; aqui o limite de baús barra
update public.app_settings set self_service_vaults = true, self_service_vault_limit = 1;
select tests.expect_error($$ select public.platform_move_event_to_vault((select v::uuid from tests.kv where k = 'ev'), 'festa-grand-splendor') $$, 'owner blocked by the vault limit of the plan');
reset role;
select tests.login_mfa('00000000-0000-0000-0000-0000000024a1');
insert into tests.kv select 'new', public.platform_move_event_to_vault((select v::uuid from tests.kv where k = 'ev'), 'festa-grand-splendor')::text;
reset role;

select tests.expect_count($$ select 1 from public.vaults where id = (select v::uuid from tests.kv where k = 'new') and kind = 'event' and title = 'Festa Grand Splendor'
  and account_id = (select account_id from public.vaults where id = (select v::uuid from tests.kv where k = 'src')) $$, 1, 'new event vault in the same account');
select tests.expect_count($$ select 1 from public.vault_events where id = (select v::uuid from tests.kv where k = 'ev') and vault_id = (select v::uuid from tests.kv where k = 'new') $$, 1, 'event moved');
select tests.expect_count($$ select 1 from public.memories where vault_id = (select v::uuid from tests.kv where k = 'new') $$, 2, 'event memories moved');
select tests.expect_count($$ select 1 from public.memories where id = '24000000-0000-0000-0000-0000000000a3' and vault_id = (select v::uuid from tests.kv where k = 'src') $$, 1, 'other memories stay');
select tests.expect_count($$ select 1 from public.media_assets where vault_id = (select v::uuid from tests.kv where k = 'new') $$, 1, 'files moved');
select tests.expect_count($$ select 1 from public.memory_comments where vault_id = (select v::uuid from tests.kv where k = 'new') $$, 1, 'comments moved');
select tests.expect_count($$ select 1 from public.people where id = '24000000-0000-0000-0000-0000000000c1' and vault_id = (select v::uuid from tests.kv where k = 'new') $$, 1, 'guest moved whole');
select tests.expect_count($$ select 1 from public.people where id = '24000000-0000-0000-0000-0000000000f1' and vault_id = (select v::uuid from tests.kv where k = 'src') $$, 1, 'aunt stays in the old vault');
select tests.expect_count($$ select 1 from public.people p join public.profiles pr on pr.id = p.profile_id where p.vault_id = (select v::uuid from tests.kv where k = 'new') and pr.auth_user_id = '00000000-0000-0000-0000-0000000024f1' $$, 1, 'aunt also in the new vault');
select tests.expect_count($$ select 1 from public.person_roles r join public.profiles pr on pr.id = r.profile_id where r.vault_id = (select v::uuid from tests.kv where k = 'new') and pr.auth_user_id = '00000000-0000-0000-0000-0000000024a1' and r.role = 'admin' $$, 1, 'owner is admin of the new vault');
select tests.expect_count($$ select 1 from public.nfc_tokens where event_id = (select v::uuid from tests.kv where k = 'ev') and vault_id <> (select v::uuid from tests.kv where k = 'new') $$, 0, 'event tokens moved');
-- fora desta operação, vault_id continua imutável
select tests.expect_error($$ update public.memories set vault_id = (select v::uuid from tests.kv where k = 'src') where id = '24000000-0000-0000-0000-0000000000a1' $$, 'vault_id still immutable');
select 'event to vault tests passed' as result;
rollback;
