import { useMemo, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { db, mudou } from "@/data";
import type { Aluno, Turma } from "@/lib/types";
import { aplicarMapeamento, CAMPOS_IMPORTACAO, planejarImportacao, sugerirMapeamento, type Mapeamento, type Planilha } from "@/lib/importacao";
import { lerPlanilha } from "@/lib/exportar";
import { normalizar } from "@/lib/utils";
import { SEGMENTOS } from "@/lib/rotulos";
import { Button } from "@/components/ui/button";
import { Checkbox, Select } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Kpi } from "@/components/comum";

export function ImportarAlunos({ alunos, turmas, onFechar }: { alunos: Aluno[]; turmas: Turma[]; onFechar: () => void }) {
  const [etapa, setEtapa] = useState<1 | 2 | 3>(1);
  const [planilha, setPlanilha] = useState<Planilha | null>(null);
  const [mapa, setMapa] = useState<Mapeamento>({});
  const [inativarAusentes, setInativarAusentes] = useState(true);
  const [aplicando, setAplicando] = useState(false);

  const ler = async (f: File | undefined) => {
    if (!f) return;
    try {
      const p = await lerPlanilha(f);
      if (!p.cabecalho.length) throw new Error("Arquivo vazio.");
      setPlanilha(p);
      setMapa(sugerirMapeamento(p.cabecalho));
      setEtapa(2);
    } catch (e) {
      toast.error(`Não foi possível ler o arquivo: ${(e as Error).message}`);
    }
  };

  const resultado = useMemo(() => (planilha ? aplicarMapeamento(planilha, mapa) : null), [planilha, mapa]);
  const plano = useMemo(() => (resultado ? planejarImportacao(resultado.linhas, alunos, turmas) : null), [resultado, alunos, turmas]);
  const obrigatoriosOk = CAMPOS_IMPORTACAO.filter((c) => c.obrigatorio).every((c) => mapa[c.campo] != null);

  const aplicar = async () => {
    if (!plano) return;
    setAplicando(true);
    try {
      const ano = new Date().getFullYear();
      const criadas = await db.insert("turmas", plano.turmasNovas.map((t) => ({ nome: t.nome, segmento: t.segmento, ano_letivo: ano, ativo: true })));
      const porNome = new Map([...turmas, ...criadas].map((t) => [normalizar(t.nome), t.id]));
      const idTurma = (nome: string) => porNome.get(normalizar(nome)) ?? null;

      await db.insert("alunos", plano.novos.map((l) => ({
        matricula: l.matricula, nome: l.nome, turma_id: idTurma(l.turma), responsavel: l.responsavel, telefone: l.telefone, email: l.email, ativo: true,
      })));
      for (const u of plano.atualizados) {
        await db.update("alunos", { id: u.aluno.id }, {
          nome: u.linha.nome, turma_id: idTurma(u.linha.turma), ativo: true,
          ...(!u.linha.matricula.startsWith("NOME-") && { matricula: u.linha.matricula }),
          ...(u.linha.responsavel != null && { responsavel: u.linha.responsavel }),
          ...(u.linha.telefone != null && { telefone: u.linha.telefone }),
          ...(u.linha.email != null && { email: u.linha.email }),
        });
      }
      if (inativarAusentes && plano.inativar.length) {
        await db.update("alunos", { id: plano.inativar.map((a) => a.id) }, { ativo: false });
      }
      toast.success(`Importação concluída: ${plano.novos.length} novo(s), ${plano.atualizados.length} atualizado(s)${inativarAusentes ? `, ${plano.inativar.length} inativado(s)` : ""}.`);
      mudou();
      onFechar();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setAplicando(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Atualizar base de alunos</DialogTitle>
          <DialogDescription>Etapa {etapa} de 3 — {etapa === 1 ? "arquivo" : etapa === 2 ? "mapeamento de colunas" : "revisão"}</DialogDescription>
        </DialogHeader>

        {etapa === 1 && (
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-10 text-center hover:bg-muted/40">
            <FileSpreadsheet className="h-10 w-10 text-muted-foreground" />
            <span className="font-medium">Selecione a planilha exportada do SophiA (Excel, CSV ou HTML)</span>
            <span className="text-sm text-muted-foreground">Obrigatório: nome completo e série/turma. Opcional: matrícula, segmento, responsável, telefone, e-mail.</span>
            <input type="file" accept=".csv,.xlsx,.xls,.html,.htm" className="hidden" onChange={(e) => ler(e.target.files?.[0])} />
          </label>
        )}

        {etapa === 2 && planilha && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {CAMPOS_IMPORTACAO.map((c) => (
                <div key={c.campo} className="flex items-center gap-2">
                  <span className="w-36 shrink-0 text-sm font-medium">{c.rotulo}{c.obrigatorio && <span className="text-erro"> *</span>}</span>
                  <Select value={mapa[c.campo] ?? ""} onChange={(e) => setMapa({ ...mapa, [c.campo]: e.target.value === "" ? undefined : Number(e.target.value) })}>
                    <option value="">— ignorar —</option>
                    {planilha.cabecalho.map((h, i) => <option key={i} value={i}>{h || `Coluna ${i + 1}`}</option>)}
                  </Select>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto rounded border">
              <table className="tabela text-xs">
                <thead><tr>{CAMPOS_IMPORTACAO.map((c) => <th key={c.campo}>{c.rotulo}</th>)}</tr></thead>
                <tbody>
                  {planilha.linhas.slice(0, 5).map((l, i) => (
                    <tr key={i}>{CAMPOS_IMPORTACAO.map((c) => <td key={c.campo}>{mapa[c.campo] != null ? l[mapa[c.campo]!] : ""}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">Prévia das 5 primeiras de {planilha.linhas.length} linhas.</p>
          </div>
        )}

        {etapa === 3 && plano && resultado && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Kpi rotulo="Novos" valor={plano.novos.length} />
              <Kpi rotulo="Atualizados" valor={plano.atualizados.length} detalhe={`${plano.atualizados.filter((u) => u.mudouTurma).length} trocaram de turma`} />
              <Kpi rotulo="Sem alteração" valor={plano.inalterados} />
              <Kpi rotulo="Saíram" valor={plano.inativar.length} destaque={plano.inativar.length ? "amarelo" : undefined} />
            </div>
            {plano.turmasNovas.length > 0 && (
              <p className="text-sm">Turmas novas que serão criadas: {plano.turmasNovas.map((t) => `${t.nome} (${SEGMENTOS[t.segmento]})`).join(", ")}</p>
            )}
            {plano.atualizados.some((u) => u.mudouTurma) && (
              <details className="text-sm"><summary className="cursor-pointer font-medium">Trocas de turma</summary>
                <ul className="mt-1 list-disc pl-5">{plano.atualizados.filter((u) => u.mudouTurma).map((u) => <li key={u.aluno.id}>{u.linha.nome} → {u.linha.turma}</li>)}</ul>
              </details>
            )}
            {plano.inativar.length > 0 && (
              <label className="flex items-start gap-2 rounded-md bg-amber-50 p-3 text-sm">
                <Checkbox checked={inativarAusentes} onChange={setInativarAusentes} className="mt-0.5" />
                <span>Inativar {plano.inativar.length} aluno(s) ativos que não estão no arquivo (saíram da escola). O histórico de passeios é preservado.</span>
              </label>
            )}
            {resultado.erros.length > 0 && (
              <details className="text-sm text-red-700"><summary className="cursor-pointer font-medium">{resultado.erros.length} linha(s) ignorada(s)</summary>
                <ul className="mt-1 list-disc pl-5">{resultado.erros.slice(0, 50).map((e, i) => <li key={i}>{e}</li>)}</ul>
              </details>
            )}
          </div>
        )}

        <DialogFooter>
          {etapa > 1 && <Button variant="outline" onClick={() => setEtapa((etapa - 1) as 1 | 2)}>Voltar</Button>}
          {etapa === 2 && <Button disabled={!obrigatoriosOk} onClick={() => setEtapa(3)}>Revisar</Button>}
          {etapa === 3 && <Button disabled={aplicando || !resultado?.linhas.length} onClick={aplicar}>Aplicar importação</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
