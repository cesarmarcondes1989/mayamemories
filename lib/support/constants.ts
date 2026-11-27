// Modo suporte ("ver como o cliente", só leitura). Cookie só de dica: quem
// decide se a sessão é de suporte é o banco (support_sessions + id da sessão).
export const SUPPORT_HINT_COOKIE = "gpv_suporte";
export const SUPPORT_MINUTES = 30;

/** Id da sessão de login dentro do access token (JWT do Supabase). */
export function sessionIdFromJwt(accessToken: string): string | null {
  try {
    const payload = accessToken.split(".")[1];
    const json = JSON.parse(Buffer.from(payload.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
    return typeof json.session_id === "string" ? json.session_id : null;
  } catch {
    return null;
  }
}
