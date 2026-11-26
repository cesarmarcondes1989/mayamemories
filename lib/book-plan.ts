// Diagramação automática do livro (função pura, testável):
// 1. tira fotos repetidas (assinatura visual parecida) e as ruins;
// 2. limita a quantidade sem esvaziar nenhum capítulo;
// 3. monta as páginas: foto inteira, dupla, trio, mosaico de 4, página de
//    história (memória com texto), carta e QR de áudio/vídeo.

export type PhotoAnalysis = {
  phash: string | null;
  width: number | null;
  height: number | null;
  sharpness: number | null;
  brightness: number | null;
  caption: string | null;
  score: number | null;
  category: string | null;
  bad: boolean;
};

export type PlanMedia = { id: string; type: string; url: string; analysis?: PhotoAnalysis | null };
export type PlanItem = {
  id: string;
  title: string | null;
  description: string | null;
  type: string;
  date: string;
  author: string;
  highlight: boolean;
  media: PlanMedia[];
  comments: Array<{ author: string; body: string }>;
};
export type PlanChapter = { key: string; label: string; items: PlanItem[] };

export type PlanPhoto = { id: string; url: string; item: PlanItem; quality: number; caption: string | null; landscape: boolean };
export type Page =
  | { kind: "hero"; photos: [PlanPhoto] }
  | { kind: "duo"; photos: [PlanPhoto, PlanPhoto] }
  | { kind: "trio"; photos: [PlanPhoto, PlanPhoto, PlanPhoto] }
  | { kind: "grid"; photos: [PlanPhoto, PlanPhoto, PlanPhoto, PlanPhoto] }
  | { kind: "story"; item: PlanItem; photos: PlanPhoto[] }
  | { kind: "note"; item: PlanItem }
  | { kind: "qr"; item: PlanItem; photo: PlanPhoto | null };
export type PlannedChapter = { key: string; label: string; pages: Page[]; photoCount: number };
export type BookPlan = { chapters: PlannedChapter[]; photos: number; duplicates: number; dropped: number; pages: number };

const BAD_KINDS = new Set(["print", "documento", "meme"]);
const hasWords = (i: PlanItem) => Boolean((i.description && i.description.trim().length >= 25) || i.type === "letter" || i.type === "text");
const isAV = (i: PlanItem) => i.media.some((m) => m.type === "audio" || m.type === "video");

export function hamming(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < a.length; i += 2) {
    let x = parseInt(a.slice(i, i + 2), 16) ^ parseInt(b.slice(i, i + 2), 16);
    while (x) {
      d += x & 1;
      x >>= 1;
    }
  }
  return d;
}

/** Nota de 0 a 10: da IA quando houver; senão, pelas medidas da foto. */
export function photoQuality(a: PhotoAnalysis | null | undefined, item: PlanItem): number {
  let q: number;
  if (a?.score != null) q = a.score;
  else {
    q = 5;
    if (a?.sharpness != null && a.sharpness < 30) q -= 3;
    if (a?.brightness != null && (a.brightness < 35 || a.brightness > 245)) q -= 2;
    if (a?.width && a?.height && Math.max(a.width, a.height) < 800) q -= 1;
  }
  if (a?.bad) q -= 2;
  if (a?.category && BAD_KINDS.has(a.category)) q -= 4;
  if (item.highlight) q += 2;
  if (item.title || item.description) q += 1;
  if (item.comments.length) q += Math.min(1.5, item.comments.length * 0.5);
  return Math.max(0, Math.min(12, q));
}

const DUP_BITS = 8;

/** Remove repetidas (fica a melhor) e as ruins sem texto da família. Mantém a ordem. */
export function cleanPhotos(photos: PlanPhoto[], analysisOf: (id: string) => PhotoAnalysis | null | undefined) {
  const kept: PlanPhoto[] = [];
  const hashes: string[] = [];
  let duplicates = 0;
  let dropped = 0;
  const keep = new Set<string>();
  for (const p of [...photos].sort((a, b) => b.quality - a.quality)) {
    const a = analysisOf(p.id);
    const intended = Boolean(p.item.title || p.item.description || p.item.highlight);
    if (!intended && (a?.bad || (a?.category && BAD_KINDS.has(a.category)) || p.quality < 2)) {
      dropped++;
      continue;
    }
    const flat = a?.sharpness != null && a.sharpness < 5;
    if (a?.phash && !flat && hashes.some((h) => hamming(h, a.phash!) <= DUP_BITS)) {
      duplicates++;
      continue;
    }
    if (a?.phash && !flat) hashes.push(a.phash);
    keep.add(p.id);
  }
  for (const p of photos) if (keep.has(p.id)) kept.push(p);
  return { kept, duplicates, dropped };
}

