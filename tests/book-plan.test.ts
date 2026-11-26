import { describe, expect, it } from "vitest";
import { capPhotos, hamming, layoutRun, planBook, type PhotoAnalysis, type PlanChapter, type PlanItem, type PlanPhoto } from "@/lib/book-plan";

const A = (o: Partial<PhotoAnalysis> = {}): PhotoAnalysis => ({ phash: null, width: 4000, height: 3000, sharpness: 500, brightness: 120, caption: null, score: null, category: null, bad: false, ...o });
let n = 0;
const item = (o: Partial<PlanItem> & { photos?: Array<Partial<PhotoAnalysis>> } = {}): PlanItem => {
  const id = `m${n++}`;
  return {
    id, title: null, description: null, type: "photo", date: "2021-03-03", author: "Mãe", highlight: false, comments: [],
    media: (o.photos ?? [{}]).map((a, k) => ({ id: `${id}-${k}`, type: "image", url: `u/${id}-${k}`, analysis: A(a) })),
    ...o,
  };
};
// Assinaturas bem diferentes entre si (gerador pseudoaleatório determinístico)
const hash = (seed: number) => {
  let x = (seed * 2654435761 + 12345) >>> 0;
  let out = "";
  for (let k = 0; k < 16; k++) {
    x = (Math.imul(x ^ (x >>> 15), 2246822507) + k) >>> 0;
    out += (x & 15).toString(16);
  }
  return out;
};

describe("livro: diagramação", () => {
  it("conta bits diferentes", () => {
    expect(hamming("12e98d8dcd4d8d32", "12e98d8d0d4d4c30")).toBe(6);
    expect(hamming("0000000000000000", "ffffffffffffffff")).toBe(64);
  });

  it("tira repetidas e fica com a melhor", () => {
    const items = [
      item({ photos: [{ phash: "12e98d8dcd4d8d32", score: 6 }] }),
      item({ photos: [{ phash: "12e98d8d0d4d4c30", score: 9 }] }), // quase igual, melhor
      item({ photos: [{ phash: "f0f0f0f00f0f0f0f", score: 7 }] }),
    ];
    const plan = planBook([{ key: "2021-03", label: "março", items }]);
    expect(plan.duplicates).toBe(1);
    const ids = plan.chapters[0].pages.flatMap((p) => ("photos" in p ? p.photos.map((x) => x.id) : []));
    expect(ids).toContain(items[1].media[0].id);
    expect(ids).not.toContain(items[0].media[0].id);
  });

  it("deixa de fora print de tela e foto ruim, a menos que a família tenha escrito sobre ela", () => {
    const items = [
      item({ photos: [{ category: "print", phash: hash(1) }] }),
      item({ photos: [{ bad: true, phash: hash(2) }] }),
      item({ photos: [{ category: "documento", phash: hash(3) }], title: "Certidão de nascimento" }),
      item({ photos: [{ phash: "ffff0000ffff0000" }] }),
    ];
    const plan = planBook([{ key: "k", label: "l", items }]);
    expect(plan.dropped).toBe(2);
    expect(plan.photos).toBe(2);
  });

  it("usa TODAS as fotos de um álbum, não só a primeira", () => {
    const album = item({ type: "album", photos: Array.from({ length: 7 }, (_, k) => ({ phash: hash(100 + k) })) });
    const plan = planBook([{ key: "k", label: "l", items: [album] }]);
    expect(plan.photos).toBe(7);
  });

  it("memória com texto vira página de história; áudio vira QR", () => {
    const story = item({ description: "Foi o dia em que você deu os primeiros passos na sala da vó." });
    const audio: PlanItem = { ...item(), media: [{ id: "x", type: "audio", url: "a" }] };
    const plan = planBook([{ key: "k", label: "l", items: [story, audio] }]);
    expect(plan.chapters[0].pages.map((p) => p.kind)).toEqual(["story", "qr"]);
  });

  it("varia as páginas e nunca deixa uma foto órfã no meio", () => {
    const photos: PlanPhoto[] = Array.from({ length: 11 }, (_, k) => ({ id: `p${k}`, url: "", item: item(), quality: 5, caption: null, landscape: true }));
    const pages = layoutRun(photos);
    expect(pages.reduce((a, p) => a + ("photos" in p ? p.photos.length : 0), 0)).toBe(11);
    expect(new Set(pages.map((p) => p.kind)).size).toBeGreaterThan(1);
  });

  it("limita o total sem esvaziar capítulos", () => {
    const mk = (q: number, k: string): PlanPhoto => ({ id: k, url: "", item: item(), quality: q, caption: null, landscape: true });
    const out = capPhotos([Array.from({ length: 50 }, (_, k) => mk(9, `a${k}`)), [mk(2, "b1"), mk(3, "b2")]], 20);
    expect(out[0].length + out[1].length).toBe(20);
    expect(out[1].length).toBe(2);
  });

  it("capítulo de 300 fotos importadas vira um livro de verdade", () => {
    const items = Array.from({ length: 300 }, (_, k) => item({ photos: [{ phash: hash(1000 + k), score: (k % 10) }] }));
    const plan = planBook([{ key: "k", label: "l", items } as PlanChapter], { maxPhotos: 160 });
    expect(plan.photos).toBeLessThanOrEqual(160);
    expect(plan.photos).toBeGreaterThan(100);
    expect(plan.pages).toBeLessThan(plan.photos);
  });
});
