-- Clientes na plataforma: só o dono com 2 fatores vê números e muda plano
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000015a1', 'owner15@example.com'),
  ('00000000-0000-0000-0000-0000000015b1', 'cliente15@example.com');
select public.bootstrap_first_admin('owner15@example.com', 'Dono', 'pai');
update public.app_settings set self_service_vaults = true, self_service_vault_limit = 1;

-- Um cliente se cadastra e cria um baú
select tests.login('00000000-0000-0000-0000-0000000015b1');
select public.create_vault('child', 'Baú do Leo', 'Leo', 'bau-do-leo-15', 'Carla', 'mae', '2025-01-01');
select tests.expect_error($$ select public.create_vault('child', 'Baú da Mia', 'Mia', 'bau-da-mia-15', 'Carla', 'mae', '2025-01-01') $$,
  'free plan: second vault blocked');
-- o cliente não lê a lista de clientes nem muda o próprio plano
select tests.expect_error($$ select * from public.platform_customers() $$, 'customer cannot list customers');
update public.accounts set plan_key = 'familia';
select tests.expect_count($$ select 1 from public.accounts where plan_key = 'familia' $$, 0, 'customer cannot change own plan');
reset role;

-- Dono sem 2 fatores não entra
select tests.login('00000000-0000-0000-0000-0000000015a1');
select tests.expect_error($$ select * from public.platform_customers() $$, 'owner without aal2 is refused');
reset role;

-- Dono com 2 fatores: vê, muda o plano e a situação
select tests.login_mfa('00000000-0000-0000-0000-0000000015a1');
select tests.expect_true((select vaults = 1 and plan_key = 'gratis' from public.platform_customers('cliente15')), 'owner sees the customer with usage');
insert into tests.kv select 'acc', account_id::text from public.platform_customers('cliente15');
select tests.expect_true((public.platform_customer((select v::uuid from tests.kv where k = 'acc')) -> 'vaults' -> 0 ->> 'title') = 'Baú do Leo', 'customer detail lists vaults');
select public.platform_set_account((select v::uuid from tests.kv where k = 'acc'), 'familia', 'active', '2027-12-31', 'Pagou via Pix');
select tests.expect_true((select plan_key = 'familia' and plan_status = 'active' from public.platform_customers('cliente15')), 'plan changed');
select tests.expect_error($$ select public.platform_set_account((select v::uuid from tests.kv where k = 'acc'), 'nao-existe', 'active', null, '') $$, 'unknown plan refused');
select public.platform_set_vault_status((select id from public.vaults where slug = 'bau-do-leo-15'), 'read_only');
select tests.expect_true((select status = 'read_only' from public.vaults where slug = 'bau-do-leo-15'), 'vault status changed');
select public.platform_set_vault_status((select id from public.vaults where slug = 'bau-do-leo-15'), 'active');
reset role;

-- Plano Família libera mais baús
select tests.login('00000000-0000-0000-0000-0000000015b1');
select tests.expect_ok($$ select public.create_vault('child', 'Baú da Mia', 'Mia', 'bau-da-mia-15', 'Carla', 'mae', '2025-01-01') $$,
  'family plan allows a second vault');
select tests.expect_count($$ select 1 from public.account_admin_notes $$, 0, 'customer never reads admin notes');
reset role;

select 'platform customers tests passed' as result;
rollback;