/** Distribui o limite de fotos entre os capítulos (todo capítulo fica com pelo menos algumas). */
export function capPhotos(perChapter: PlanPhoto[][], max: number): PlanPhoto[][] {
  const total = perChapter.reduce((a, c) => a + c.length, 0);
  if (total <= max) return perChapter;
  const floor = Math.min(3, Math.floor(max / Math.max(1, perChapter.length)));
  const chosen = perChapter.map((c) => new Set([...c].sort((a, b) => b.quality - a.quality).slice(0, floor).map((p) => p.id)));
  let left = max - chosen.reduce((a, s) => a + s.size, 0);
  const rest = perChapter
    .flatMap((c, ci) => c.filter((p) => !chosen[ci].has(p.id)).map((p) => ({ p, ci })))
    .sort((a, b) => b.p.quality - a.p.quality);
  for (const { p, ci } of rest) {
    if (left <= 0) break;
    chosen[ci].add(p.id);
    left--;
  }
  return perChapter.map((c, ci) => c.filter((p) => chosen[ci].has(p.id)));
}

/** Agrupa fotos soltas em páginas variadas; foto excelente ganha página inteira. */
export function layoutRun(photos: PlanPhoto[]): Page[] {
  const pages: Page[] = [];
  const pattern = [4, 2, 3, 4, 3, 2];
  let k = 0;
  let i = 0;
  while (i < photos.length) {
    const p = photos[i];
    if (p.quality >= 8.5 || photos.length - i === 1) {
      pages.push({ kind: "hero", photos: [p] });
      i++;
      continue;
    }
    let size = Math.min(pattern[k++ % pattern.length], photos.length - i);
    // não deixa uma foto sozinha sobrando no fim
    if (photos.length - i - size === 1 && size > 2) size--;
    const group = photos.slice(i, i + size);
    // a melhor do grupo pode virar destaque se for muito boa
    const star = group.find((g) => g.quality >= 8.5);
    if (star) {
      const idx = photos.indexOf(star);
      size = Math.max(1, idx - i);
    }
    const g = photos.slice(i, i + size);
    if (g.length === 4) pages.push({ kind: "grid", photos: g as [PlanPhoto, PlanPhoto, PlanPhoto, PlanPhoto] });
    else if (g.length === 3) pages.push({ kind: "trio", photos: g as [PlanPhoto, PlanPhoto, PlanPhoto] });
    else if (g.length === 2) pages.push({ kind: "duo", photos: g as [PlanPhoto, PlanPhoto] });
    else pages.push({ kind: "hero", photos: [g[0]] });
    i += g.length;
  }
  return pages;
}

export function planBook(chapters: PlanChapter[], opts: { maxPhotos?: number } = {}): BookPlan {
  const maxPhotos = opts.maxPhotos ?? 240;
  const analysisById = new Map<string, PhotoAnalysis | null | undefined>();
  const toPhotos = (c: PlanChapter) =>
    c.items.flatMap((item) =>
      item.media
        .filter((m) => m.type === "image")
        .map((m) => {
          analysisById.set(m.id, m.analysis);
          const a = m.analysis;
          return {
            id: m.id,
            url: m.url,
            item,
            quality: photoQuality(a, item),
            caption: a?.caption ?? null,
            landscape: a?.width && a?.height ? a.width >= a.height : true,
          } satisfies PlanPhoto;
        }),
    );
  const all = chapters.map(toPhotos);
  const { kept, duplicates, dropped } = cleanPhotos(all.flat(), (id) => analysisById.get(id));
  const keptIds = new Set(kept.map((p) => p.id));
  const capped = capPhotos(all.map((c) => c.filter((p) => keptIds.has(p.id))), maxPhotos);

  const out: PlannedChapter[] = chapters.map((c, ci) => {
    const photos = capped[ci];
    const byItem = new Map<string, PlanPhoto[]>();
    for (const p of photos) byItem.set(p.item.id, [...(byItem.get(p.item.id) ?? []), p]);
    const pages: Page[] = [];
    let loose: PlanPhoto[] = [];
    const flush = () => {
      pages.push(...layoutRun(loose));
      loose = [];
    };
    for (const item of [...c.items].sort((a, b) => a.date.localeCompare(b.date))) {
      const mine = byItem.get(item.id) ?? [];
      if (isAV(item)) {
        flush();
        pages.push({ kind: "qr", item, photo: mine[0] ?? null });
      } else if (hasWords(item)) {
        flush();
        if (mine.length) pages.push({ kind: "story", item, photos: mine.slice(0, 3) });
        else pages.push({ kind: "note", item });
        if (mine.length > 3) pages.push(...layoutRun(mine.slice(3)));
      } else if (mine.length) {
        loose.push(...mine);
      } else if (!item.media.some((m) => m.type === "image") && (item.title || item.description)) {
        flush();
        pages.push({ kind: "note", item });
      }
    }
    flush();
    return { key: c.key, label: c.label, pages, photoCount: photos.length };
  });
  const chaptersOut = out.filter((c) => c.pages.length);
  return {
    chapters: chaptersOut,
    photos: chaptersOut.reduce((a, c) => a + c.photoCount, 0),
    duplicates,
    dropped,
    pages: chaptersOut.reduce((a, c) => a + c.pages.length + 1, 0),
  };
}
