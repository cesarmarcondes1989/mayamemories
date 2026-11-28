-- Sugestões: qualquer um envia; só o dono da plataforma com 2 fatores lê
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000021a1', 'owner21@example.com');
select public.bootstrap_first_admin('owner21@example.com', 'Dono', 'pai');
select tests.login_anon();
select public.submit_feedback('Amei o app, coloquem música no telão!', 'Evandro', null, null, '/m/x');
select tests.expect_error($$ select public.submit_feedback('', null, null, null, null) $$, 'empty message refused');
select tests.expect_count($$ select 1 from public.app_feedback $$, 0, 'anon cannot read feedback');
reset role;
select tests.login('00000000-0000-0000-0000-0000000021a1');
select tests.expect_count($$ select 1 from public.app_feedback $$, 0, 'owner without 2FA does not see feedback');
reset role;
select tests.login_mfa('00000000-0000-0000-0000-0000000021a1');
select tests.expect_count($$ select 1 from public.app_feedback where name = 'Evandro' $$, 1, 'owner with 2FA reads feedback');
reset role;
select 'feedback tests passed' as result;
rollback;
