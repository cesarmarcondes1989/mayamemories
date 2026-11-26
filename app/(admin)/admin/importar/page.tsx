import type { Metadata } from "next";
import { requireAdmin } from "@/lib/permissions/viewer";
import { importContext } from "@/features/memories/import";
import { BatchImport } from "@/components/uploads/batch-import";
import { listAlbums } from "@/features/albums/queries";
import { PageHeader } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Importar fotos" };
export const dynamic = "force-dynamic";

export default async function ImportPage() {
  const { vault } = await requireAdmin();
  const [ctx, albums] = await Promise.all([importContext(), listAlbums(vault.id)]);
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        eyebrow="Acervo"
        title="Importar fotos"
        description="Traga de uma vez as fotos que estão no celular, no computador ou num .zip. Antes de enviar, a gente mostra quanto pesa, se cabe e quanto tempo deve levar. Cada foto entra na data em que foi tirada."
      />
      <BatchImport ctx={ctx} albums={albums} />
    </div>
  );
}
