import type { Metadata } from "next";
import Link from "next/link";
import { loadStory } from "@/features/story/load";
import { periodLabel } from "@/features/story/build";
import { sectionFor } from "@/features/story/texts";
import { listAlbums } from "@/features/albums/queries";
import { planBook } from "@/lib/book-plan";
import { BookPageView, BOOK_CSS, INK } from "@/components/story/book-pages";
import { qrSvg } from "@/lib/qr";
import { publicEnv } from "@/lib/env";
import { PrintButton } from "@/components/tokens/print-button";

export const metadata: Metadata = { title: "Livro" };
export const dynamic = "force-dynamic";
export const maxDuration = 120;


/** Livro diagramado automaticamente (21×21 cm): fotos variadas por página, sem repetidas. Salvar em PDF pela impressão. */
export default async function BookPage({ params }: { params: Promise<{ periodo: string }> }) {
  const { periodo } = await params;
  const { story, texts, working, rationale, totalAll, viewer, cleaned } = await loadStory(periodo, "book");
  const plan = planBook(story.chapters, { maxPhotos: 240 });
  const albums = (await listAlbums(viewer.vault.id).catch(() => [])).filter((a) => a.count > 0);
  const site = publicEnv.siteUrl();
  const qrs = new Map<string, string>();
  for (const c of plan.chapters) for (const p of c.pages) if (p.kind === "qr") qrs.set(p.item.id, await qrSvg(`${site}/memoria/${p.item.id}`));
  const total = story.chapters.reduce((a, c) => a + c.items.length, 0);
  // Capa: a melhor foto do livro
  const cover = plan.chapters.flatMap((c) => c.pages.flatMap((p) => ("photos" in p ? p.photos : p.kind === "qr" && p.photo ? [p.photo] : []))).sort((a, b) => b.quality - a.quality)[0]?.url ?? story.cover;
  const title = story.album ? story.album.name : story.subject;
  const subtitle = story.album ? story.subject : periodLabel(story.period);

  return (
    <div className="book-root">
      <style>{BOOK_CSS}</style>

      <div className="no-print mx-auto mb-6 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4">
        <div>
          <p className="font-display text-4xl text-rose-deep">{story.album ? `Livro do álbum “${story.album.name}”` : `O livro de ${story.subject}`}</p>
          <p className="text-sm text-taupe">
            {plan.photos} fotos em {plan.pages + 4} páginas · {total} {total === totalAll ? "memórias" : `de ${totalAll} memórias`} · {plan.chapters.length} capítulos
            {cleaned.duplicates + plan.duplicates > 0 && ` · ${cleaned.duplicates + plan.duplicates} fotos repetidas ficaram de fora`}
            {cleaned.dropped + plan.dropped > 0 && ` · ${cleaned.dropped + plan.dropped} prints/fotos ruins também`}
            {working && " · a família de IAs está escolhendo e escrevendo agora — atualize em 1 ou 2 minutos"}
          </p>
          {rationale && <p className="mt-1 max-w-xl text-xs text-taupe">{rationale}</p>}
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm">
            {[...story.years, "tudo"].map((y) => (
              <Link key={y} href={`/livro/${y}`} className={y === periodo ? "font-bold text-rose-deep" : "text-taupe underline underline-offset-4"}>{y}</Link>
            ))}
            {albums.map((a) => (
              <Link key={a.id} href={`/livro/a-${a.id}`} className={`a-${a.id}` === periodo ? "font-bold text-rose-deep" : "text-taupe underline underline-offset-4"}>{a.emoji} {a.name}</Link>
            ))}
            <Link href={`/filme/${periodo}`} className="text-rose-deep underline underline-offset-4">🎬 ver o filme</Link>
            {viewer.isAdmin && <Link href="/admin/historia" className="text-rose-deep underline underline-offset-4">✨ melhorar o livro</Link>}
          </p>
        </div>
        <PrintButton />
      </div>

      {total === 0 ? (
        <div className="page items-center justify-center text-center">
          <p className="font-display text-6xl text-rose-deep">Ainda não há memórias aprovadas aqui.</p>
        </div>
      ) : (
        <>
          {/* Capa */}
          <section className="page" style={{ background: "#f6d3da", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
            {cover && (
              <div style={{ width: "120mm", height: "120mm", borderRadius: "60mm", overflow: "hidden", border: "4mm solid #fffaf7", marginBottom: "6mm", flex: "none" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={cover} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </div>
            )}
            <h1 className="font-display" style={{ fontSize: title.length > 18 ? "42pt" : "60pt", color: "#b85a72", lineHeight: 0.95 }}>{title}</h1>
            <p style={{ fontSize: "14pt", color: "#8a5a68", fontWeight: 700 }}>{subtitle}</p>
            <p className="foot" style={{ color: "#a86a7c" }}>guardei pra você ♡</p>
          </section>

          {/* Abertura */}
          <section className="page" style={{ justifyContent: "center" }}>
            <p className="font-hand" style={{ fontSize: "20pt", lineHeight: 1.35, color: INK, whiteSpace: "pre-line" }}>{texts.abertura}</p>
          </section>

          {plan.chapters.map((c, ci) => {
            const chapter = story.chapters.find((x) => x.key === c.key);
            return (
              <div key={c.key}>
                <section className="page" style={{ justifyContent: "center", background: "#fbe8ec" }}>
                  <p style={{ fontSize: "11pt", letterSpacing: "3pt", textTransform: "uppercase", color: "#a86a7c", fontWeight: 800 }}>capítulo {ci + 1}</p>
                  <h2 className="font-display" style={{ fontSize: "46pt", color: "#b85a72", lineHeight: 1 }}>{c.label}</h2>
                  <p style={{ marginTop: "6mm", fontSize: "12.5pt", lineHeight: 1.6, color: INK, whiteSpace: "pre-line" }}>{chapter ? texts[sectionFor(chapter)] : ""}</p>
                  <p className="foot">{c.photoCount} fotos</p>
                </section>
                {c.pages.map((p, k) => (
                  <BookPageView key={k} page={p} qr={p.kind === "qr" ? qrs.get(p.item.id) : undefined} />
                ))}
              </div>
            );
          })}

          {/* Quem guardou */}
          <section className="page" style={{ justifyContent: "center", textAlign: "center" }}>
            <h2 className="font-display" style={{ fontSize: "40pt", color: "#b85a72" }}>Quem guardou estas memórias</h2>
            <p style={{ marginTop: "6mm", fontSize: "14pt", lineHeight: 1.8, color: INK }}>{story.contributors.join(" · ")}</p>
            <p className="font-hand" style={{ marginTop: "12mm", fontSize: "18pt", lineHeight: 1.4, color: INK, whiteSpace: "pre-line" }}>{texts.fim}</p>
          </section>

          {/* Contracapa */}
          <section className="page" style={{ background: "#d97a92", alignItems: "center", justifyContent: "center", color: "#fffaf7", textAlign: "center" }}>
            <p className="font-display" style={{ fontSize: "44pt" }}>guardei pra você</p>
            <p style={{ fontSize: "11pt" }}>guardeipravoce.com.br</p>
          </section>
        </>
      )}
    </div>
  );
}

