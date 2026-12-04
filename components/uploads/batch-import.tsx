"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createMemoryDraft, finalizeAsset } from "@/features/memories/actions";
import { importPublish, type ImportContext } from "@/features/memories/import";
import { createAlbum } from "@/features/albums/actions";
import type { AlbumOption } from "@/features/albums/queries";
import { AlbumPicker, type AlbumChoice } from "@/components/albums/album-picker";
import { uploadToSignedUrl, readMediaDuration } from "@/components/uploads/upload-engine";
import { SERVER_MAX_BYTES } from "@/components/uploads/video-shrink";
import { importKey } from "@/lib/import-key";
import { guessMime } from "@/lib/storage/limits";
import {
  MEDIA_EXT, ZIP_MAX_BYTES, ZIP_MAX_BYTES_PHONE, isPhone, estimateOptimized,
  readZip, takenDate, optimizeImage, formatDuration,
} from "@/lib/batch-import";
import { formatBytes, formatDate } from "@/lib/format";
import { buttonClasses } from "@/components/ui/button";
import { Alert, ProgressBar } from "@/components/ui/misc";
import { cn } from "@/components/ui/cn";

// Importação em lote do dono do baú: escolhe fotos, uma pasta ou um .zip,
// vê quanto pesa e se cabe ANTES de enviar, e acompanha o envio.

type Skip = "dup" | "too_big" | "format";
type Item = { id: number; file: File; type: string; date: string | null; skip: Skip | null };
type Unit = { key: string; items: Item[]; date: string | null };
type Phase = "pick" | "scan" | "review" | "run" | "done";

const IMAGE_MAX = 20 * 1024 * 1024;
const CONCURRENCY = 3;
const SKIP_LABEL: Record<Skip, string> = {
  dup: "já estão no baú",
  too_big: "grandes demais (vídeos acima de 50 MB ou fotos acima de 20 MB)",
  format: "em formato que não aceitamos",
};

async function pool<T>(list: T[], n: number, fn: (t: T) => Promise<void>, stop: () => boolean) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, list.length) }, async () => {
      while (i < list.length && !stop()) await fn(list[i++]);
    }),
  );
}

