-- Importação em lote: só o admin publica, sem fila e sem notificações
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000016a1', 'adm16@example.com'),
  ('00000000-0000-0000-0000-0000000016c1', 'c16@example.com');
select public.bootstrap_first_admin('adm16@example.com', 'Admin', 'pai');

select tests.login('00000000-0000-0000-0000-0000000016a1');
insert into public.people (vault_id, id, display_name) values (tests.vault(), '16000000-0000-0000-0000-0000000000c1', 'Tia');
select public.admin_create_invitation('16000000-0000-0000-0000-0000000000c1', 'c16@example.com');
insert into public.memories (id, vault_id, memory_type, author_person_id, created_by_profile_id, occurred_at, moderation_status)
values ('16000000-0000-0000-0000-0000000000a1', tests.vault(), 'photo', public.vault_person_id(tests.vault()), public.current_profile_id(), '2021-03-03', 'uploading');
insert into public.media_assets (id, vault_id, memory_id, media_type, mime_type, storage_path, size_bytes, processing_status, original_filename)
values ('16000000-0000-0000-0000-0000000000f1', tests.vault(), '16000000-0000-0000-0000-0000000000a1', 'image', 'image/jpeg',
        tests.vault()::text || '/16000000-0000-0000-0000-0000000000a1/a.jpg', 10, 'pending_upload', 'IMG_1.jpg');
select tests.expect_error($$ select public.admin_import_publish('16000000-0000-0000-0000-0000000000a1') $$, 'cannot publish before the upload is verified');
reset role;
set local role service_role;
update public.media_assets set processing_status = 'ready' where id = '16000000-0000-0000-0000-0000000000f1';
reset role;

-- outra pessoa da família não publica a importação do admin
select tests.login('00000000-0000-0000-0000-0000000016c1');
select public.accept_invitations_for_my_email();
select tests.expect_error($$ select public.admin_import_publish('16000000-0000-0000-0000-0000000000a1') $$, 'family member cannot publish an import');
reset role;

-- (aceitar o convite gera aviso; zera antes de medir a importação)
delete from public.notification_jobs;
select tests.login('00000000-0000-0000-0000-0000000016a1');
select tests.expect_true(public.admin_import_publish('16000000-0000-0000-0000-0000000000a1') = 'approved', 'admin publishes the import');
select tests.expect_true(public.admin_import_publish('16000000-0000-0000-0000-0000000000a1') = 'approved', 'publishing again is idempotent');
reset role;
select tests.expect_count($$ select 1 from public.notification_jobs $$, 0, 'imports do not notify anyone');
select tests.expect_count($$ select 1 from public.memories where id = '16000000-0000-0000-0000-0000000000a1' and moderation_status = 'approved' and published_at is not null $$, 1, 'import is published');

select 'batch import tests passed' as result;
rollback;
