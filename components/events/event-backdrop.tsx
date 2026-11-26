import type { MotifKey } from "@/lib/event-theme";

// Decoração de fundo das páginas da festa/viagem, conforme o tema escolhido.
// SVG puro nas cores do evento (variáveis --rose-deep, --rose...). Não captura cliques.

const SPOTS = [
  [6, 8], [88, 6], [18, 30], [94, 34], [4, 58], [82, 62], [12, 86], [92, 88], [48, 4], [60, 94], [30, 70], [70, 22],
] as const;

function Shape({ motif, i }: { motif: MotifKey; i: number }) {
  const deep = "var(--rose-deep)";
  const rose = "var(--rose)";
  const c = i % 2 ? deep : rose;
  switch (motif) {
    case "confete":
      return i % 3 ? <rect x="-6" y="-3" width="16" height="6" rx="2" fill={c} transform={`rotate(${i * 37})`} /> : <circle r="5" fill={c} />;
    case "baloes":
      return (
        <g>
          <ellipse rx="14" ry="17" fill={c} />
          <path d="M0 17 q-4 12 2 26" stroke="var(--taupe)" strokeWidth="1" fill="none" />
        </g>
      );
    case "floral":
      return (
        <g transform={`rotate(${i * 23})`}>
          {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cy="-8" rx="5" ry="8" fill={c} transform={`rotate(${a})`} />)}
          <circle r="4" fill="#f5c542" />
        </g>
      );
    case "estrelas":
    case "elegante":
      return <path d="M0 -10 L2.5 -2.5 L10 0 L2.5 2.5 L0 10 L-2.5 2.5 L-10 0 L-2.5 -2.5 Z" fill={motif === "elegante" ? "#d8b46a" : c} />;
    default:
      return null;
  }
}

export function EventBackdrop({ motif }: { motif: MotifKey }) {
  if (motif === "nenhum") return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      {(motif === "praia" || motif === "montanha") ? (
        <svg className="absolute inset-x-0 bottom-0 h-40 w-full opacity-30" viewBox="0 0 400 100" preserveAspectRatio="none">
          {motif === "praia" ? (
            <>
              <path d="M0 60 Q50 40 100 60 T200 60 T300 60 T400 60 V100 H0Z" fill="var(--rose)" />
              <path d="M0 75 Q50 55 100 75 T200 75 T300 75 T400 75 V100 H0Z" fill="var(--rose-deep)" />
              <circle cx="340" cy="20" r="14" fill="#f5c542" />
            </>
          ) : (
            <>
              <path d="M0 100 L70 35 L120 70 L190 15 L270 80 L330 40 L400 90 V100Z" fill="var(--rose)" />
              <path d="M0 100 L90 60 L150 85 L230 45 L310 90 L400 70 V100Z" fill="var(--rose-deep)" />
            </>
          )}
        </svg>
      ) : (
        SPOTS.map(([x, y], i) => (
          <svg key={i} className="absolute size-10 opacity-40" style={{ left: `${x}%`, top: `${y}%` }} viewBox="-24 -24 48 48">
            <Shape motif={motif} i={i} />
          </svg>
        ))
      )}
    </div>
  );
}
