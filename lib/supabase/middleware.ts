import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const PROTECTED_PREFIXES = [
  "/inicio", "/enviar", "/cartas", "/visitas", "/minhas-memorias", "/linha-do-tempo",
  "/memoria", "/capsulas", "/perfil", "/boas-vindas", "/obrigado", "/admin", "/baus", "/plataforma", "/imprimir", "/verificacao", "/livro", "/filme", "/festa",
];

export async function updateSession(request: NextRequest) {
  // Templates de e-mail padrão do Supabase devolvem ?code= no destino final:
  // encaminhamos para a troca de código (fluxo PKCE).
  const code = request.nextUrl.searchParams.get("code");
  if (code && !request.nextUrl.pathname.startsWith("/auth/")) {
    const target = request.nextUrl.clone();
    target.searchParams.delete("code");
    const callback = new URL("/auth/callback", request.nextUrl.origin);
    callback.searchParams.set("code", code);
    callback.searchParams.set("next", target.pathname + target.search);
    return NextResponse.redirect(callback);
  }

  // Link do e-mail expirado/já usado (o Supabase devolve ?error_code=…):
  // mostramos a tela de entrar com o aviso, em vez de um erro cru.
  if (request.nextUrl.searchParams.has("error_code") && !request.nextUrl.pathname.startsWith("/auth/")) {
    const target = new URL("/entrar", request.nextUrl.origin);
    target.searchParams.set("erro", "link");
    target.searchParams.set("next", request.nextUrl.pathname === "/" ? "/inicio" : request.nextUrl.pathname);
    return NextResponse.redirect(target);
  }

  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Renova a sessão. Não remover: mantém os cookies de autenticação válidos.
  const { data } = await supabase.auth.getClaims();
  const isAuthenticated = Boolean(data?.claims?.sub);

  const path = request.nextUrl.pathname;

  // Modo suporte: sessão marcada no banco é só leitura e vence em 30 minutos
  if (isAuthenticated && request.cookies.has("gpv_suporte")) {
    const { data: st } = await supabase.rpc("support_state");
    const state = (Array.isArray(st) ? st[0] : null) as { state: string } | null;
    const mutating = !["GET", "HEAD", "OPTIONS"].includes(request.method);
    if (state?.state === "expired") {
      await supabase.auth.signOut({ scope: "local" });
      const out = NextResponse.redirect(new URL("/entrar?suporte=fim", request.nextUrl.origin), 303);
      response.cookies.getAll().forEach((c) => out.cookies.set(c));
      out.cookies.delete("gpv_suporte");
      return out;
    }
    if (state?.state === "active" && mutating && path !== "/suporte/sair" && path !== "/api/ajuda") {
      return new NextResponse("Modo suporte: só leitura. Nada foi salvo.", { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
  }

  if (!isAuthenticated && PROTECTED_PREFIXES.some((p) => path === p || path.startsWith(p + "/"))) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/entrar";
    redirect.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(redirect);
  }
  return response;
}
