import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/lib/permissions/viewer";
import { createAdminClient } from "@/lib/supabase/admin";
import { analyzePending } from "@/features/story/vision";
import { allow } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Avalia um lote de fotos do baú (o navegador do admin chama de novo até acabar). */
export async function POST(request: NextRequest) {
  if (request.headers.get("sec-fetch-site") && request.headers.get("sec-fetch-site") !== "same-origin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const viewer = await getViewer();
  if (!viewer?.isAdmin || !viewer.vault) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (!(await allow(`analyze:${viewer.vault.id}`, 60, 8))) return NextResponse.json({ error: "slow down" }, { status: 429 });
  const { data: vault } = await createAdminClient().from("vaults").select("ai_vision").eq("id", viewer.vault.id).maybeSingle();
  const result = await analyzePending(viewer.vault.id, Boolean(vault?.ai_vision), 40_000);
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
