-- =====================================================================
-- Foto da festa: o anfitrião sobe uma foto (não precisa ser do álbum).
-- Aparece pequena e redonda na entrada dos convidados e no topo das telas.
-- O arquivo fica no bucket privado "memories" e é sempre servido com URL
-- assinada pelo servidor.
-- =====================================================================
alter table public.vault_events
  add column cover_path text check (cover_path is null or (char_length(cover_path) <= 300 and cover_path ~ '^[0-9a-f-]{36}/eventos/'));
