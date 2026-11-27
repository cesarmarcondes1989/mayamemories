import type { Metadata } from "next";
import { pageTitle } from "@/lib/page-title";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/permissions/viewer";
import { createClient } from "@/lib/supabase/server";
import { getEventPage, toLook } from "@/features/events/look";
import { eventSlides } from "@/features/events/slides";
import { Telao } from "@/components/events/telao";
import { paletteStyle } from "@/lib/event-theme";
import { publicEnv } from "@/lib/env";
import { qrSvg } from "@/lib/qr";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const ev = await getEventPage((await params).id);
  return { title: { absolute: pageTitle(ev?.name) } };
}
export const dynamic = "force-dynamic";

export default async function TelaoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireMember();
  const ev = await getEventPage(id);
  if (!ev) notFound();
  const look = toLook(ev);
  // QR da mesa no canto (só quem administra enxerga os tokens)
  let joinUrl: string | null = null;
  if (viewer.isAdmin && ev.status === "open") {
    const supabase = await createClient();
    const { data: token } = await supabase
      .from("nfc_tokens")
      .select("public_id")
      .eq("event_id", ev.id)
      .is("person_id", null)
      .eq("status", "active")
      .order("created_at")
      .limit(1)
      .maybeSingle();
    if (token) joinUrl = `${publicEnv.siteUrl()}/m/${token.public_id}`;
  }
  return (
    <div style={paletteStyle(look.palette)}>
      <Telao eventId={ev.id} look={look} initial={await eventSlides(ev.id)} qrSvg={joinUrl ? await qrSvg(joinUrl) : null} joinUrl={joinUrl} />
    </div>
  );
}
