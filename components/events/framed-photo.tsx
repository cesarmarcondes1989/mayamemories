"use client";

import { useEffect, useRef, useState } from "react";
import { FRAME_H, FRAME_W, drawFramed, framedBlob, loadFrameFonts, readFonts } from "@/lib/frames";
import type { EventLook } from "@/lib/event-theme";

/**
 * Foto com a moldura do evento, desenhada no aparelho. Com `actions`, oferece
 * salvar no celular / compartilhar a versão emoldurada (a original fica guardada).
 */
export function FramedPhoto({
  src,
  look,
  actions = false,
  className = "",
  fileName = "foto-da-festa",
}: {
  src: string | null;
  look: EventLook;
  actions?: boolean;
  className?: string;
  fileName?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  // Só desenha quando aparece na tela (álbuns grandes)
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setVisible(true), { rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    const fonts = readFonts();
    const paint = (img: HTMLImageElement | null) => {
      const ctx = canvas.current?.getContext("2d");
      if (!ctx || cancelled) return;
      drawFramed(ctx, img, look, fonts);
      setReady(Boolean(img));
    };
    loadFrameFonts(fonts).then(() => {
      if (!src) return paint(null);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => paint(img);
      img.onerror = () => paint(null);
      img.src = src;
    });
    return () => {
      cancelled = true;
    };
  }, [visible, src, look]);

  async function save(share: boolean) {
    if (!canvas.current) return;
    setBusy(true);
    try {
      const blob = await framedBlob(canvas.current);
      if (!blob) return;
      const file = new File([blob], `${fileName}.jpg`, { type: "image/jpeg" });
      if (share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: look.name }).catch(() => {});
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } finally {
      setBusy(false);
    }
  }

  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  return (
    <div className={className}>
      <canvas ref={canvas} width={FRAME_W} height={FRAME_H} className="block h-auto w-full rounded-2xl shadow-[var(--shadow-soft)]" aria-label={`Foto com a moldura de ${look.name}`} />
      {actions && (
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <button type="button" disabled={!ready || busy} onClick={() => save(false)} className="h-11 rounded-full bg-rose-deep px-5 font-semibold text-white disabled:opacity-50">
            ⬇ Salvar com moldura
          </button>
          {canShare && (
            <button type="button" disabled={!ready || busy} onClick={() => save(true)} className="h-11 rounded-full border border-rose/60 bg-paper px-5 font-semibold text-rose-deep disabled:opacity-50">
              Compartilhar
            </button>
          )}
        </div>
      )}
    </div>
  );
}
