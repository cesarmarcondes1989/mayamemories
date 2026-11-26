// Ferramentas da importação em lote, todas no aparelho de quem importa:
// abrir .zip em pedaços (sem carregar o arquivo inteiro de uma vez), descobrir
// a data de cada foto e otimizar imagens antes do envio.

import { guessMime } from "@/lib/storage/limits";

export const MEDIA_EXT = /\.(jpe?g|png|webp|heic|heif|gif|mp4|m4v|mov|webm)$/i;
// O .zip é aberto na memória do aparelho: no computador cabe bem mais que no celular
export const ZIP_MAX_BYTES = 2 * 1024 ** 3;
export const ZIP_MAX_BYTES_PHONE = 500 * 1024 ** 2;
export const isPhone = () => typeof navigator !== "undefined" && /iPhone|iPad|Android|Mobile/i.test(navigator.userAgent);
/** Estimativa do tamanho depois de otimizar (fotos do celular ficam ~1–1,5 MB a 2560 px). */
export function estimateOptimized(size: number, type: string): number {
  if (!/^image\/(jpeg|png|webp)$/.test(type) || size < 1.5 * 1024 * 1024) return size;
  return Math.min(size, 1.3 * 1024 * 1024);
}
export const OPTIMIZE_MAX_SIDE = 2560; // imprime bem o livro (21 cm a 300 dpi ≈ 2480 px)

/** Abre um .zip aos poucos e entrega cada foto/vídeo como File. */
export async function readZip(zip: File, onFile: (f: File) => void, onProgress: (fraction: number) => void): Promise<void> {
  const { Unzip, UnzipInflate } = await import("fflate");
  const unzip = new Unzip();
  unzip.register(UnzipInflate);
  let failure: Error | null = null;
  unzip.onfile = (entry) => {
    const name = entry.name.split("/").pop() ?? "";
    if (entry.name.startsWith("__MACOSX") || name.startsWith(".") || !MEDIA_EXT.test(name)) return;
    const chunks: Uint8Array[] = [];
    entry.ondata = (err, chunk, final) => {
      if (err) {
        failure = err;
        return;
      }
      chunks.push(chunk);
      if (final) onFile(new File(chunks as BlobPart[], name, { type: guessMime(name, "") }));
    };
    entry.start();
  };
  const reader = zip.stream().getReader();
  let read = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) {
      unzip.push(new Uint8Array(0), true);
      break;
    }
    unzip.push(value);
    read += value.length;
    onProgress(read / zip.size);
    if (failure) throw failure;
  }
  if (failure) throw failure;
}

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const plausible = (d: Date) => !Number.isNaN(d.getTime()) && d.getFullYear() >= 1950 && d.getTime() <= Date.now() + 86400000;

/** Data do nome do arquivo: IMG_20210303_…, IMG-20210303-WA0001, 2021-03-03 … */
export function dateFromName(name: string): string | null {
  const m = name.match(/(19[5-9]\d|20\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return plausible(d) ? iso(d) : null;
}

/** Quando a foto foi tirada: EXIF > nome do arquivo > data do arquivo (se não for de agora). */
export async function takenDate(file: File, fromZip: boolean): Promise<string | null> {
  if (file.type.startsWith("image/")) {
    try {
      const exifr = (await import("exifr")).default;
      const tags = await exifr.parse(file, ["DateTimeOriginal", "CreateDate"]);
      const d = (tags?.DateTimeOriginal ?? tags?.CreateDate) as Date | undefined;
      if (d instanceof Date && plausible(d)) return iso(d);
    } catch {
      // sem EXIF: segue para os outros jeitos
    }
  }
  const byName = dateFromName(file.name);
  if (byName) return byName;
  // Arquivos tirados de .zip nascem "agora": a data do arquivo não diz nada
  if (!fromZip && file.lastModified && plausible(new Date(file.lastModified)) && Date.now() - file.lastModified > 60000) {
    return iso(new Date(file.lastModified));
  }
  return null;
}

/**
 * Reduz a foto para no máximo 2560 px (JPEG 85%). Mantém a original quando já é
 * pequena, quando o navegador não abre o formato (HEIC fora do Safari) ou
 * quando a versão otimizada não fica menor.
 */
export async function optimizeImage(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file;
  }
  const scale = Math.min(1, OPTIMIZE_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size < 1.5 * 1024 * 1024) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
  if (!blob || blob.size >= file.size) return file;
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg", lastModified: file.lastModified });
}

export function formatDuration(seconds: number): string {
  if (seconds < 90) return "menos de 2 minutos";
  const min = Math.round(seconds / 60);
  if (min < 90) return `cerca de ${min} minutos`;
  return `cerca de ${Math.round((min / 60) * 10) / 10} horas`;
}
