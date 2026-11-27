import { NextResponse, type NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { CURRENT_VAULT_COOKIE } from "@/lib/permissions/vault-cookie";
import { SUPPORT_HINT_COOKIE, sessionIdFromJwt } from "@/lib/support/constants";

export const dynamic = "force-dynamic";

/**
 * Link de uso único do modo suporte: cria uma sessão de login como o dono do
 * baú (nenhum e-mail é enviado) e a marca como sessão de suporte, só leitura.
 */
export async function GET(request: NextRequest) {
  const fail = (motivo: string) => NextResponse.redirect(new URL(`/entrar?suporte=${motivo}`, request.nextUrl.origin));
  const token = request.nextUrl.searchParams.get("t") ?? "";
  if (!/^[0-9a-f]{64}$/.test(token)) return fail("invalido");
  const admin = createAdminClient();
  const hash = createHash("sha256").update(token).digest("hex");
  const { data: s } = await admin
    .from("support_sessions")
    .select("id, vault_id, target_profile_id, token_expires_at, entered_at, expires_at, ended_at")
    .eq("token_hash", hash)
    .maybeSingle();
  if (!s || s.entered_at || s.ended_at || !s.token_expires_at || new Date(s.token_expires_at) < new Date() || new Date(s.expires_at) < new Date()) {
    return fail("expirado");
  }
  // Uso único: queima o link antes de qualquer outra coisa
  await admin.from("support_sessions").update({ token_hash: null }).eq("id", s.id);

  try {
    const { data: profile } = await admin.from("profiles").select("auth_user_id").eq("id", s.target_profile_id).maybeSingle();
    if (!profile?.auth_user_id) throw new Error("perfil sem login");
    const { data: user } = await admin.auth.admin.getUserById(profile.auth_user_id);
    const email = user?.user?.email;
    if (!email) throw new Error("conta sem e-mail");
    const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (linkError || !link?.properties?.hashed_token) throw linkError ?? new Error("generateLink");
    const supabase = await createClient();
    const { data: session, error: verifyError } = await supabase.auth.verifyOtp({ token_hash: link.properties.hashed_token, type: "magiclink" });
    if (verifyError || !session.session) throw verifyError ?? new Error("verifyOtp");
    const sid = sessionIdFromJwt(session.session.access_token);
    if (!sid) {
      await supabase.auth.signOut({ scope: "local" });
      throw new Error("sessão sem id");
    }
    await admin.from("support_sessions").update({ auth_session_id: sid, entered_at: new Date().toISOString() }).eq("id", s.id);

    const res = NextResponse.redirect(new URL("/inicio", request.nextUrl.origin));
    const maxAge = Math.max(60, Math.floor((new Date(s.expires_at).getTime() - Date.now()) / 1000));
    const opts = { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/", maxAge };
    res.cookies.set(SUPPORT_HINT_COOKIE, "1", opts);
    res.cookies.set(CURRENT_VAULT_COOKIE, s.vault_id, opts);
    return res;
  } catch (e) {
    console.error("[suporte] entrar:", e instanceof Error ? e.message : e);
    await admin.from("support_sessions").update({ ended_at: new Date().toISOString() }).eq("id", s.id);
    return fail("falhou");
  }
}
