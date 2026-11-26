// Molduras das fotos da festa/viagem, desenhadas no canvas (4:5, bom para o
// Instagram). A mesma função serve à prévia do anfitrião, ao álbum, ao telão e
// ao "salvar no celular". Nada vai para o servidor: a foto guardada é a original.

import { PALETTES, formatEventDate, frameLine, type EventLook } from "./event-theme";

export const FRAME_W = 1080;
export const FRAME_H = 1350;

export type FrameFonts = { display: string; body: string; hand: string };
type Img = CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; videoWidth?: number; videoHeight?: number; width?: number; height?: number };

export function readFonts(): FrameFonts {
  if (typeof document === "undefined") return { display: "cursive", body: "sans-serif", hand: "cursive" };
  const css = getComputedStyle(document.documentElement);
  return {
    display: css.getPropertyValue("--font-display").trim() || "cursive",
    body: css.getPropertyValue("--font-body").trim() || "sans-serif",
    hand: css.getPropertyValue("--font-hand").trim() || "cursive",
  };
}

/** Garante as fontes carregadas antes de desenhar (senão o canvas usa a padrão). */
export async function loadFrameFonts(f: FrameFonts) {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.all([`700 80px ${f.display}`, `600 60px ${f.hand}`, `700 40px ${f.body}`].map((s) => document.fonts.load(s).catch(() => [])));
}

const size = (img: Img) => ({
  w: img.naturalWidth || img.videoWidth || (img.width as number) || 1,
  h: img.naturalHeight || img.videoHeight || (img.height as number) || 1,
});

function rand(seed: number) {
  let s = seed || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
const hash = (t: string) => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 7);

function cover(ctx: CanvasRenderingContext2D, img: Img, x: number, y: number, w: number, h: number) {
  const s = size(img);
  const r = Math.max(w / s.w, h / s.h);
  const dw = s.w * r, dh = s.h * r;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function photo(ctx: CanvasRenderingContext2D, img: Img | null, x: number, y: number, w: number, h: number, radius: number, empty: string, ink: string) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();
  if (img) cover(ctx, img, x, y, w, h);
  else {
    ctx.fillStyle = empty;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.5;
    ctx.font = "600 44px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("sua foto aqui", x + w / 2, y + h / 2);
  }
  ctx.restore();
}

/** Diminui a fonte até o texto caber na largura. */
function fit(ctx: CanvasRenderingContext2D, text: string, weight: string, family: string, max: number, maxW: number) {
  let s = max;
  for (; s > 20; s -= 4) {
    ctx.font = `${weight} ${s}px ${family}`;
    if (ctx.measureText(text).width <= maxW) break;
  }
  return s;
}

function heart(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.save();
  ctx.translate(cx - s / 2, cy - s / 2);
  ctx.scale(s / 48, s / 48);
  ctx.fill(new Path2D("M24 40C14 33 5 26 4.5 16.5 4.2 10 8.8 5 14.6 5c4.3 0 7.4 2.6 9.4 6.2C26 7.6 29.1 5 33.4 5 39.2 5 43.8 10 43.5 16.5 43 26 34 33 24 40Z"));
  ctx.restore();
}

