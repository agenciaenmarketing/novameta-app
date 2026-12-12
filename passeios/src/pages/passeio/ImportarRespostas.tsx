import { useMemo, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { db, mudou } from "@/data";
import type { PasseioQ } from "@/hooks/usePasseio";
import { lerRespostasLayers, planejarRespostas, type ItemRespostas, type RespostaLayers } from "@/lib/layers";
import { lerMatriz } from "@/lib/exportar";
import { data } from "@/lib/format";
import { RESPOSTAS } from "@/lib/rotulos";
import { Kpi } from "@/components/comum";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

function Lista({ titulo, itens, aberta = false }: { titulo: string; itens: string[]; aberta?: boolean }) {
  if (!itens.length) return null;
  return (
    <details className="rounded-md border p-2 text-sm" open={aberta}>
      <summary className="cursor-pointer font-medium">{titulo} ({itens.length})</summary>
      <ul className="mt-1 max-h-40 overflow-y-auto pl-4 text-xs">
        {itens.map((t, i) => <li key={i} className="list-disc">{t}</li>)}
      </ul>
    </details>
  );
}

/** Importa as respostas Sim/Não do comunicado exportadas da Layers. */
export function ImportarRespostas({ q, onFechar }: { q: PasseioQ; onFechar: () => void }) {
  const d = q.dados!;
  const x = q.derivados!;
  const p = d.passeio;
  const [respostas, setRespostas] = useState<RespostaLayers[] | null>(null);
  const [sobrescrever, setSobrescrever] = useState(false);
  const [incluirFora, setIncluirFora] = useState(true);
  const [aplicando, setAplicando] = useState(false);

  const plano = useMemo(
    () => (respostas ? planejarRespostas(respostas, d.participacoes, d.todosAlunos, x.turmaNome) : null),
    [respostas, d, x.turmaNome],
  );

  const ler = async (f: File | undefined) => {
    if (!f) return;
    try {
      const r = lerRespostasLayers(await lerMatriz(f), d.planos);
      if (!r) return toast.error("Não encontrei as colunas “Destinatário” e “Resposta”. Use a exportação de respostas do comunicado na Layers.");
      setRespostas(r);
    } catch (e) {
      toast.error(`Não foi possível ler o arquivo: ${(e as Error).message}`);
    }
  };

  const desc = (i: ItemRespostas) => `${i.aluno.nome} (${x.turmaNome.get(i.aluno.turma_id ?? "") ?? i.r.turma}) — ${RESPOSTAS[i.r.resposta!]}${i.r.plano_id ? ` (${x.planoPorId.get(i.r.plano_id)?.nome ?? "plano"})` : ""} em ${data(i.r.data)}${i.r.respondidoPor ? ` por ${i.r.respondidoPor}` : ""}`;
  const patch = (i: ItemRespostas) => ({
    resposta: i.r.resposta!,
    ...(i.r.plano_id ? { plano_id: i.r.plano_id } : {}),
    respondido_em: i.r.data ? `${i.r.data}T12:00:00.000Z` : null,
    canal_resposta: "comunicado" as const,
    origem_resposta: "layers" as const,
    respondido_por: i.r.respondidoPor,
  });

  const aplicar = async () => {
    if (!plano) return;
    setAplicando(true);
    let n = 0;
    try {
      const alvos = [...plano.aplicar, ...(sobrescrever ? plano.divergentes : [])];
      for (const i of alvos) {
        await db.update("participacoes", { id: i.participacao!.id }, patch(i));
        n++;
      }
      if (incluirFora) {
        for (const i of plano.foraDoPasseio) {
          await db.insert("participacoes", [{ passeio_id: p.id, aluno_id: i.aluno.id, turma_id: i.aluno.turma_id, avulso: true, ...patch(i) }]);
          n++;
        }
      }
      toast.success(`${n} resposta(s) registrada(s) a partir da Layers.`);
      mudou();
      onFechar();
    } catch (e) {
      toast.error((e as Error).message);
      mudou();
    } finally {
      setAplicando(false);
    }
  };

  const total = plano ? plano.aplicar.length + (sobrescrever ? plano.divergentes.length : 0) + (incluirFora ? plano.foraDoPasseio.length : 0) : 0;

  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Importar respostas da Layers</DialogTitle>
          <DialogDescription>
            Na Layers, abra o comunicado do passeio e exporte as respostas (Excel). Quando mais de um responsável respondeu, vale a resposta mais recente.
          </DialogDescription>
        </DialogHeader>

        {!respostas && (
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-10 text-center hover:bg-muted/40">
            <FileSpreadsheet className="h-10 w-10 text-muted-foreground" />
            <span className="font-medium">Selecione a planilha exportada da Layers</span>
            <span className="text-sm text-muted-foreground">Ex.: “Passeio Wet'n Wild 08-10-26.xlsx”</span>
            <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => ler(e.target.files?.[0])} />
          </label>
        )}

        {plano && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Kpi rotulo="Vão ser preenchidas" valor={total} destaque="verde" detalhe={`${plano.aplicar.filter((i) => i.r.resposta === "sim").length} sim · ${plano.aplicar.filter((i) => i.r.resposta === "nao").length} não`} />
              <Kpi rotulo="Já estavam certas" valor={plano.iguais} />
              <Kpi rotulo="Sem resposta" valor={plano.semResposta} detalhe="continuam pendentes" />
              <Kpi rotulo="Para conferir" valor={plano.divergentes.length + plano.naoEncontrados.length + plano.conflitos.length} destaque={plano.divergentes.length + plano.naoEncontrados.length ? "amarelo" : undefined} />
            </div>

            <Lista titulo="Respostas que serão registradas" itens={plano.aplicar.map(desc)} />

            {plano.divergentes.length > 0 && (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
                <p className="font-medium">{plano.divergentes.length} aluno(s) com resposta diferente da registrada no sistema</p>
                <ul className="mt-1 max-h-32 overflow-y-auto pl-4 text-xs">
                  {plano.divergentes.map((i) => <li key={i.aluno.id} className="list-disc">{desc(i)} · no sistema: {RESPOSTAS[i.participacao!.resposta]}</li>)}
                </ul>
                <label className="mt-2 flex items-center gap-2"><Checkbox checked={sobrescrever} onChange={setSobrescrever} /> Usar a resposta da Layers para esses alunos</label>
              </div>
            )}

            {plano.foraDoPasseio.length > 0 && (
              <div className="rounded-md border p-3 text-sm">
                <p className="font-medium">{plano.foraDoPasseio.length} aluno(s) responderam, mas a série não está no passeio</p>
                <ul className="mt-1 max-h-32 overflow-y-auto pl-4 text-xs">
                  {plano.foraDoPasseio.map((i) => <li key={i.aluno.id} className="list-disc">{desc(i)}</li>)}
                </ul>
                <label className="mt-2 flex items-center gap-2"><Checkbox checked={incluirFora} onChange={setIncluirFora} /> Incluir como avulsos</label>
              </div>
            )}

            <Lista titulo="Responsáveis responderam diferente (valeu a mais recente)" itens={plano.conflitos.map(desc)} />
            <Lista titulo="Não encontrados na base de alunos (nome diferente ou aluno transferido)" itens={plano.naoEncontrados.map((r) => `${r.aluno} (${r.turma}) — ${RESPOSTAS[r.resposta!]}`)} aberta={plano.naoEncontrados.length > 0} />
          </div>
        )}

        <DialogFooter>
          {respostas && <Button variant="ghost" onClick={() => setRespostas(null)}>Trocar arquivo</Button>}
          {plano && <Button variant="ok" disabled={aplicando || !total} onClick={aplicar}>{aplicando ? "Registrando…" : `Registrar ${total} resposta(s)`}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
