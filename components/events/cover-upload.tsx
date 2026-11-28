"use client";

import { useRef, useState, useTransition } from "react";
import { removeEventCover, uploadEventCover } from "@/features/events/actions";

/** Reduz a foto (até 1600 px, JPEG, abaixo de ~850 KB) no aparelho antes de enviar. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const q of [0.85, 0.75, 0.65, 0.5]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
    if (blob && blob.size < 850 * 1024) return blob;
  }
  throw new Error("too big");
}

/** "Foto da festa": aparece pequena e redonda na entrada dos convidados e no topo. */
export function CoverUpload({ eventId, initialUrl, onChange }: { eventId: string; initialUrl: string | null; onChange?: (url: string | null) => void }) {
  const [url, setUrl] = useState(initialUrl);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    start(async () => {
      try {
        const blob = await shrink(file);
        const fd = new FormData();
        fd.append("file", new File([blob], "capa.jpg", { type: "image/jpeg" }));
        const r = await uploadEventCover(eventId, fd);
        if (!r.ok) return setError(r.error);
        setUrl(r.data.url);
        onChange?.(r.data.url);
      } catch {
        setError("Não consegui abrir essa foto. Tente outra (JPG ou PNG).");
      }
    });
  }

  return (
    <div className="flex items-center gap-4 rounded-2xl border border-line bg-paper p-4">
      <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-white bg-rose-soft text-3xl shadow-[var(--shadow-soft)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url ? <img src={url} alt="" className="size-full object-cover" /> : <span aria-hidden="true">📷</span>}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-sm text-taupe">Aparece pequena e redonda na entrada dos convidados (tocando, abre inteira — pode ser o convite) e no topo das telas.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={pending} onClick={() => input.current?.click()} className="h-10 rounded-full bg-rose-deep px-4 text-sm font-semibold text-white disabled:opacity-60">
            {pending ? "Enviando…" : url ? "Trocar foto" : "Escolher foto"}
          </button>
          {url && (
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await removeEventCover(eventId);
                  if (!r.ok) return setError(r.error);
                  setUrl(null);
                  onChange?.(null);
                })
              }
              className="h-10 rounded-full border border-line px-4 text-sm text-taupe"
            >
              Remover
            </button>
          )}
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
      </div>
      <input ref={input} type="file" accept="image/*" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}
