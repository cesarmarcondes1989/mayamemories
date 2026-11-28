"use client";

import { useEffect, useState } from "react";

/** Foto redonda pequena; tocar abre a foto inteira (ex.: o convite) em tela cheia. */
export function CoverLightbox({ src }: { src: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="group relative mx-auto mb-4 block" aria-label="Ver a foto inteira">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="size-28 rounded-full border-4 border-white object-cover shadow-[var(--shadow-soft)]" />
        <span aria-hidden="true" className="absolute right-0 bottom-0 grid size-8 place-items-center rounded-full bg-paper text-sm shadow">🔍</span>
      </button>
      {open && (
        <div role="dialog" aria-label="Foto" className="fixed inset-0 z-[90] grid place-items-center bg-black/90 p-4" onClick={() => setOpen(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" className="max-h-[88dvh] max-w-full rounded-xl object-contain" />
          <button type="button" className="fixed top-4 right-4 rounded-full bg-white/90 px-4 py-2 text-sm font-semibold text-ink">✕ Fechar</button>
        </div>
      )}
    </>
  );
}