function flower(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, petal: string, center: string, rot: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.fillStyle = petal;
  for (let i = 0; i < 5; i++) {
    ctx.rotate((Math.PI * 2) / 5);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.62, r * 0.42, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = center;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function leaf(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, rot: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -len * 0.32, len, 0);
  ctx.quadraticCurveTo(len * 0.5, len * 0.32, 0, 0);
  ctx.fill();
  ctx.restore();
}

/** Desenha a foto já emoldurada no canvas inteiro (FRAME_W × FRAME_H). */
export function drawFramed(ctx: CanvasRenderingContext2D, img: Img | null, look: EventLook, f: FrameFonts) {
  const W = FRAME_W, H = FRAME_H;
  const p = PALETTES[look.palette] ?? PALETTES.rosa;
  const line = frameLine(look);
  const date = formatEventDate(look.date);
  const r = rand(hash(line + look.frame));
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  switch (look.frame) {
    case "polaroid": {
      ctx.fillStyle = p.soft;
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(-0.012);
      ctx.shadowColor = "rgba(0,0,0,.18)";
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 14;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-W / 2 + 60, -H / 2 + 60, W - 120, H - 120);
      ctx.restore();
      photo(ctx, img, 110, 110, W - 220, W - 220, 4, p.rose, p.ink);
      ctx.fillStyle = "#3a3236";
      const s = fit(ctx, line, "600", f.hand, 96, W - 260);
      ctx.font = `600 ${s}px ${f.hand}`;
      ctx.fillText(line, W / 2, W + 40 + (date ? 0 : 30));
      if (date) {
        ctx.font = `500 46px ${f.hand}`;
        ctx.fillStyle = p.deep;
        ctx.fillText(date, W / 2, W + 120);
      }
      break;
    }
    case "confete": {
      ctx.fillStyle = p.deep;
      ctx.fillRect(0, 0, W, H);
      const colors = [p.rose, p.soft, "#ffffff", "#f5c542", p.paper];
      for (let i = 0; i < 140; i++) {
        ctx.save();
        ctx.fillStyle = colors[i % colors.length];
        ctx.globalAlpha = 0.85;
        const x = r() * W, y = r() * H;
        // Fora da faixa do título: o texto fica limpo
        if (y > H - 270 && y < H - 50 && x > W * 0.08 && x < W * 0.92) {
          ctx.restore();
          continue;
        }
        ctx.translate(x, y);
        ctx.rotate(r() * Math.PI);
        if (i % 3 === 0) {
          ctx.beginPath();
          ctx.arc(0, 0, 6 + r() * 8, 0, Math.PI * 2);
          ctx.fill();
        } else ctx.fillRect(-10, -4, 20 + r() * 10, 8);
        ctx.restore();
      }
      ctx.shadowColor = "rgba(0,0,0,.25)";
      ctx.shadowBlur = 30;
      photo(ctx, img, 70, 70, W - 140, H - 360, 40, p.rose, p.ink);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ffffff";
      const s = fit(ctx, line, "700", f.display, 130, W - 140);
      ctx.font = `700 ${s}px ${f.display}`;
      ctx.fillText(line, W / 2, H - 160);
      if (date) {
        ctx.font = `800 40px ${f.body}`;
        ctx.globalAlpha = 0.9;
        ctx.fillText(date, W / 2, H - 92);
      }
      break;
    }
    case "floral": {
      ctx.fillStyle = p.paper;
      ctx.fillRect(0, 0, W, H);
      photo(ctx, img, 90, 90, W - 180, H - 380, 28, p.rose, p.ink);
      const green = "#8fb39b";
      const corners: Array<[number, number, number]> = [[90, 90, 0], [W - 90, 90, Math.PI / 2], [W - 90, H - 290, Math.PI], [90, H - 290, -Math.PI / 2]];
      for (const [cx, cy, rot] of corners) {
        for (let k = 0; k < 5; k++) leaf(ctx, cx, cy, 70 + r() * 40, rot + 0.2 + k * 0.32, green);
        flower(ctx, cx, cy, 58, p.deep, "#f5c542", r());
        flower(ctx, cx + Math.cos(rot) * 70 - Math.sin(rot) * 20, cy + Math.sin(rot) * 70 + Math.cos(rot) * 20, 36, p.rose, p.paper, r());
      }
      // fita com o texto
      const by = H - 200;
      ctx.fillStyle = p.deep;
      ctx.beginPath();
      ctx.moveTo(100, by - 60);
      ctx.lineTo(W - 100, by - 60);
      ctx.lineTo(W - 140, by);
      ctx.lineTo(W - 100, by + 60);
      ctx.lineTo(100, by + 60);
      ctx.lineTo(140, by);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      const s = fit(ctx, line, "700", f.display, 92, W - 320);
      ctx.font = `700 ${s}px ${f.display}`;
      ctx.textBaseline = "middle";
      ctx.fillText(line, W / 2, by + 4);
      ctx.textBaseline = "alphabetic";
      if (date) {
        ctx.fillStyle = p.taupe;
        ctx.font = `700 40px ${f.body}`;
        ctx.fillText(date, W / 2, H - 60);
      }
      break;
    }
    case "postal": {
      ctx.fillStyle = "#fbf6ec";
      ctx.fillRect(0, 0, W, H);
      // borda "par avion"
      const band = 28;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      ctx.rect(band, band, W - band * 2, H - band * 2);
      ctx.clip("evenodd");
      for (let i = -H; i < W + H; i += 60) {
        ctx.fillStyle = (i / 60) % 2 === 0 ? p.deep : "#c1403f";
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 30, 0);
        ctx.lineTo(i + 30 + H, H);
        ctx.lineTo(i + H, H);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      photo(ctx, img, 80, 80, W - 160, H - 400, 10, p.rose, p.ink);
      // selo
      const sx = W - 250, sy = 50, sw = 170, sh = 210;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(sx, sy, sw, sh);
      ctx.fillStyle = "#fbf6ec";
      for (let i = 0; i <= sw; i += 17) {
        ctx.beginPath(); ctx.arc(sx + i, sy, 6, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sx + i, sy + sh, 6, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i <= sh; i += 17) {
        ctx.beginPath(); ctx.arc(sx, sy + i, 6, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sx + sw, sy + i, 6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = p.soft;
      ctx.fillRect(sx + 16, sy + 16, sw - 32, sh - 32);
      ctx.fillStyle = p.deep;
      heart(ctx, sx + sw / 2, sy + sh / 2 - 10, 80);
      ctx.font = `800 22px ${f.body}`;
      ctx.fillText("GUARDEI", sx + sw / 2, sy + sh - 34);
      // carimbo
      ctx.save();
      ctx.translate(sx - 40, sy + sh + 10);
      ctx.rotate(-0.25);
      ctx.strokeStyle = "rgba(60,60,80,.55)";
      ctx.fillStyle = "rgba(60,60,80,.6)";
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 0, 92, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 74, 0, Math.PI * 2); ctx.stroke();
      ctx.font = `800 26px ${f.body}`;
      ctx.fillText(date || "LEMBRANÇA", 0, 10);
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.moveTo(100, -30 + k * 20);
        ctx.bezierCurveTo(150, -50 + k * 20, 190, -10 + k * 20, 240, -30 + k * 20);
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = "#3a3236";
      const s = fit(ctx, line, "600", f.hand, 92, W - 200);
      ctx.font = `600 ${s}px ${f.hand}`;
      ctx.fillText(line, W / 2, H - 200);
      ctx.fillStyle = p.taupe;
      ctx.font = `600 38px ${f.hand}`;
      ctx.fillText("lembrança guardada pra você", W / 2, H - 120);
      break;
    }
    case "cinema": {
      ctx.fillStyle = "#151313";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#f1ece2";
      for (let y = 30; y < H; y += 70) {
        ctx.beginPath(); ctx.roundRect(28, y, 44, 34, 6); ctx.fill();
        ctx.beginPath(); ctx.roundRect(W - 72, y, 44, 34, 6); ctx.fill();
      }
      photo(ctx, img, 110, 110, W - 220, H - 400, 6, "#333", "#eee");
      ctx.fillStyle = "#f1ece2";
      const text = line.toUpperCase();
      const s = fit(ctx, text, "800", f.body, 64, W - 260);
      ctx.font = `800 ${s}px ${f.body}`;
      ctx.fillText(text, W / 2, H - 190);
      ctx.fillStyle = p.deep;
      ctx.font = `700 34px ${f.body}`;
      ctx.fillText(date ? `${date}  ·  ♡` : "♡", W / 2, H - 120);
      break;
    }
    case "minimal": {
      ctx.fillStyle = p.paper;
      ctx.fillRect(0, 0, W, H);
      photo(ctx, img, 60, 60, W - 120, H - 260, 16, p.rose, p.ink);
      ctx.strokeStyle = p.deep;
      ctx.lineWidth = 3;
      ctx.strokeRect(30, 30, W - 60, H - 60);
      ctx.fillStyle = p.ink;
      const s = fit(ctx, line, "700", f.display, 76, W - 200);
      ctx.font = `700 ${s}px ${f.display}`;
      ctx.textAlign = "left";
      ctx.fillText(line, 70, H - 110);
      ctx.textAlign = "right";
      ctx.fillStyle = p.taupe;
      ctx.font = `700 32px ${f.body}`;
      ctx.fillText(date, W - 70, H - 112);
      ctx.textAlign = "center";
      break;
    }
    default: {
      photo(ctx, img, 0, 0, W, H, 0, p.rose, p.ink);
    }
  }
  // assinatura discreta
  if (look.frame !== "nenhum") {
    ctx.globalAlpha = look.frame === "cinema" || look.frame === "confete" ? 0.7 : 0.55;
    ctx.fillStyle = look.frame === "cinema" || look.frame === "confete" ? "#ffffff" : p.taupe;
    ctx.font = `700 26px ${f.display}`;
    ctx.textAlign = "right";
    ctx.fillText("guardei pra você ♡", W - 46, H - 22);
  }
  ctx.restore();
}

/** Gera o arquivo da foto emoldurada (para salvar ou compartilhar). */
export function framedBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", 0.92));
}
