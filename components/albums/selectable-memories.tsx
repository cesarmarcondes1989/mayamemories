"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteMemories, moveToAlbum } from "@/features/albums/actions";
import type { AlbumOption } from "@/features/albums/queries";
import { AlbumPicker, type AlbumChoice } from "@/components/albums/album-picker";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";

/** Grade de memórias com seleção em lote para mover para um álbum. */
export function SelectableMemories({ items, albums }: { items: Array<{ id: string; card: React.ReactNode }>; albums: AlbumOption[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [choice, setChoice] = useState<AlbumChoice>({ album: albums[0]?.id ?? "new", newName: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const all = selected.size === items.length && items.length > 0;

  function move() {
    start(async () => {
      const r = await moveToAlbum([...selected], choice.album, choice.newName);
      if (!r.ok) return setMsg({ ok: false, text: r.error });
      const name = choice.album === "none" ? "fora dos álbuns" : choice.album === "new" ? `no álbum “${choice.newName}”` : `em “${albums.find((a) => a.id === choice.album)?.name ?? "álbum"}”`;
      setMsg({
        ok: true,
        text: r.data.moved === 0
          ? `Nada mudou: ${selected.size === 1 ? "essa memória já estava" : "essas memórias já estavam"} ${name}.`
          : `${r.data.moved} ${r.data.moved === 1 ? "memória agora está" : "memórias agora estão"} ${name}.`,
      });
      setSelected(new Set());
      router.refresh();
    });
  }

  function remove() {
    const n = selected.size;
    if (!window.confirm(`Excluir ${n === 1 ? "esta memória" : `estas ${n} memórias`} de vez, com fotos, vídeos e áudios? Não dá para desfazer.`)) return;
    start(async () => {
      const r = await deleteMemories([...selected]);
      if (!r.ok) return setMsg({ ok: false, text: r.error });
      setMsg({ ok: true, text: `${r.data.deleted} ${r.data.deleted === 1 ? "memória excluída" : "memórias excluídas"}.` });
      setSelected(new Set());
      router.refresh();
    });
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
        <button type="button" onClick={() => setSelected(all ? new Set() : new Set(items.map((i) => i.id)))} className={buttonClasses("secondary", "sm")}>
          {all ? "Desmarcar todas" : `Selecionar todas (${items.length})`}
        </button>
        <span className="text-taupe">Marque as memórias para colocar num álbum ou excluir.</span>
      </div>
      {msg && <p className={cn("mb-4 rounded-2xl px-4 py-3 text-[15px]", msg.ok ? "bg-sage-soft text-[#46523f]" : "bg-danger-soft text-danger")}>{msg.text}</p>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((i) => (
          <div key={i.id} className={cn("relative rounded-[var(--radius-card)]", selected.has(i.id) && "ring-4 ring-rose-deep")}>
            {i.card}
            <label className="absolute top-3 left-3 z-10 grid size-9 cursor-pointer place-items-center rounded-full bg-paper/95 shadow">
              <input type="checkbox" checked={selected.has(i.id)} onChange={() => toggle(i.id)} className="size-5 accent-[var(--rose-deep)]" aria-label="Selecionar" />
            </label>
          </div>
        ))}
      </div>
      {selected.size > 0 && (
        <div className="sticky bottom-4 z-30 mt-6 rounded-3xl border border-line bg-paper p-4 shadow-[var(--shadow-soft)]">
          <p className="mb-2 font-semibold">{selected.size} selecionada{selected.size > 1 ? "s" : ""} → mover para</p>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex-1">
              <AlbumPicker albums={albums} value={choice} onChange={setChoice} noneLabel="Tirar de qualquer álbum" />
            </div>
            <button type="button" disabled={pending || (choice.album === "new" && !choice.newName.trim())} onClick={move} className={buttonClasses("primary", "lg")}>
              {pending ? "Aguarde…" : "Mover"}
            </button>
          </div>
          <div className="mt-3 flex justify-end border-t border-line pt-3">
            <button type="button" disabled={pending} onClick={remove} className={buttonClasses("danger", "sm")}>
              🗑 Excluir {selected.size === 1 ? "a selecionada" : `as ${selected.size} selecionadas`}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
