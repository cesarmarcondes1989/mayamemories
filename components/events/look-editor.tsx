"use client";

import { useMemo, useState } from "react";
import { FramedPhoto } from "@/components/events/framed-photo";
import { EventBackdrop } from "@/components/events/event-backdrop";
import { CoverUpload } from "@/components/events/cover-upload";
import { EVENT_KINDS, GUEST_EVENT_KINDS, FRAMES, MOTIFS, PALETTES, paletteStyle, type EventKind, type EventLook, type FrameKey, type MotifKey, type PaletteKey } from "@/lib/event-theme";
import { cn } from "@/components/ui/cn";

type Photo = { memoryId: string; url: string };

export type EditorInitial = {
  eventId: string;
  name: string;
  date: string;
  subtitle: string;
  welcome: string;
  kind: EventKind;
  palette: PaletteKey;
  motif: MotifKey;
  frame: FrameKey;
  frameText: string;
  cover: string | null;
  allowPhoto: boolean;
  allowVideo: boolean;
  allowAudio: boolean;
  allowLetter: boolean;
  autoApprove: boolean;
};

const input = "h-12 w-full rounded-2xl border border-line bg-paper px-4 text-[15px]";
const label = "mb-1.5 block text-sm font-semibold";

/** Formulário do anfitrião com a prévia da moldura e das cores mudando na hora. */
export function LookEditor({ initial, photos, action, uploadedCover = null }: { initial: EditorInitial; photos: Photo[]; action: (fd: FormData) => void; uploadedCover?: string | null }) {
  const [v, setV] = useState(initial);
  const [avatar, setAvatar] = useState<string | null>(uploadedCover);
  const set = <K extends keyof EditorInitial>(k: K, value: EditorInitial[K]) => setV((p) => ({ ...p, [k]: value }));
  const look: EventLook = useMemo(
    () => ({ kind: v.kind, name: v.name || "Nome do evento", palette: v.palette, motif: v.motif, frame: v.frame, frameText: v.frameText, date: v.date || null }),
    [v],
  );
  const sample = photos.find((p) => p.memoryId === v.cover)?.url ?? photos[0]?.url ?? "/demo/vo.jpg";

  function chooseKind(k: EventKind) {
    const d = EVENT_KINDS[k];
    setV((p) => ({ ...p, kind: k, palette: d.palette, motif: d.motif, frame: d.frame }));
  }

  return (
    <form action={action} className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <input type="hidden" name="eventId" value={v.eventId} />
      <div className="space-y-6">
        <section>
          <span className={label}>Que tipo de momento é?</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {GUEST_EVENT_KINDS.map((k) => (
              <label key={k} className={cn("cursor-pointer rounded-2xl border bg-paper p-3 text-center", v.kind === k ? "border-rose-deep ring-2 ring-rose/50" : "border-line")}>
                <input type="radio" name="kind" value={k} checked={v.kind === k} onChange={() => chooseKind(k)} className="sr-only" />
                <span className="block text-2xl">{EVENT_KINDS[k].emoji}</span>
                <span className="text-sm font-semibold">{EVENT_KINDS[k].label}</span>
              </label>
            ))}
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={label} htmlFor="name">Nome</label>
            <input id="name" name="name" className={input} required maxLength={80} value={v.name} onChange={(e) => set("name", e.target.value)} placeholder="80 anos da Vó Lúcia" />
          </div>
          <div>
            <label className={label} htmlFor="subtitle">Frase curta <span className="font-normal text-taupe">(opcional)</span></label>
            <input id="subtitle" name="subtitle" className={input} maxLength={140} value={v.subtitle} onChange={(e) => set("subtitle", e.target.value)} placeholder="Sítio da família, Atibaia" />
          </div>
          <div>
            <label className={label} htmlFor="eventDate">Data</label>
            <input id="eventDate" name="eventDate" type="date" className={input} value={v.date} onChange={(e) => set("date", e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <label className={label} htmlFor="description">Recado de boas-vindas <span className="font-normal text-taupe">(aparece ao escanear o QR)</span></label>
            <textarea id="description" name="description" maxLength={1000} className="min-h-24 w-full rounded-2xl border border-line bg-paper p-4 text-[15px]" value={v.welcome} onChange={(e) => set("welcome", e.target.value)} placeholder="Mande sua foto preferida de hoje. A vó vai ver todas ♡" />
          </div>
        </section>

        <section>
          <span className={label}>Cores</span>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(PALETTES) as PaletteKey[]).map((k) => (
              <label key={k} title={PALETTES[k].label} className={cn("flex cursor-pointer items-center gap-2 rounded-full border bg-paper py-1.5 pr-3 pl-1.5 text-sm", v.palette === k ? "border-rose-deep ring-2 ring-rose/50" : "border-line")}>
                <input type="radio" name="palette" value={k} checked={v.palette === k} onChange={() => set("palette", k)} className="sr-only" />
                <span className="size-6 rounded-full border border-black/10" style={{ background: `linear-gradient(135deg, ${PALETTES[k].deep} 50%, ${PALETTES[k].rose} 50%)` }} />
                {PALETTES[k].label}
              </label>
            ))}
          </div>
        </section>

        <section>
          <span className={label}>Tema da decoração</span>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(MOTIFS) as MotifKey[]).map((k) => (
              <label key={k} className={cn("cursor-pointer rounded-full border bg-paper px-3 py-1.5 text-sm", v.motif === k ? "border-rose-deep ring-2 ring-rose/50" : "border-line")}>
                <input type="radio" name="motif" value={k} checked={v.motif === k} onChange={() => set("motif", k)} className="sr-only" />
                {MOTIFS[k].emoji} {MOTIFS[k].label}
              </label>
            ))}
          </div>
        </section>

        <section>
          <span className={label}>Moldura das fotos</span>
          <div className="grid gap-2 sm:grid-cols-2">
            {(Object.keys(FRAMES) as FrameKey[]).map((k) => (
              <label key={k} className={cn("cursor-pointer rounded-2xl border bg-paper p-3", v.frame === k ? "border-rose-deep ring-2 ring-rose/50" : "border-line")}>
                <input type="radio" name="frame" value={k} checked={v.frame === k} onChange={() => set("frame", k)} className="sr-only" />
                <span className="block font-semibold">{FRAMES[k].label}</span>
                <span className="text-sm text-taupe">{FRAMES[k].hint}</span>
              </label>
            ))}
          </div>
          <label className={cn(label, "mt-4")} htmlFor="frameText">Texto na moldura <span className="font-normal text-taupe">(vazio = nome do evento)</span></label>
          <input id="frameText" name="frameText" className={input} maxLength={60} value={v.frameText} onChange={(e) => set("frameText", e.target.value)} placeholder={v.name || "80 anos da Vó Lúcia"} />
        </section>

        <section>
          <span className={label}>Foto da festa</span>
          <CoverUpload eventId={v.eventId} initialUrl={uploadedCover} onChange={setAvatar} />
        </section>

        <section>
          <span className={label}>Ou escolha uma foto do álbum <span className="font-normal text-taupe">(usada quando não há foto da festa)</span></span>
          {photos.length === 0 ? (
            <p className="text-sm text-taupe">Assim que chegarem fotos, você escolhe a capa aqui.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <label className={cn("grid size-20 cursor-pointer place-items-center rounded-xl border bg-paper text-xs", !v.cover ? "border-rose-deep ring-2 ring-rose/50" : "border-line")}>
                <input type="radio" name="cover" value="" checked={!v.cover} onChange={() => set("cover", null)} className="sr-only" />
                sem capa
              </label>
              {photos.slice(0, 24).map((p) => (
                <label key={p.memoryId} className={cn("size-20 cursor-pointer overflow-hidden rounded-xl border", v.cover === p.memoryId ? "border-rose-deep ring-2 ring-rose/50" : "border-line")}>
                  <input type="radio" name="cover" value={p.memoryId} checked={v.cover === p.memoryId} onChange={() => set("cover", p.memoryId)} className="sr-only" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt="" className="size-full object-cover" />
                </label>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-2">
          <span className={label}>O que os convidados podem enviar</span>
          {([["allowPhoto", "📸 Fotos"], ["allowVideo", "🎥 Vídeos"], ["allowAudio", "🎙️ Áudios"], ["allowLetter", "💬 Recadinhos escritos"]] as const).map(([k, l]) => (
            <label key={k} className="flex items-center gap-3 text-[15px]">
              <input type="checkbox" name={k} checked={v[k]} onChange={(e) => set(k, e.target.checked)} className="size-5 accent-[var(--rose-deep)]" />
              {l}
            </label>
          ))}
          <label className="mt-3 flex items-start gap-3 rounded-2xl bg-rose-soft p-3 text-[15px]">
            <input type="checkbox" name="autoApprove" checked={v.autoApprove} onChange={(e) => set("autoApprove", e.target.checked)} className="mt-1 size-5 accent-[var(--rose-deep)]" />
            <span>
              <strong>Publicar na hora</strong>
              <span className="block text-sm text-taupe">O que os convidados mandam entra direto no álbum e no telão. Desligado, você aprova um por um.</span>
            </span>
          </label>
        </section>

        <button type="submit" className="h-12 rounded-full bg-rose-deep px-8 font-semibold text-white">Salvar personalização</button>
      </div>

      <aside className="lg:sticky lg:top-4 lg:h-fit">
        <p className={label}>Prévia</p>
        <div className="relative isolate overflow-hidden rounded-3xl p-4" style={paletteStyle(v.palette)}>
          <EventBackdrop motif={v.motif} />
          {(avatar || photos.find((p) => p.memoryId === v.cover)) && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar ?? photos.find((p) => p.memoryId === v.cover)!.url} alt="" className="mx-auto mb-2 size-20 rounded-full border-4 border-white object-cover shadow-[var(--shadow-soft)]" />
          )}
          <p className="text-center font-display text-4xl text-rose-deep">{v.name || "Nome do evento"}</p>
          <div className="mt-3">
            <FramedPhoto src={sample} look={look} />
          </div>
        </div>
      </aside>
    </form>
  );
}
