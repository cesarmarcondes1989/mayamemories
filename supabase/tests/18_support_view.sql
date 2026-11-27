-- Modo suporte: só dono da plataforma com 2 fatores, com motivo, registrado no baú, expira
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000018a1', 'owner18@example.com'),
  ('00000000-0000-0000-0000-0000000018b1', 'cliente18@example.com');
select public.bootstrap_first_admin('owner18@example.com', 'Dono', 'pai');
update public.app_settings set self_service_vaults = true, self_service_vault_limit = 1;

select tests.login('00000000-0000-0000-0000-0000000018b1');
select public.create_vault('child', 'Baú do Leo', 'Leo', 'bau-do-leo-18', 'Carla', 'mae', '2025-01-01');
insert into tests.kv select 'v', id::text from public.vaults where slug = 'bau-do-leo-18';
-- cliente não abre suporte em ninguém
select tests.expect_error($$ select * from public.platform_support_start((select v::uuid from tests.kv where k = 'v'), 'testando') $$, 'customer cannot start support');
reset role;

select tests.login('00000000-0000-0000-0000-0000000018a1');
select tests.expect_error($$ select * from public.platform_support_start((select v::uuid from tests.kv where k = 'v'), 'testando') $$, 'owner without 2FA is refused');
reset role;

select tests.login_mfa('00000000-0000-0000-0000-0000000018a1');
select tests.expect_error($$ select * from public.platform_support_start((select v::uuid from tests.kv where k = 'v'), 'oi') $$, 'reason is required');
insert into tests.kv select 's', support_id::text from public.platform_support_start((select v::uuid from tests.kv where k = 'v'), 'Cliente disse que o livro não abre');
select tests.expect_count($$ select 1 from public.support_sessions $$, 1, 'owner sees support sessions');
select tests.expect_error($$ update public.support_sessions set expires_at = now() + interval '9 days' $$, 'owner cannot extend a session by hand');
reset role;

select tests.expect_count($$ select 1 from public.audit_events where action = 'support.view_started' and vault_id = (select v::uuid from tests.kv where k = 'v') and metadata ->> 'reason' like 'Cliente disse%' $$, 1, 'the family audit log shows the support visit and why');

-- o servidor liga a sessão de login à sessão de suporte
set local role service_role;
update public.support_sessions set auth_session_id = '18000000-0000-0000-0000-0000000000e1', entered_at = now() where id = (select v::uuid from tests.kv where k = 's');
reset role;

-- a sessão de login marcada é reconhecida como suporte ativo
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000018b1', 'role', 'authenticated', 'session_id', '18000000-0000-0000-0000-0000000000e1')::text, true);
set local role authenticated;
select tests.expect_true((select state = 'active' from public.support_state()), 'support session is recognized');
reset role;
-- a sessão normal do cliente não é afetada
select tests.login('00000000-0000-0000-0000-0000000018b1');
select tests.expect_count($$ select 1 from public.support_state() $$, 0, 'customer own session is not support');
reset role;

-- expira
set local role service_role;
update public.support_sessions set expires_at = now() - interval '1 minute' where id = (select v::uuid from tests.kv where k = 's');
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000018b1', 'role', 'authenticated', 'session_id', '18000000-0000-0000-0000-0000000000e1')::text, true);
set local role authenticated;
select tests.expect_true((select state = 'expired' from public.support_state()), 'expired session is reported');
select public.support_end();
reset role;
select tests.expect_count($$ select 1 from public.support_sessions where ended_at is not null $$, 1, 'ending is recorded');
select tests.expect_count($$ select 1 from public.audit_events where action = 'support.view_ended' $$, 1, 'end is in the family audit log');

select 'support view tests passed' as result;
rollback;
