"use client";

import { useEffect, useRef, useState } from "react";
import { FramedPhoto } from "@/components/events/framed-photo";
import { eventSlides, type Slide } from "@/features/events/slides";
import type { EventLook } from "@/lib/event-theme";

/**
 * Modo telão: as fotos (já emolduradas) e os recados da festa passando em tela
 * cheia. Busca novidades a cada 20 s; o que chegou por último entra na frente.
 */
export function Telao({ eventId, look, initial, qrSvg, joinUrl }: { eventId: string; look: EventLook; initial: Slide[]; qrSvg: string | null; joinUrl: string | null }) {
  const [slides, setSlides] = useState(initial);
  const [i, setI] = useState(0);
  const [fresh, setFresh] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const seen = useRef(new Set(initial.map((s) => s.id)));

  useEffect(() => {
    const t = setInterval(() => setI((n) => n + 1), 7000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const t = setInterval(async () => {
      const next = await eventSlides(eventId).catch(() => null);
      if (!next) return;
      const arrived = next.find((s) => !seen.current.has(s.id));
      next.forEach((s) => seen.current.add(s.id));
      setSlides(next);
      if (arrived) {
        setFresh(arrived.id);
        setI(next.findIndex((s) => s.id === arrived.id));
      }
    }, 20000);
    return () => clearInterval(t);
  }, [eventId]);

  const slide = slides.length ? slides[i % slides.length] : null;
  return (
    <div ref={box} className="fixed inset-0 z-50 flex items-center justify-center gap-10 bg-cream p-6" onDoubleClick={() => box.current?.requestFullscreen?.()}>
      {!slide ? (
        <p className="text-center text-6xl text-rose-deep">As fotos vão aparecer aqui ♡</p>
      ) : slide.kind === "photo" ? (
        <div key={slide.id} className="h-full max-h-[92vh] aspect-[4/5] animate-[fadeIn_.8s_ease]">
          <FramedPhoto src={slide.url!} look={look} className="h-full [&_canvas]:h-full [&_canvas]:w-auto" />
        </div>
      ) : (
        <div key={slide.id} className="max-w-3xl rounded-[2rem] bg-paper p-14 text-center shadow-[var(--shadow-soft)]">
          <p className="font-hand text-6xl leading-tight text-ink">“{slide.text}”</p>
          <p className="mt-6 text-2xl text-taupe">— {slide.author}</p>
        </div>
      )}
      <aside className="hidden w-72 shrink-0 text-center lg:block">
        {slide && <p className="mb-6 text-2xl text-taupe">{fresh === slide.id ? "acabou de chegar ✨ " : ""}por <strong className="text-ink">{slide.author}</strong></p>}
        {qrSvg && (
          <div className="rounded-3xl bg-white p-5 shadow-[var(--shadow-soft)]">
            <div className="mx-auto w-52" dangerouslySetInnerHTML={{ __html: qrSvg }} />
            <p className="mt-3 text-xl font-bold text-ink">Mande a sua foto!</p>
            <p className="text-sm text-taupe">aponte a câmera ↑</p>
          </div>
        )}
        {joinUrl && <p className="mt-3 text-xs break-all text-taupe">{joinUrl}</p>}
        <p className="mt-6 text-xs text-taupe">toque duas vezes para tela cheia</p>
      </aside>
    </div>
  );
}
