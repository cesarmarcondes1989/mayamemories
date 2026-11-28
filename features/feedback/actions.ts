"use server";

import { createClient } from "@/lib/supabase/server";
import { allow, clientIp, TOO_MANY } from "@/lib/rate-limit";
import { friendlyError } from "@/lib/errors";

export type FeedbackState = { ok: boolean; error?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Sugestão ou comentário sobre o app (convidados, família, qualquer pessoa). */
export async function submitFeedback(_prev: FeedbackState, formData: FormData): Promise<FeedbackState> {
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  if (get("website")) return { ok: true }; // armadilha para robôs
  const message = get("message");
  if (message.length < 3) return { ok: false, error: "Escreva sua sugestão ou comentário." };
  if (!(await allow(`feedback:${await clientIp()}`, 3600, 10))) return { ok: false, error: TOO_MANY };
  const event = get("event");
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_feedback", {
    p_message: message.slice(0, 1000),
    p_name: get("name").slice(0, 120) || null,
    p_contact: get("contact").slice(0, 160) || null,
    p_event: UUID.test(event) ? event : null,
    p_page: get("page").slice(0, 200) || null,
  });
  if (error) return { ok: false, error: friendlyError(error, "Não conseguimos registrar agora. Tente de novo em instantes.") };
  return { ok: true };
}