export function BatchImport({ ctx, albums }: { ctx: ImportContext; albums: AlbumOption[] }) {
  const [phase, setPhase] = useState<Phase>("pick");
  const [items, setItems] = useState<Item[]>([]);
  const [scan, setScan] = useState({ label: "", value: 0 });
  const [error, setError] = useState<string | null>(null);
  const [optimize, setOptimize] = useState(true);
  const [group, setGroup] = useState<"each" | "day">("each");
  const [album, setAlbum] = useState<AlbumChoice>({ album: "none", newName: "" });
  const albumId = useRef<string | null>(null);
  const [limit, setLimit] = useState<number | null>(null); // "importar só o que cabe"
  const [sent, setSent] = useState({ units: 0, bytes: 0, files: 0 });
  const [failed, setFailed] = useState<{ unit: Unit; reason: string }[]>([]);
  const [startedAt, setStartedAt] = useState(0);
  const cancel = useRef(false);
  const known = useRef(new Set(ctx.existing));
  const nextId = useRef(0);

  // Avisa antes de fechar a aba no meio do envio
  useEffect(() => {
    if (phase !== "run" && phase !== "scan") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    let lock: { release: () => Promise<void> } | null = null;
    (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<typeof lock> } }).wakeLock
      ?.request("screen")
      .then((l) => (lock = l))
      .catch(() => {});
    return () => {
      window.removeEventListener("beforeunload", warn);
      lock?.release().catch(() => {});
    };
  }, [phase]);

  // ---------- 1. Escolha e leitura ----------
  async function analyse(sources: { file: File; fromZip: boolean }[]) {
    const seen = new Set<string>();
    const out: Item[] = [];
    let done = 0;
    await pool(
      sources,
      4,
      async ({ file, fromZip }) => {
        const type = guessMime(file.name, file.type);
        const date = await takenDate(new File([file], file.name, { type, lastModified: file.lastModified }), fromZip);
        const key = importKey(file.name, date);
        const isVideo = type.startsWith("video/");
        const ok = /^(image|video)\//.test(type) && MEDIA_EXT.test(file.name);
        let skip: Skip | null = null;
        if (!ok) skip = "format";
        else if (known.current.has(key) || seen.has(key)) skip = "dup";
        else if (isVideo ? file.size > SERVER_MAX_BYTES : file.size > IMAGE_MAX && !/^image\/(jpeg|png|webp)$/.test(type)) skip = "too_big";
        seen.add(key);
        out.push({ id: nextId.current++, file, type, date, skip });
        done++;
        if (done % 10 === 0 || done === sources.length) setScan({ label: `Lendo as datas… ${done} de ${sources.length}`, value: (done / sources.length) * 100 });
      },
      () => false,
    );
    out.sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.file.name.localeCompare(b.file.name));
    setItems(out);
    setLimit(null);
    setPhase("review");
  }

  async function pickFiles(list: FileList | null) {
    if (!list?.length) return;
    setError(null);
    const files = Array.from(list);
    const zips = files.filter((f) => /\.zip$/i.test(f.name));
    const media = files.filter((f) => !/\.zip$/i.test(f.name) && !f.name.startsWith(".")).map((file) => ({ file, fromZip: false }));
    const zipMax = isPhone() ? ZIP_MAX_BYTES_PHONE : ZIP_MAX_BYTES;
    const big = zips.find((z) => z.size > zipMax);
    if (big) {
      setError(
        `O arquivo ${big.name} tem ${formatBytes(big.size)}. ${isPhone() ? "No celular, o limite do .zip é 500 MB." : "O limite do .zip é 2 GB."} Descompacte no computador e escolha a pasta, ou divida em partes menores.`,
      );
      return;
    }
    setPhase("scan");
    try {
      for (const z of zips) {
        setScan({ label: `Abrindo ${z.name}…`, value: 0 });
        await readZip(z, (file) => media.push({ file, fromZip: true }), (f) => setScan({ label: `Abrindo ${z.name}… ${Math.round(f * 100)}%`, value: f * 100 }));
      }
    } catch {
      setError("Não consegui abrir esse .zip. Ele pode estar corrompido ou protegido por senha.");
      setPhase("pick");
      return;
    }
    if (!media.length) {
      setError("Não encontrei fotos nem vídeos aí dentro.");
      setPhase("pick");
      return;
    }
    await analyse(media);
  }

  // ---------- 2. Números da análise ----------
  const ready = useMemo(() => items.filter((i) => !i.skip), [items]);
  const chosen = useMemo(() => (limit === null ? ready : ready.slice(0, limit)), [ready, limit]);
  const sizeOf = (i: Item) => (optimize ? estimateOptimized(i.file.size, i.type) : i.file.size);
  const totalBytes = items.reduce((a, i) => a + i.file.size, 0);
  const needBytes = chosen.reduce((a, i) => a + sizeOf(i), 0);
  const freePerson = Math.max(0, ctx.quotaBytes - ctx.usedBytes);
  const freePlan = ctx.planBytes === null ? Infinity : Math.max(0, ctx.planBytes - ctx.planUsedBytes);
  const free = Math.min(freePerson, freePlan);
  const fits = needBytes <= free;
  const fitCount = useMemo(() => {
    let acc = 0;
    let n = 0;
    for (const i of ready) {
      acc += optimize ? estimateOptimized(i.file.size, i.type) : i.file.size;
      if (acc > free) break;
      n++;
    }
    return n;
  }, [ready, optimize, free]);
  const skips = useMemo(() => {
    const m = new Map<Skip, number>();
    for (const i of items) if (i.skip) m.set(i.skip, (m.get(i.skip) ?? 0) + 1);
    return m;
  }, [items]);
  const photos = chosen.filter((i) => i.type.startsWith("image/")).length;
  const videos = chosen.length - photos;
  const undated = chosen.filter((i) => !i.date).length;
  const dates = chosen.map((i) => i.date).filter(Boolean) as string[];
  const units = useMemo<Unit[]>(() => {
    if (group === "each") return chosen.map((i) => ({ key: `i${i.id}`, items: [i], date: i.date }));
    const out: Unit[] = [];
    const byDay = new Map<string, Item[]>();
    for (const i of chosen) {
      if (i.type.startsWith("video/")) out.push({ key: `i${i.id}`, items: [i], date: i.date });
      else byDay.set(i.date ?? "", [...(byDay.get(i.date ?? "") ?? []), i]);
    }
    for (const [day, list] of byDay)
      for (let k = 0; k < list.length; k += ctx.maxFilesPerMemory)
        out.push({ key: `d${day}-${k}`, items: list.slice(k, k + ctx.maxFilesPerMemory), date: day || null });
    return out.sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"));
  }, [chosen, group, ctx.maxFilesPerMemory]);
  const etaSeconds = needBytes / (1.5 * 1024 * 1024) + chosen.length * 0.8;

  // ---------- 3. Envio ----------
  async function sendUnit(unit: Unit) {
    try {
      const files: File[] = [];
      for (const it of unit.items) {
        const typed = new File([it.file], it.file.name, { type: it.type, lastModified: it.file.lastModified });
        files.push(optimize && it.type.startsWith("image/") ? await optimizeImage(typed) : typed);
      }
      if (files.some((f) => f.type.startsWith("image/") && f.size > IMAGE_MAX)) throw new Error("Foto acima de 20 MB mesmo depois de otimizar.");
      const descriptors = await Promise.all(
        files.map(async (f) => ({ name: f.name, size: f.size, type: f.type, durationSeconds: await readMediaDuration(f) })),
      );
      const draft = await createMemoryDraft({ kind: "photo", occurredAt: unit.date, visibility: "family", eventId: albumId.current, files: descriptors });
      if (!draft.ok) throw new Error(draft.error);
      for (const t of draft.data.uploads) {
        const f = files[t.fileIndex];
        let last = 0;
        const { promise } = uploadToSignedUrl(t.signedUrl, f, (p) => {
          const now = p * f.size;
          setSent((s) => ({ ...s, bytes: s.bytes + now - last }));
          last = now;
        });
        await promise;
        const fin = await finalizeAsset(t.assetId);
        if (!fin.ok) throw new Error(fin.error);
      }
      const pub = await importPublish(draft.data.memoryId);
      if (!pub.ok) throw new Error(pub.error);
      for (const it of unit.items) known.current.add(importKey(it.file.name, it.date));
      setSent((s) => ({ ...s, units: s.units + 1, files: s.files + unit.items.length }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      const reason = msg === "too_large" ? "Arquivo grande demais para o servidor." : msg === "network_error" ? "A conexão caiu." : msg || "Falhou.";
      setFailed((f) => [...f, { unit, reason }]);
      // Sem espaço: não adianta continuar
      if (/espaço/i.test(reason)) cancel.current = true;
    }
  }

  async function run(list: Unit[]) {
    setError(null);
    // Álbum novo nasce uma vez só, antes do primeiro envio
    if (album.album === "new" && !albumId.current) {
      const created = await createAlbum(album.newName || "Importação");
      if (!created.ok) {
        setError(created.error);
        return;
      }
      albumId.current = created.data.id;
    } else if (album.album !== "new") {
      albumId.current = album.album === "none" ? null : album.album;
    }
    cancel.current = false;
    setFailed([]);
    setSent({ units: 0, bytes: 0, files: 0 });
    setStartedAt(Date.now());
    setPhase("run");
    await pool(list, CONCURRENCY, sendUnit, () => cancel.current);
    setPhase("done");
  }

  // ---------- Telas ----------
  if (phase === "pick") {
    return (
      <div className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <div className="grid gap-3 sm:grid-cols-3">
          <PickButton emoji="📸" title="Escolher fotos" hint="várias de uma vez" accept="image/*,video/*" multiple onPick={pickFiles} />
          <PickButton emoji="🗂️" title="Uma pasta inteira" hint="no computador" folder onPick={pickFiles} />
          <PickButton emoji="🗜️" title="Um arquivo .zip" hint={isPhone() ? "até 500 MB no celular" : "até 2 GB"} accept=".zip,application/zip" onPick={pickFiles} />
        </div>
        <SpaceLine ctx={ctx} />
      </div>
    );
  }

  if (phase === "scan") {
    return (
      <div className="space-y-3 rounded-3xl border border-line bg-paper p-6">
        <p className="font-semibold">{scan.label || "Preparando…"}</p>
        <ProgressBar value={scan.value} />
        <p className="text-sm text-taupe">Nada foi enviado ainda. Primeiro a gente mede tudo.</p>
      </div>
    );
  }

  if (phase === "review") {
    const blocked = !fits || chosen.length === 0;
    return (
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <Big label="Para importar" value={`${chosen.length}`} hint={`${photos} fotos${videos ? ` · ${videos} vídeos` : ""}`} />
          <Big
            label={optimize ? "Vai ocupar (estimativa)" : "Vai ocupar"}
            value={formatBytes(needBytes)}
            hint={optimize ? `de ${formatBytes(chosen.reduce((a, i) => a + i.file.size, 0))} originais` : `${formatBytes(totalBytes)} no total escolhido`}
          />
          <Big label="Espaço livre" value={ctx.unlimited ? "Ilimitado" : free === Infinity ? "—" : formatBytes(free)} hint={fits ? "cabe ✓" : "não cabe tudo"} tone={fits ? "ok" : "bad"} />
        </div>

        {dates.length > 0 && (
          <p className="text-[15px]">
            De <strong>{formatDate(dates[0])}</strong> a <strong>{formatDate(dates[dates.length - 1])}</strong>
            {undated > 0 && <span className="text-taupe"> · {undated} sem data (entram sem data, você ajusta depois)</span>}
          </p>
        )}

        {skips.size > 0 && (
          <ul className="space-y-1 rounded-2xl bg-cream p-4 text-sm text-taupe">
            {[...skips].map(([k, n]) => (
              <li key={k}>
                ↷ {n} {n === 1 ? "arquivo fica" : "arquivos ficam"} de fora: {SKIP_LABEL[k]}
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-3 rounded-3xl border border-line bg-paper p-5">
          <div>
            <p className="mb-2 text-sm font-semibold">Em qual álbum?</p>
            <AlbumPicker albums={albums} value={album} onChange={setAlbum} />
          </div>
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={optimize} onChange={(e) => setOptimize(e.target.checked)} className="mt-1 size-5 accent-[var(--rose-deep)]" />
            <span>
              <strong>Otimizar as fotos</strong> <span className="text-sm text-rose-deep">(recomendado)</span>
              <span className="block text-sm text-taupe">
                Reduz para 2560 px, qualidade de sobra para tela e para o livro impresso. Costuma economizar 60–80% de espaço e de tempo.
              </span>
            </span>
          </label>
          <div>
            <p className="mb-2 text-sm font-semibold">Como organizar</p>
            <div className="flex flex-wrap gap-2">
              {([["each", "Uma memória por foto"], ["day", "Um álbum por dia"]] as const).map(([k, l]) => (
                <button key={k} type="button" onClick={() => setGroup(k)} className={cn("rounded-full border px-4 py-2 text-sm", group === k ? "border-rose-deep bg-rose-soft font-semibold" : "border-line")}>
                  {l}
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm text-taupe">
              {units.length} {units.length === 1 ? "memória" : "memórias"} · entram publicadas direto, sem aprovação e sem notificar a família.
            </p>
          </div>
        </div>

        {error && <Alert tone="error">{error}</Alert>}
        {!fits && (
          <Alert tone="error">
            Isso passa do espaço livre em {formatBytes(needBytes - free)}.{" "}
            {!optimize && "Ligar a otimização deve resolver. "}
            {fitCount > 0 && (
              <button type="button" className="font-semibold underline" onClick={() => setLimit(fitCount)}>
                Importar só as {fitCount} primeiras (por data) que cabem
              </button>
            )}
          </Alert>
        )}

        <p className="text-sm text-taupe">⏱ Numa conexão boa, {formatDuration(etaSeconds)}. Deixe esta tela aberta até terminar.</p>

        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={blocked || (album.album === "new" && !album.newName.trim())} onClick={() => run(units)} className={buttonClasses("primary", "lg")}>
            Importar {chosen.length} {chosen.length === 1 ? "arquivo" : "arquivos"}
          </button>
          <button type="button" onClick={() => { setItems([]); setPhase("pick"); }} className={buttonClasses("ghost", "lg")}>
            Escolher outros
          </button>
        </div>
      </div>
    );
  }

  const elapsed = (Date.now() - startedAt) / 1000;
  const total = units.reduce((a, u) => a + u.items.length, 0);
  const pct = needBytes ? Math.min(100, (sent.bytes / needBytes) * 100) : 0;
  const rate = elapsed > 5 ? sent.bytes / elapsed : 0;
  const left = rate ? Math.max(0, needBytes - sent.bytes) / rate : 0;

  return (
    <div className="space-y-4 rounded-3xl border border-line bg-paper p-6">
      <p className="text-xl font-semibold">
        {phase === "run" ? `Enviando… ${sent.files} de ${total}` : `Pronto: ${sent.files} de ${total} importados ✓`}
      </p>
      <ProgressBar value={phase === "done" ? 100 : pct} />
      {phase === "run" && (
        <>
          <p className="text-sm text-taupe">
            {formatBytes(sent.bytes)} de ~{formatBytes(needBytes)}
            {rate > 0 && ` · faltam ${formatDuration(left)}`}. Deixe esta tela aberta.
          </p>
          <button type="button" onClick={() => (cancel.current = true)} className={buttonClasses("ghost", "sm")}>
            Parar depois dos que estão indo
          </button>
        </>
      )}
      {failed.length > 0 && (
        <div className="rounded-2xl bg-danger-soft p-4 text-sm">
          <p className="font-semibold">{failed.length} não foram</p>
          <ul className="mt-1 max-h-40 overflow-y-auto">
            {failed.slice(0, 50).map((f) => (
              <li key={f.unit.key}>
                {f.unit.items.map((i) => i.file.name).join(", ")}: {f.reason}
              </li>
            ))}
          </ul>
          {phase === "done" && (
            <button type="button" onClick={() => run(failed.map((f) => f.unit))} className={cn(buttonClasses("secondary", "sm"), "mt-3")}>
              Tentar de novo as que falharam
            </button>
          )}
        </div>
      )}
      {phase === "done" && (
        <div className="flex flex-wrap gap-3">
          <Link href={albumId.current ? `/linha-do-tempo?evento=${albumId.current}` : "/admin/memorias"} className={buttonClasses("primary")}>Ver no baú</Link>
          <Link href="/admin/historia" className={buttonClasses("secondary")}>Avaliar as fotos para o livro</Link>
          <button type="button" onClick={() => { setItems([]); setPhase("pick"); }} className={buttonClasses("ghost")}>Importar mais</button>
        </div>
      )}
    </div>
  );
}

function PickButton(props: { emoji: string; title: string; hint: string; accept?: string; multiple?: boolean; folder?: boolean; onPick: (l: FileList | null) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (props.folder && ref.current) ref.current.setAttribute("webkitdirectory", "");
  }, [props.folder]);
  return (
    <label className="cursor-pointer rounded-3xl border border-line bg-paper p-5 text-center transition-colors hover:border-rose-deep/50">
      <input
        ref={ref}
        type="file"
        className="sr-only"
        accept={props.accept}
        multiple={props.multiple || props.folder}
        onChange={(e) => {
          props.onPick(e.target.files);
          e.target.value = "";
        }}
      />
      <span className="block text-3xl">{props.emoji}</span>
      <span className="mt-1 block font-semibold">{props.title}</span>
      <span className="text-sm text-taupe">{props.hint}</span>
    </label>
  );
}

function Big({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "ok" | "bad" }) {
  return (
    <div className={cn("rounded-3xl border bg-paper p-5", tone === "bad" ? "border-danger/40" : "border-line")}>
      <p className="text-sm text-taupe">{label}</p>
      <p className="font-display text-4xl text-rose-deep">{value}</p>
      {hint && <p className={cn("text-sm", tone === "bad" ? "text-danger" : tone === "ok" ? "text-[#46523f]" : "text-taupe")}>{hint}</p>}
    </div>
  );
}

function SpaceLine({ ctx }: { ctx: ImportContext }) {
  if (ctx.unlimited) {
    return <p className="rounded-2xl bg-cream p-4 text-sm">Plano <strong>Ilimitado</strong>: sem limite de espaço ♾️ ({formatBytes(ctx.usedBytes)} usados por você neste baú).</p>;
  }
  const pct = ctx.quotaBytes ? (ctx.usedBytes / ctx.quotaBytes) * 100 : 0;
  return (
    <div className="space-y-2 rounded-2xl bg-cream p-4 text-sm">
      <p>
        Seu espaço neste baú: <strong>{formatBytes(ctx.usedBytes)}</strong> de {formatBytes(ctx.quotaBytes)}
        {ctx.planBytes !== null && (
          <span className="text-taupe">
            {" "}· plano {ctx.planName ?? ""}: {formatBytes(ctx.planUsedBytes)} de {formatBytes(ctx.planBytes)} em todos os baús
          </span>
        )}
      </p>
      <ProgressBar value={pct} />
    </div>
  );
}
