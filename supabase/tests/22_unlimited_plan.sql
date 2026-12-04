-- Plano ilimitado: o dono da plataforma define; o cliente cria quantos baús quiser
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000022a1', 'owner22@example.com'),
  ('00000000-0000-0000-0000-0000000022b1', 'cliente22@example.com');
select public.bootstrap_first_admin('owner22@example.com', 'Dono', 'pai');
update public.app_settings set self_service_vaults = true, self_service_vault_limit = 1;

select tests.login('00000000-0000-0000-0000-0000000022b1');
select public.create_vault('child', 'Baú 1', 'Um', 'bau-um-22', 'Eu', 'mae', '2025-01-01');
select tests.expect_error($$ select public.create_vault('child', 'Baú 2', 'Dois', 'bau-dois-22', 'Eu', 'mae', '2025-01-01') $$, 'free plan: second vault blocked');
-- cliente não se dá o plano ilimitado
update public.accounts set plan_key = 'ilimitado';
select tests.expect_count($$ select 1 from public.accounts where plan_key = 'ilimitado' $$, 0, 'customer cannot set own plan');
reset role;

select tests.login_mfa('00000000-0000-0000-0000-0000000022a1');
select public.platform_set_account((select account_id from public.vaults where slug = 'bau-um-22'), 'ilimitado', 'active', null, 'Parceiro');
reset role;

select tests.login('00000000-0000-0000-0000-0000000022b1');
select public.create_vault('child', 'Baú 2', 'Dois', 'bau-dois-22', 'Eu', 'mae', '2025-01-01');
select public.create_vault('event', 'Festa', 'Festa', 'festa-22', 'Eu', 'mae', null);
select tests.expect_true(public.vault_unlimited((select id from public.vaults where slug = 'bau-um-22')), 'vault reports unlimited');
reset role;
select tests.expect_count($$ select 1 from public.vaults where slug in ('bau-um-22', 'bau-dois-22', 'festa-22') $$, 3, 'unlimited plan creates many vaults');
select tests.expect_count($$ select 1 from public.plans where key = 'ilimitado' and not active $$, 1, 'unlimited plan is hidden from the storefront');

-- plano cancelado volta a ter limite
set local role service_role;
update public.accounts set plan_status = 'canceled' where id = (select account_id from public.vaults where slug = 'bau-um-22');
reset role;
select tests.login('00000000-0000-0000-0000-0000000022b1');
select tests.expect_error($$ select public.create_vault('child', 'Baú 4', 'Quatro', 'bau-quatro-22', 'Eu', 'mae', '2025-01-01') $$, 'canceled plan is limited again');
reset role;
select 'unlimited plan tests passed' as result;
rollback;
