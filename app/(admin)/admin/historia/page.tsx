import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/permissions/viewer";
import { createClient } from "@/lib/supabase/server";
import { saveStoryGuidance, setAiVision } from "@/features/story/actions";
import { analysisStatus } from "@/features/story/vision";
import { listAlbums } from "@/features/albums/queries";
import { PhotoAnalyzer } from "@/components/story/photo-analyzer";
import { aiConfigured } from "@/features/story/ai";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/misc";
import { Checkbox, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonClasses } from "@/components/ui/button";
import type { StoryRules } from "@/features/story/curate";

export const metadata: Metadata = { title: "Livro e filme" };
export const maxDuration = 60;

export default async function StoryAdminPage({ searchParams }: { searchParams: Promise<{ salvo?: string; erro?: string }> }) {
  const { vault } = await requireAdmin();
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: settings }, { data: v }, { data: sels }] = await Promise.all([
    supabase.from("story_settings").select("guidance, rules").eq("vault_id", vault.id).maybeSingle(),
    supabase.from("vaults").select("ai_enabled, ai_vision").eq("id", vault.id).maybeSingle(),
    supabase.from("story_selections").select("period, kind, rationale, method, updated_at").eq("vault_id", vault.id).order("period", { ascending: false }),
  ]);
  const rules = (settings?.rules ?? {}) as Partial<StoryRules>;
  const aiVision = Boolean(v?.ai_vision);
  const [status, albums, { data: dated }] = await Promise.all([
    analysisStatus(vault.id, aiVision),
    listAlbums(vault.id),
    createAdminClient().from("memories").select("occurred_at").eq("vault_id", vault.id).eq("moderation_status", "approved")
      .eq("visibility", "family").is("deleted_at", null).not("occurred_at", "is", null).limit(20000),
  ]);
  const perYear = new Map<string, number>();
  for (const d of dated ?? []) perYear.set(String(d.occurred_at).slice(0, 4), (perYear.get(String(d.occurred_at).slice(0, 4)) ?? 0) + 1);
  const years = [...perYear].sort((a, b) => b[0].localeCompare(a[0]));
  const year = years[0]?.[0] ?? String(new Date().getFullYear());

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        eyebrow="Presente de cada ano"
        title="Livro e filme"
        description="Tudo é montado sozinho: a escolha das memórias, a ordem, os textos e a diagramação. Você não precisa fazer nada — só, se quiser, dizer o que é importante."
        actions={
          <>
            <Link href={`/livro/${year}`} className={buttonClasses("primary", "sm")}>📖 Livro de {year}</Link>
            <Link href={`/filme/${year}`} className={buttonClasses("secondary", "sm")}>🎬 Filme de {year}</Link>
          </>
        }
      />
      <Card className="p-6">
        <h2 className="text-3xl">Seus livros</h2>
        <p className="mt-1 text-sm text-taupe">Um por ano, um com tudo e um para cada álbum. Abra, confira e imprima (ou salve em PDF).</p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {years.map(([y, n]) => (
            <BookRow key={y} href={y} label={`📖 ${y}`} count={n} />
          ))}
          <BookRow href="tudo" label="📚 Tudo, do começo até aqui" count={(dated ?? []).length} />
          {albums.filter((a) => a.count > 0).map((a) => (
            <BookRow key={a.id} href={`a-${a.id}`} label={`${a.emoji} ${a.name}`} count={a.count} />
          ))}
        </ul>
      </Card>

      <Card className="p-6" id="fotos">
        <h2 className="text-3xl">Avaliar as fotos</h2>
        <p className="mt-1 text-[15px] text-taupe">
          Para o livro ficar bom, cada foto é olhada uma vez: achamos as repetidas (fica a melhor), as borradas, escuras e os prints de tela.
          Isso roda aqui no nosso servidor e não custa nada.
        </p>
        <form action={setAiVision} className="mt-4 space-y-3 rounded-2xl bg-cream p-4">
          <Checkbox
            name="ai_vision"
            defaultChecked={aiVision}
            label="Deixar a IA olhar as fotos para legendar e dar nota"
            hint={
              aiConfigured()
                ? "Uma versão pequena de cada foto (512 px) vai para a IA mais econômica da Anthropic (Claude Haiku), que devolve uma legenda curta e uma nota de 0 a 10. As legendas ajudam a escrever a história de cada capítulo. Custa centavos: menos de US$ 0,10 a cada mil fotos."
                : "A IA não está configurada neste servidor (falta a chave da Anthropic). Sem ela, usamos só as medidas de nitidez, luz e repetidas."
            }
          />
          <SubmitButton pendingText="Salvando…">Salvar</SubmitButton>
        </form>
        <PhotoAnalyzer total={status.total} pending={status.pending.length} ai={aiVision && aiConfigured()} />
      </Card>

      {sp.salvo && <Alert tone="success">Salvo. Na próxima vez que alguém abrir o livro ou o filme, ele já vem com as novas regras.</Alert>}
      {sp.erro && <Alert tone="error">{sp.erro}</Alert>}

      <Card className="p-6">
        <h2 className="text-3xl">O que é importante para vocês?</h2>
        <p className="mt-1 text-sm text-taupe">
          Escreva do seu jeito. Ex.: “A tia Rosa faleceu e era muito importante para o Mattheo, quero ela em destaque.” ou
          “Não coloque nada do tio Carlos.” Só administradores do baú veem este texto.
        </p>
        <form action={saveStoryGuidance} className="mt-4 space-y-4">
          <Textarea name="guidance" defaultValue={settings?.guidance ?? ""} maxLength={2000} className="min-h-32" placeholder="Conte aqui o que priorizar ou deixar de fora…" />
          <Checkbox
            name="ai_enabled"
            defaultChecked={v?.ai_enabled ?? true}
            label="Usar IA para escolher as memórias e escrever os textos"
            hint="Só títulos, descrições, autores e datas são enviados (nunca fotos ou áudios). Desligado, usamos textos-modelo e uma escolha automática simples."
          />
          <SubmitButton pendingText="Entendendo o pedido…">Salvar</SubmitButton>
        </form>
        {(rules.exclude?.length || rules.prioritize?.length || rules.notes) ? (
          <div className="mt-5 rounded-2xl bg-cream p-4 text-sm">
            <p className="font-semibold">O que entendemos:</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {rules.exclude?.map((e) => <li key={e.person_id}>Deixar de fora tudo o que foi guardado por <strong>{e.name}</strong>.</li>)}
              {rules.prioritize?.map((p) => <li key={p.person_id}>Dar destaque a <strong>{p.name}</strong>{p.weight > 1 ? " (muito)" : ""}.</li>)}
              {rules.notes && <li>{rules.notes}</li>}
            </ul>
          </div>
        ) : null}
      </Card>

      <Card className="p-6">
        <h2 className="text-3xl">Como escolhemos</h2>
        <p className="mt-1 text-[15px] text-taupe">
          Primeiro saem as fotos repetidas e as ruins. Quando ainda sobra mais do que cabe (até 240 fotos no livro, 30 memórias no
          filme), um conselho de IAs no papel das pessoas mais presentes deste baú — e da criança aos 18 anos — dá notas a cada
          lembrança, já sabendo o que aparece em cada foto. Depois equilibramos: todos os capítulos aparecem e ninguém domina. A
          diagramação varia as páginas (foto inteira, dupla, trio, mosaico) e as memórias com texto ganham página própria. Para
          economizar, cada tarefa usa a IA do tamanho certo: Haiku para olhar fotos e dar notas, Sonnet para os capítulos e Opus
          para a abertura e o fim. Suas orientações acima sempre valem por cima de tudo.
        </p>
        {(sels ?? []).length > 0 && (
          <ul className="mt-4 space-y-2 text-sm">
            {(sels ?? []).map((s) => (
              <li key={`${s.period}-${s.kind}`} className="rounded-2xl bg-cream px-4 py-3">
                <strong>{s.kind === "book" ? "📖 Livro" : "🎬 Filme"} {s.period}</strong> — {s.rationale ?? "escolhendo agora…"}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function BookRow({ href, label, count }: { href: string; label: string; count: number }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-paper px-4 py-3">
      <span>
        <span className="font-semibold">{label}</span> <span className="text-sm text-taupe">· {count} memórias</span>
      </span>
      <span className="flex gap-3 text-sm">
        <Link href={`/livro/${href}`} className="text-rose-deep underline underline-offset-4">livro</Link>
        <Link href={`/filme/${href}`} className="text-taupe underline underline-offset-4">filme</Link>
      </span>
    </li>
  );
}
