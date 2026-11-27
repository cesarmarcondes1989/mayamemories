import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { SUPPORT_HINT_COOKIE } from "@/lib/support/constants";
import { CURRENT_VAULT_COOKIE } from "@/lib/permissions/vault-cookie";

export const dynamic = "force-dynamic";

/** Sai do modo suporte: encerra o registro, derruba a sessão e limpa os cookies. */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  await supabase.rpc("support_end");
  await supabase.auth.signOut({ scope: "local" });
  const res = NextResponse.redirect(new URL("/entrar?suporte=fim", request.nextUrl.origin), 303);
  res.cookies.delete(SUPPORT_HINT_COOKIE);
  res.cookies.delete(CURRENT_VAULT_COOKIE);
  return res;
}
