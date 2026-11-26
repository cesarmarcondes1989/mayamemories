// Temas da festa/viagem: cores (as mesmas paletas dos baús), um tema
// decorativo e a moldura das fotos. Puro (sem servidor): serve ao canvas,
// às páginas e ao formulário do anfitrião.

export const PALETTES = {
  rosa: { label: "Rosa", cream: "#fdf3f4", paper: "#fffaf7", rose: "#f6d3da", deep: "#d97a92", soft: "#fbe8ec", ink: "#4a3b40", taupe: "#8a7178", line: "#f1dfe3" },
  azul: { label: "Azul", cream: "#f1f6fb", paper: "#fafcff", rose: "#c9ddf0", deep: "#4f86b8", soft: "#e3eef8", ink: "#33404c", taupe: "#6f7d8a", line: "#dce7f1" },
  salvia: { label: "Verde sálvia", cream: "#f4f6f0", paper: "#fbfcf8", rose: "#cfdac6", deep: "#6f8a63", soft: "#e8eee2", ink: "#3a4136", taupe: "#747c6d", line: "#e1e7da" },
  marronzinho: { label: "Marrom", cream: "#f8f2ec", paper: "#fdf9f5", rose: "#e6cdb6", deep: "#a8683f", soft: "#f3e6da", ink: "#45362c", taupe: "#85705f", line: "#ecdfd3" },
  lavanda: { label: "Lavanda", cream: "#f6f3fb", paper: "#fcfaff", rose: "#dccff0", deep: "#8a6cc1", soft: "#eee7f8", ink: "#3f3850", taupe: "#7c7290", line: "#e7e0f2" },
  vermelho: { label: "Vermelho", cream: "#fcf3f2", paper: "#fffafa", rose: "#f2c4c2", deep: "#c1403f", soft: "#fae4e3", ink: "#4a3332", taupe: "#8a6c6b", line: "#f1dedd" },
  amarelo: { label: "Amarelo", cream: "#fcf8ec", paper: "#fffdf6", rose: "#f2e0a6", deep: "#b8892a", soft: "#f8efcf", ink: "#4a4130", taupe: "#85795f", line: "#efe6cc" },
  noite: { label: "Noite e dourado", cream: "#1f2738", paper: "#283146", rose: "#4a5570", deep: "#d8b46a", soft: "#323c55", ink: "#f2ede3", taupe: "#b9b2a5", line: "#3a4560" },
} as const;
export type PaletteKey = keyof typeof PALETTES;
export type Palette = (typeof PALETTES)[PaletteKey];

export const MOTIFS = {
  confete: { label: "Confete", emoji: "🎊" },
  baloes: { label: "Balões", emoji: "🎈" },
  floral: { label: "Floral", emoji: "🌸" },
  estrelas: { label: "Estrelas", emoji: "✨" },
  elegante: { label: "Elegante", emoji: "🥂" },
  praia: { label: "Praia", emoji: "🌊" },
  montanha: { label: "Montanha e estrada", emoji: "⛰️" },
  nenhum: { label: "Sem decoração", emoji: "·" },
} as const;
export type MotifKey = keyof typeof MOTIFS;

export const FRAMES = {
  polaroid: { label: "Polaroid", hint: "Borda branca com o texto escrito à mão" },
  confete: { label: "Festa", hint: "Cores da festa com confete" },
  floral: { label: "Floral", hint: "Flores nos cantos e fita com o texto" },
  postal: { label: "Cartão-postal", hint: "Selo, carimbo com a data — ótimo para viagem" },
  cinema: { label: "Cinema", hint: "Filme fotográfico com furinhos" },
  minimal: { label: "Simples", hint: "Borda fina e legenda discreta" },
  nenhum: { label: "Sem moldura", hint: "A foto como veio" },
} as const;
export type FrameKey = keyof typeof FRAMES;

export const EVENT_KINDS = {
  party: { label: "Festa", emoji: "🎉", motif: "confete", frame: "confete", palette: "rosa" },
  birthday: { label: "Aniversário", emoji: "🎂", motif: "baloes", frame: "polaroid", palette: "amarelo" },
  wedding: { label: "Casamento", emoji: "💍", motif: "elegante", frame: "floral", palette: "noite" },
  trip: { label: "Viagem", emoji: "✈️", motif: "montanha", frame: "postal", palette: "azul" },
  other: { label: "Outro momento", emoji: "♡", motif: "estrelas", frame: "minimal", palette: "lavanda" },
  album: { label: "Álbum", emoji: "📒", motif: "estrelas", frame: "minimal", palette: "lavanda" },
} as const;
/** Tipos que recebem convidados (o álbum é só para organizar). */
export const GUEST_EVENT_KINDS = (Object.keys(EVENT_KINDS) as Array<keyof typeof EVENT_KINDS>).filter((k) => k !== "album");
export type EventKind = keyof typeof EVENT_KINDS;

export type EventLook = {
  kind: EventKind;
  name: string;
  palette: PaletteKey;
  motif: MotifKey;
  frame: FrameKey;
  frameText: string;
  date: string | null; // YYYY-MM-DD
};

export const isKey = <T extends object>(obj: T, k: unknown): k is keyof T => typeof k === "string" && k in obj;

/** Variáveis CSS para pintar uma área com as cores do evento (sobrepõe o tema do baú). */
export function paletteStyle(key: PaletteKey): React.CSSProperties {
  const p = PALETTES[key] ?? PALETTES.rosa;
  return {
    "--cream": p.cream, "--warm-white": p.paper, "--rose": p.rose, "--rose-deep": p.deep,
    "--rose-soft": p.soft, "--ink": p.ink, "--taupe": p.taupe, "--line": p.line,
    background: p.cream, color: p.ink,
  } as React.CSSProperties;
}

export function formatEventDate(iso: string | null): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

/** Linha da moldura: o texto do anfitrião, ou o nome do evento. */
export function frameLine(look: Pick<EventLook, "frameText" | "name">): string {
  return (look.frameText || look.name).trim();
}
