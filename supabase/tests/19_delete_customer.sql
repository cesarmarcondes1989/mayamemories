-- Excluir cliente: só dono da plataforma com 2 fatores, confirmando o e-mail; leva tudo junto
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000019a1', 'owner19@example.com'),
  ('00000000-0000-0000-0000-0000000019b1', 'teste19@example.com'),
  ('00000000-0000-0000-0000-0000000019c1', 'outro19@example.com');
select public.bootstrap_first_admin('owner19@example.com', 'Dono', 'pai');
update public.app_settings set self_service_vaults = true, self_service_vault_limit = 2;

-- cliente de teste com um baú e uma memória
select tests.login('00000000-0000-0000-0000-0000000019b1');
select public.create_vault('child', 'Baú Teste', 'Teste', 'bau-teste-19', 'Eu', 'mae', '2025-01-01');
insert into tests.kv select 'v', id::text from public.vaults where slug = 'bau-teste-19';
insert into tests.kv select 'acc', account_id::text from public.vaults where slug = 'bau-teste-19';
insert into public.memories (vault_id, memory_type, author_person_id, created_by_profile_id, moderation_status, visibility, title)
values ((select v::uuid from tests.kv where k = 'v'), 'text', public.vault_person_id((select v::uuid from tests.kv where k = 'v')), public.current_profile_id(), 'draft', 'family', 'oi');
reset role;
-- outro cliente, que não pode ser afetado
select tests.login('00000000-0000-0000-0000-0000000019c1');
select public.create_vault('child', 'Baú Outro', 'Outro', 'bau-outro-19', 'Eu', 'pai', '2025-01-01');
reset role;
select tests.expect_true((select count(*) > 0 from public.audit_events where vault_id = (select v::uuid from tests.kv where k = 'v')), 'test vault has audit rows');

-- cliente não exclui ninguém; dono sem 2FA também não
select tests.login('00000000-0000-0000-0000-0000000019c1');
select tests.expect_error($$ select * from public.platform_delete_account((select v::uuid from tests.kv where k = 'acc'), 'teste19@example.com') $$, 'customer cannot delete accounts');
reset role;
select tests.login('00000000-0000-0000-0000-0000000019a1');
select tests.expect_error($$ select * from public.platform_delete_account((select v::uuid from tests.kv where k = 'acc'), 'teste19@example.com') $$, 'owner without 2FA cannot delete');
reset role;

select tests.login_mfa('00000000-0000-0000-0000-0000000019a1');
select tests.expect_error($$ select * from public.platform_delete_account((select v::uuid from tests.kv where k = 'acc'), 'errado@example.com') $$, 'wrong confirmation is refused');
select tests.expect_error($$ select * from public.platform_delete_account((select account_id from public.vaults v join public.accounts a on a.id = v.account_id join public.profiles p on p.id = a.owner_profile_id where p.auth_user_id = '00000000-0000-0000-0000-0000000019a1' limit 1), 'owner19@example.com') $$, 'cannot delete own account');
insert into tests.kv select 'auth', deleted_auth_user_id::text from public.platform_delete_account((select v::uuid from tests.kv where k = 'acc'), ' Teste19@Example.com ');
reset role;

select tests.expect_true((select v = '00000000-0000-0000-0000-0000000019b1' from tests.kv where k = 'auth'), 'returns the login to delete');
select tests.expect_count($$ select 1 from public.vaults where slug = 'bau-teste-19' $$, 0, 'vault deleted');
select tests.expect_count($$ select 1 from public.memories where vault_id = (select v::uuid from tests.kv where k = 'v') $$, 0, 'memories deleted');
select tests.expect_count($$ select 1 from public.accounts where id = (select v::uuid from tests.kv where k = 'acc') $$, 0, 'account deleted');
select tests.expect_count($$ select 1 from public.audit_events where vault_id = (select v::uuid from tests.kv where k = 'v') $$, 0, 'vault audit went with the vault');
select tests.expect_count($$ select 1 from public.profiles where auth_user_id = '00000000-0000-0000-0000-0000000019b1' and status = 'active' $$, 0, 'test profile gone');
select tests.expect_count($$ select 1 from public.vaults where slug = 'bau-outro-19' $$, 1, 'other customer untouched');
select tests.expect_count($$ select 1 from public.audit_events where action = 'platform.account_deleted' $$, 1, 'platform audit records the deletion');
-- auditoria continua imutável para o resto
select tests.expect_error($$ delete from public.audit_events where vault_id is null $$, 'audit still append-only');
select tests.expect_error($$ update public.audit_events set action = 'x' where action = 'platform.account_deleted' $$, 'audit still cannot be edited');

select 'delete customer tests passed' as result;
rollback;
