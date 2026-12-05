-- Plataforma vê todos os baús e os cadastros (inclusive quem ficou sem baú)
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000023a1', 'owner23@example.com', '{}'),
  ('00000000-0000-0000-0000-0000000023b1', 'cliente23@example.com', '{"via":"signup"}'),
  ('00000000-0000-0000-0000-0000000023c1', 'semvau23@example.com', '{"via":"signup"}');
select public.bootstrap_first_admin('owner23@example.com', 'Dono', 'pai');
update public.app_settings set self_service_vaults = true, self_service_vault_limit = 2;
select tests.login('00000000-0000-0000-0000-0000000023b1');
select public.create_vault('event', 'Festa da Ana', 'Festa da Ana', 'festa-ana-23', 'Ana', 'mae', null);
select tests.expect_error($$ select * from public.platform_all_vaults() $$, 'customer cannot list all vaults');
reset role;
select tests.login('00000000-0000-0000-0000-0000000023c1');
select public.my_vaults();
reset role;

select tests.login('00000000-0000-0000-0000-0000000023a1');
select tests.expect_error($$ select * from public.platform_all_vaults() $$, 'owner without 2FA refused');
reset role;
select tests.login_mfa('00000000-0000-0000-0000-0000000023a1');
select tests.expect_count($$ select 1 from public.platform_all_vaults('cliente23') $$, 1, 'finds the customer vault by owner email');
select tests.expect_count($$ select 1 from public.platform_all_vaults() where title = 'Festa da Ana' and kind = 'event' $$, 1, 'event vaults are listed');
select tests.expect_count($$ select 1 from public.platform_all_vaults('Festa da Ana') where event_names is null or true $$, 1, 'search by vault title still works');
select tests.expect_count($$ select 1 from public.platform_recent_signups() where email = 'cliente23@example.com' and owns_vaults = 1 $$, 1, 'signup with vault');
reset role;
select 'platform all vaults tests passed' as result;
rollback;
