import { EventBackdrop } from "@/components/events/event-backdrop";
import { EVENT_KINDS, formatEventDate, paletteStyle, type EventLook } from "@/lib/event-theme";

/**
 * Topo das páginas da festa/viagem: capa, nome e boas-vindas nas cores e no
 * tema escolhidos pelo anfitrião. O conteúdo (formulário, botões) vem em children.
 */
export function EventShell({
  look,
  cover,
  subtitle,
  welcome,
  eyebrow,
  children,
}: {
  look: EventLook;
  cover: string | null;
  subtitle?: string | null;
  welcome?: string | null;
  eyebrow?: string | null;
  children: React.ReactNode;
}) {
  const kind = EVENT_KINDS[look.kind];
  return (
    <div className="relative isolate -mx-4 -mt-6 min-h-dvh px-4 pt-6 pb-24" style={paletteStyle(look.palette)}>
      <EventBackdrop motif={look.motif} />
      <div className="mx-auto max-w-md text-center">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="" className="mx-auto mb-5 aspect-[4/5] w-56 rotate-[-2deg] rounded-2xl border-8 border-white object-cover shadow-[var(--shadow-soft)]" />
        ) : (
          <p className="text-6xl" aria-hidden="true">{kind.emoji}</p>
        )}
        {eyebrow && <p className="text-sm font-bold tracking-[0.16em] text-taupe uppercase">{eyebrow}</p>}
        <h1 className="mt-1 text-6xl leading-none text-rose-deep">{look.name}</h1>
        {(subtitle || look.date) && (
          <p className="mt-2 text-[15px] font-semibold text-ink/80">
            {[subtitle, formatEventDate(look.date)].filter(Boolean).join(" · ")}
          </p>
        )}
        {welcome && <p className="mx-auto mt-4 max-w-sm font-hand text-2xl leading-snug text-ink/90">{welcome}</p>}
        <div className="mt-7 text-left">{children}</div>
      </div>
    </div>
  );
}
