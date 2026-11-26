import type { Page, PlanItem, PlanPhoto } from "@/lib/book-plan";
import { formatDate } from "@/lib/format";

// Páginas do livro (21×21 cm). Cada tipo de página do diagramador vira um layout.

const TYPE: Record<string, string> = { photo: "Foto", video: "Vídeo", audio: "Áudio", text: "Recado", letter: "Carta", visit: "Visita", milestone: "Marco", drawing: "Desenho", album: "Álbum", mixed: "Memória" };
export const INK = "#4a3b40";
const SOFT = "#a08890";

export const BOOK_CSS = `
  @page { size: 210mm 210mm; margin: 0; }
  .book-root { background: #efe6e8; min-height: 100dvh; padding: 24px 0 80px; }
  .page { width: 210mm; height: 210mm; margin: 0 auto 18px; background: #fffaf7; position: relative; overflow: hidden;
          box-shadow: 0 10px 30px rgba(120,60,80,.18); padding: 14mm; display: flex; flex-direction: column; gap: 4mm; break-after: page; }
  .page.bleed { padding: 0; gap: 0; }
  .page .foot { position: absolute; bottom: 6mm; left: 0; right: 0; text-align: center; font-size: 8.5pt; color: #b39aa1; }
  .ph { position: relative; overflow: hidden; border-radius: 3mm; background: #fbe8ec; min-height: 0; min-width: 0; }
  .ph img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
  .bleed .ph { border-radius: 0; }
  .cap { font-size: 9.5pt; color: ${SOFT}; line-height: 1.35; flex: none; }
  .g2v { display: grid; grid-template-rows: 1fr 1fr; gap: 4mm; flex: 1; min-height: 0; }
  .g2h { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; flex: 1; min-height: 0; }
  .g3 { display: grid; grid-template-columns: 2fr 1fr; grid-template-rows: 1fr 1fr; gap: 4mm; flex: 1; min-height: 0; }
  .g3 > :first-child { grid-row: span 2; }
  .g4 { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; gap: 4mm; flex: 1; min-height: 0; }
  .g1 { display: grid; flex: 1; min-height: 0; }
  @media print {
    .book-root { background: none; padding: 0; }
    .page { margin: 0; box-shadow: none; }
    .no-print { display: none !important; }
    * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
`;

function Photo({ p, contain = false }: { p: PlanPhoto; contain?: boolean }) {
  return (
    <div className="ph" style={contain ? { background: "#f3e7ea" } : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={p.url} alt={p.caption ?? p.item.title ?? ""} loading="lazy" style={contain ? { objectFit: "contain" } : undefined} />
    </div>
  );
}

const dateRange = (photos: PlanPhoto[]) => {
  const ds = [...new Set(photos.map((p) => p.item.date))].sort();
  return ds.length > 1 ? `${formatDate(ds[0])} – ${formatDate(ds[ds.length - 1])}` : formatDate(ds[0]);
};

/** Legendas da IA viram uma linha discreta (só quando a família não escreveu nada). */
const captionLine = (photos: PlanPhoto[]) =>
  photos.map((p) => p.item.title ?? p.caption).filter(Boolean).slice(0, 2).join(" · ");

function Words({ item }: { item: PlanItem }) {
  return (
    <div style={{ flex: "none" }}>
      <p className="font-display" style={{ fontSize: "24pt", lineHeight: 1, color: INK }}>{item.title ?? TYPE[item.type] ?? "Memória"}</p>
      {item.description && <p style={{ marginTop: "2mm", fontSize: "11pt", lineHeight: 1.5, color: "#5a4a50", whiteSpace: "pre-line" }}>{item.description.slice(0, 700)}</p>}
      <p style={{ marginTop: "2mm", fontSize: "9pt", color: SOFT }}>{formatDate(item.date)} · guardado por {item.author}</p>
      {item.comments.slice(0, 2).map((cm, k) => (
        <p key={k} style={{ fontSize: "9pt", color: "#8a7178", fontStyle: "italic" }}>“{cm.body.slice(0, 200)}” — {cm.author}</p>
      ))}
    </div>
  );
}

const gridFor = (photos: PlanPhoto[]) =>
  photos.length >= 4 ? "g4" : photos.length === 3 ? "g3" : photos.length === 2 ? (photos.every((x) => x.landscape) ? "g2v" : "g2h") : "g1";

export function BookPageView({ page, qr }: { page: Page; qr?: string }) {
  if (page.kind === "hero") {
    const p = page.photos[0];
    const line = p.item.title ?? p.caption;
    return (
      <section className="page bleed">
        <div className="g1">
          {/* Foto em pé numa página quadrada: mostra inteira, sem cortar cabeças */}
          <Photo p={p} contain={!p.landscape} />
        </div>
        <div style={{ padding: "4mm 14mm 8mm", flex: "none" }}>
          {line && <p className="font-display" style={{ fontSize: "20pt", lineHeight: 1.05, color: INK }}>{line}</p>}
          <p className="cap">{formatDate(p.item.date)} · {p.item.author}</p>
        </div>
      </section>
    );
  }
  if (page.kind === "duo" || page.kind === "trio" || page.kind === "grid") {
    const line = captionLine(page.photos);
    return (
      <section className="page">
        <div className={gridFor(page.photos)}>{page.photos.map((x) => <Photo key={x.id} p={x} />)}</div>
        <p className="cap">{line ? `${line} · ` : ""}{dateRange(page.photos)}</p>
      </section>
    );
  }
  if (page.kind === "story") {
    return (
      <section className="page">
        <div className={gridFor(page.photos)}>{page.photos.map((x) => <Photo key={x.id} p={x} />)}</div>
        <Words item={page.item} />
      </section>
    );
  }
  if (page.kind === "note") {
    const long = (page.item.description?.length ?? 0) > 500;
    return (
      <section className="page" style={{ justifyContent: "center" }}>
        <p className="font-hand" style={{ fontSize: long ? "15pt" : "21pt", lineHeight: 1.35, color: INK, whiteSpace: "pre-line" }}>
          {page.item.description?.slice(0, 1400) ?? page.item.title}
        </p>
        <p style={{ marginTop: "6mm", fontSize: "10pt", color: SOFT }}>
          {page.item.title && page.item.description ? `${page.item.title} · ` : ""}{formatDate(page.item.date)} · {page.item.author}
        </p>
      </section>
    );
  }
  const isAudio = page.item.media.some((m) => m.type === "audio");
  return (
    <section className="page">
      <div style={{ flex: 1, display: "grid", gridTemplateColumns: page.photo ? "1.3fr 1fr" : "1fr", gap: "6mm", alignItems: "center", minHeight: 0 }}>
        {page.photo && (
          <div className="ph" style={{ height: "100%" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={page.photo.url} alt="" loading="lazy" />
          </div>
        )}
        <div style={{ textAlign: "center" }}>
          {qr && <div style={{ width: "55mm", height: "55mm", margin: "0 auto", background: "#fff", padding: "3mm", borderRadius: "4mm" }} dangerouslySetInnerHTML={{ __html: qr }} />}
          <p style={{ marginTop: "4mm", fontSize: "12pt", color: "#8a5a68", fontWeight: 700 }}>{isAudio ? "🎧 Aponte a câmera para ouvir" : "🎬 Aponte a câmera para assistir"}</p>
        </div>
      </div>
      <Words item={page.item} />
    </section>
  );
}
