// Menu do painel de administração, pensado por TAREFA (o que a pessoa quer
// fazer), não por tabela do banco. Seis itens sempre à vista; o resto em dois
// grupos recolhidos.

export type NavItem = { href: string; label: string; icon: string; badge?: number; hint?: string };
export type NavSection = { title: string | null; items: NavItem[]; collapsible?: boolean };

export function adminSections(opts: { kind: "child" | "event"; pending: number }): NavSection[] {
  const isEvent = opts.kind === "event";
  const main: NavItem[] = [
    { href: "/admin", label: "Início", icon: "🏠" },
    { href: "/admin/aprovacao", label: "Aprovar envios", icon: "✅", badge: opts.pending },
    { href: "/admin/qr", label: isEvent ? "QR code da festa" : "QR codes e ursinhos", icon: "📱" },
    { href: "/admin/memorias", label: "Fotos e memórias", icon: "📸" },
    { href: "/admin/pessoas", label: isEvent ? "Convidados e família" : "Pessoas", icon: "👨‍👩‍👧" },
    { href: "/admin/historia", label: "Livro e filme", icon: "📖" },
  ];
  // Baú de festa: o QR é a primeira coisa que a pessoa procura
  if (isEvent) main.splice(1, 0, main.splice(2, 1)[0]);
  return [
    { title: null, items: main },
    {
      title: "Organizar",
      collapsible: true,
      items: [
        { href: "/admin/importar", label: "Importar muitas fotos", icon: "🗂️" },
        { href: "/admin/eventos", label: isEvent ? "Festa, álbuns e telão" : "Festas e álbuns", icon: "🎉" },
        { href: "/admin/convites", label: "Convites por link", icon: "✉️" },
        { href: "/admin/capsulas", label: "Cápsulas do tempo", icon: "🎁" },
        { href: "/admin/timeline", label: "Linha do tempo", icon: "🌸" },
        { href: "/admin/tokens", label: "Ursinhos NFC (avançado)", icon: "🧸" },
        { href: "/admin/visitas", label: "Visitas", icon: "🚪" },
      ],
    },
    {
      title: "Conta e segurança",
      collapsible: true,
      items: [
        { href: "/admin/configuracoes", label: "Configurações", icon: "⚙️" },
        { href: "/admin/exportacao", label: "Baixar tudo (backup)", icon: "💾" },
        { href: "/admin/consentimentos", label: "Consentimentos", icon: "📝" },
        { href: "/admin/auditoria", label: "Histórico de ações", icon: "🔎" },
        { href: "/baus", label: "Trocar de baú", icon: "🔁" },
      ],
    },
  ];
}

export function isActive(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(href + "/");
}
