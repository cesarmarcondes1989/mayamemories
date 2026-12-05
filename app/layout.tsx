import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { HashSessionHandler } from "@/components/auth/hash-session";
import { getViewer } from "@/lib/permissions/viewer";
import { isSupabaseConfigured } from "@/lib/env";
import { DemoBanner } from "@/components/demo/demo-banner";
import { SupportBanner } from "@/components/support/support-banner";
import { pageTitle } from "@/lib/page-title";
import { vaultEventPalette } from "@/features/events/look";

// Títulos: letra desenhada à mão. Texto: sans arredondada. Cartas: manuscrita.
// Arquivos da Google Fonts (licença OFL) hospedados no projeto: o build não
// depende do Google responder (ele às vezes devolve endereços que o Next não lê).
const display = localFont({
  src: [
    { path: "./fonts/amatic-400-latin.woff2", weight: "400" },
    { path: "./fonts/amatic-700-latin.woff2", weight: "700" },
  ],
  variable: "--font-display",
  display: "swap",
});
const body = localFont({ src: "./fonts/nunito-200-1000-latin.woff2", weight: "200 1000", variable: "--font-body", display: "swap" });
const hand = localFont({ src: "./fonts/caveat-400-700-latin.woff2", weight: "400 700", variable: "--font-hand", display: "swap" });

/**
 * Título da aba: "<nome da criança ou do evento> · Guardei pra você" em todas
 * as páginas do baú. Páginas de evento/QR/livro definem o próprio nome.
 */
export async function generateMetadata(): Promise<Metadata> {
  const viewer = isSupabaseConfigured() ? await getViewer().catch(() => null) : null;
  const name = viewer?.vault?.subject_name?.trim() || viewer?.vault?.title?.trim();
  const title = pageTitle(name);
  return { ...BASE_METADATA, title: { default: title, template: title } };
}

const BASE_METADATA: Metadata = {
  description: "Guardei pra você: o baú da família para a criança abrir quando crescer.",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  icons: { icon: "/icon.svg" },
  referrer: "no-referrer",
};

export const viewport: Viewport = {
  themeColor: "#fdf3f4",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Tema do baú em uso (rosa, azul, sálvia…). Sem baú: rosa.
  const viewer = isSupabaseConfigured() ? await getViewer().catch(() => null) : null;
  // Baú de festa: o site fica nas cores escolhidas para a festa
  const eventTheme = viewer?.vault?.kind === "event" ? await vaultEventPalette(viewer.vault.id).catch(() => null) : null;
  return (
    <html lang="pt-BR" data-theme={eventTheme ?? viewer?.vault?.theme ?? "rosa"} className={`${display.variable} ${body.variable} ${hand.variable}`}>
      <body className="text-ink antialiased">
        <HashSessionHandler />
        {viewer?.support && <SupportBanner expiresAt={viewer.support.expiresAt} reason={viewer.support.reason} />}
        {viewer?.isDemo && <DemoBanner />}
        {children}
      </body>
    </html>
  );
}
