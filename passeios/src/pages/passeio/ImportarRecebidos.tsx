import { useMemo, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { db, mudou } from "@/data";
import { useAuth } from "@/auth/AuthContext";
import type { PasseioQ } from "@/hooks/usePasseio";
import type { Cobranca } from "@/lib/types";
import { agruparPorAluno, CAMPOS_BAIXA, lerRecebidos, planejarBaixas, type LeituraRecebidos, type MapaBaixa, type PagamentoAluno } from "@/lib/baixas";
import { lerMatriz, exportar, nomeArquivo } from "@/lib/exportar";
import { data, hojeISO, moeda } from "@/lib/format";
import { Kpi } from "@/components/comum";
import { Button } from "@/components/ui/button";
import { Checkbox, Select } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const LOTE = 50;

function Lista({ titulo, itens, tom = "neutro", aberta = false }: { titulo: string; itens: string[]; tom?: "neutro" | "alerta" | "ok"; aberta?: boolean }) {
  if (!itens.length) return null;
  const cor = tom === "alerta" ? "text-[#8a5a00]" : tom === "ok" ? "text-ok" : "";
  return (
    <details className="rounded-md border p-2 text-sm" open={aberta}>
      <summary className={`cursor-pointer font-medium ${cor}`}>{titulo} ({itens.length})</summary>
      <ul className="mt-1 max-h-40 overflow-y-auto pl-4 text-xs">
        {itens.map((t, i) => <li key={i} className="list-disc">{t}</li>)}
      </ul>
    </details>
  );
}

export function ImportarRecebidos({ q, onFechar }: { q: PasseioQ; onFechar: () => void }) {
  const d = q.dados!;
  const x = q.derivados!;
  const p = d.passeio;
  const { pode } = useAuth();
  const [matriz, setMatriz] = useState<string[][] | null>(null);
  const [nomeArq, setNomeArq] = useState("");
  const [mapa, setMapa] = useState<MapaBaixa | null>(null);
  const [incluirNaoConfirmados, setIncluirNaoConfirmados] = useState(true);
  const [aplicando, setAplicando] = useState(false);

  const leitura: LeituraRecebidos | null = useMemo(() => (matriz ? lerRecebidos(matriz, mapa ?? undefined) : null), [matriz, mapa]);
  const pagamentos = useMemo(() => (leitura ? agruparPorAluno(leitura.linhas) : []), [leitura]);
  const plano = useMemo(
    () => (leitura ? planejarBaixas(pagamentos, d.participacoes, d.todosAlunos, d.cobrancas, x.turmaNome) : null),
    [leitura, pagamentos, d, x.turmaNome],
  );

  const ler = async (f: File | undefined) => {
    if (!f) return;
    try {
      const m = await lerMatriz(f);
      setMatriz(m);
      setNomeArq(f.name);
      setMapa(null);
      const l = lerRecebidos(m);
      if (!l) toast.error("Não encontrei a coluna com o nome do aluno (ex.: Sacado, Aluno, Nome). Confira se é o relatório de recebidos.");
    } catch (e) {
      toast.error(`Não foi possível ler o arquivo: ${(e as Error).message}`);
    }
  };

  const descreve = (pg: PagamentoAluno) => `${pg.nome}${pg.turma ? ` (${pg.turma})` : ""} — ${moeda(pg.totalPago)}${pg.ultimaData ? ` em ${data(pg.ultimaData)}` : ""}`;

  const patchPago = (pg: PagamentoAluno, atual?: Cobranca): Partial<Cobranca> => ({
    status: "pago",
    origem: "sophia" as const,
    canal_informacao: null,
    pago_em: pg.ultimaData ?? hojeISO(),
    valor_pago: Math.round(pg.totalPago * 100) / 100,
    ...(pg.forma ? { forma: pg.forma } : {}),
    ...(atual?.valor == null ? { valor: pg.linhas[0]?.valor ?? p.valor_final } : {}),
    ...(pg.vencimento ? { vencimento: pg.vencimento } : {}),
    ...(atual?.emitido_em ? {} : { emitido_em: pg.vencimento ?? pg.ultimaData ?? hojeISO() }),
    ...(pg.parcelasTotal && pg.parcelasTotal > 1 ? { parcelas: pg.parcelasTotal } : {}),
  });

  const aplicar = async () => {
    if (!plano) return;
    setAplicando(true);
    let pagos = 0;
    try {
      // 1) Quem pagou mas não estava como "Sim": vira Sim (só Coordenação/Direção podem).
      if (incluirNaoConfirmados && pode.editarPedagogico && plano.naoConfirmados.length) {
        for (const nc of plano.naoConfirmados) {
          let partId = nc.participacao?.id;
          if (nc.participacao) await db.update("participacoes", { id: nc.participacao.id }, { resposta: "sim", origem_resposta: "sophia" });
          else {
            const [nova] = await db.insert("participacoes", [{ passeio_id: p.id, aluno_id: nc.aluno.id, turma_id: nc.aluno.turma_id, resposta: "sim", avulso: true }]);
            partId = nova.id;
          }
          await db.upsert("cobrancas", [{ participacao_id: partId!, passeio_id: p.id, ...patchPago(nc.pagamento) }], "participacao_id");
          pagos++;
        }
      }
      // 2) a 5) Tudo numa fila só, enviada em blocos: o servidor não aguenta centenas de chamadas seguidas.
      const fila: Partial<Cobranca>[] = [];
      const base = (partId: string) => ({ participacao_id: partId, passeio_id: p.id });
      for (const it of plano.pagar) {
        fila.push({ ...base(it.participacao.id), ...patchPago(it.pagamento, x.cobPorPart.get(it.participacao.id)) });
        pagos++;
      }
      // Pagamento parcial (parcelado): fica em aberto com anotação.
      for (const it of plano.parciais) {
        fila.push({
          ...base(it.participacao.id), status: "emitido", origem: "sophia", parcelas: it.pagamento.parcelasTotal ?? 1,
          observacoes: `Parcelas pagas: ${it.pagamento.parcelasPagas}/${it.pagamento.parcelasTotal} (${moeda(it.pagamento.totalPago)}) — importado de ${nomeArq}`,
          ...(it.pagamento.vencimento ? { vencimento: it.pagamento.vencimento } : {}),
        });
      }
      // Títulos em aberto no relatório: garante "emitido" para quem ainda estava "a emitir".
      for (const it of plano.emAberto) {
        const atual = x.cobPorPart.get(it.participacao.id);
        if (!atual || atual.status === "nao_emitido") {
          fila.push({ ...base(it.participacao.id), status: "emitido", origem: "sophia", ...(it.pagamento.vencimento ? { vencimento: it.pagamento.vencimento } : {}) });
        }
      }
      for (const it of plano.cancelados) {
        fila.push({ ...base(it.participacao.id), status: "cancelado", origem: "sophia", observacoes: `Cancelado no ERP — ${nomeArq}` });
      }
      for (let i = 0; i < fila.length; i += LOTE) {
        await db.upsert("cobrancas", fila.slice(i, i + LOTE), "participacao_id");
      }
      toast.success(`${pagos} pagamento(s) registrado(s) a partir da planilha.`);
      mudou();
      onFechar();
    } catch (e) {
      toast.error((e as Error).message);
      mudou();
    } finally {
      setAplicando(false);
    }
  };

  const exportarPendencias = () => {
    if (!plano) return;
    exportar(nomeArquivo("conferencia_recebidos", p.nome), [
      ...plano.naoConfirmados.map((n) => ({ Situação: "Pagou, mas não está como Sim", Aluno: n.aluno.nome, Série: x.turmaNome.get(n.aluno.turma_id ?? "") ?? n.pagamento.turma ?? "", Valor: n.pagamento.totalPago })),
      ...plano.naoEncontrados.map((n) => ({ Situação: "Não encontrado na base de alunos", Aluno: n.nome, Série: n.turma ?? "", Valor: n.totalPago })),
      ...plano.ambiguos.map((n) => ({ Situação: "Nome repetido na base — conferir", Aluno: n.nome, Série: n.turma ?? "", Valor: n.totalPago })),
      ...plano.semPagamento.map((pt) => ({ Situação: "Confirmado sem pagamento no relatório", Aluno: d.alunos.get(pt.aluno_id)?.nome ?? "", Série: x.turmaNome.get(pt.turma_id ?? "") ?? "", Valor: 0 })),
    ]);
  };

  const camposFaltando = leitura && leitura.mapa.nome == null;

  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Importar planilha de recebidos</DialogTitle>
          <DialogDescription>
            Use o relatório de contas recebidas do SophiA (ou do banco) referente a este passeio. O sistema identifica cada aluno pelo nome e pela série e marca como pago.
          </DialogDescription>
        </DialogHeader>

        {!matriz && (
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-10 text-center hover:bg-muted/40">
            <FileSpreadsheet className="h-10 w-10 text-muted-foreground" />
            <span className="font-medium">Selecione a planilha (Excel .xls/.xlsx, CSV ou HTML)</span>
            <span className="text-sm text-muted-foreground">Ex.: “Relatório Wet’n Wild – Recebidos.xls”</span>
            <input type="file" accept=".xls,.xlsx,.csv,.html,.htm" className="hidden" onChange={(e) => ler(e.target.files?.[0])} />
          </label>
        )}

        {matriz && leitura && (
          <details className="text-xs text-muted-foreground" open={!!camposFaltando}>
            <summary className="cursor-pointer">Colunas reconhecidas em {nomeArq} — ajustar se necessário</summary>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {CAMPOS_BAIXA.map((c) => (
                <label key={c.campo} className="flex flex-col gap-1">
                  <span>{c.rotulo}</span>
                  <Select className="h-8 text-xs" value={(mapa ?? leitura.mapa)[c.campo] ?? ""} onChange={(e) => setMapa({ ...(mapa ?? leitura.mapa), [c.campo]: e.target.value === "" ? undefined : Number(e.target.value) })}>
                    <option value="">— não usar —</option>
                    {leitura.cabecalho.map((h, i) => h && <option key={i} value={i}>{h}</option>)}
                  </Select>
                </label>
              ))}
            </div>
          </details>
        )}

        {plano && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Kpi rotulo="Vão virar Pago" valor={plano.pagar.length + (incluirNaoConfirmados && pode.editarPedagogico ? plano.naoConfirmados.length : 0)} destaque="verde" detalhe={moeda([...plano.pagar.map((i) => i.pagamento), ...(incluirNaoConfirmados && pode.editarPedagogico ? plano.naoConfirmados.map((n) => n.pagamento) : [])].reduce((s, pg) => s + pg.totalPago, 0))} />
              <Kpi rotulo="Já estavam pagos" valor={plano.jaPagos.length} />
              <Kpi rotulo="Pagamento parcial" valor={plano.parciais.length} destaque={plano.parciais.length ? "amarelo" : undefined} />
              <Kpi rotulo="Para conferir" valor={plano.naoConfirmados.length + plano.naoEncontrados.length + plano.ambiguos.length} destaque={plano.naoEncontrados.length + plano.ambiguos.length ? "amarelo" : undefined} />
            </div>

            <Lista titulo="Serão marcados como pagos" itens={plano.pagar.map((i) => descreve(i.pagamento))} tom="ok" />
            <Lista titulo="Pagaram só parte das parcelas (ficam em aberto, com anotação)" itens={plano.parciais.map((i) => `${descreve(i.pagamento)} · ${i.pagamento.parcelasPagas}/${i.pagamento.parcelasTotal}`)} tom="alerta" />

            {plano.naoConfirmados.length > 0 && (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
                <p className="font-medium">{plano.naoConfirmados.length} aluno(s) pagaram, mas não estão como “Sim” no passeio</p>
                <ul className="mt-1 max-h-32 overflow-y-auto pl-4 text-xs">
                  {plano.naoConfirmados.map((n) => <li key={n.aluno.id} className="list-disc">{n.aluno.nome} ({x.turmaNome.get(n.aluno.turma_id ?? "") ?? n.pagamento.turma}) — {moeda(n.pagamento.totalPago)}{n.aluno.ativo ? "" : " · aluno inativo na base"}</li>)}
                </ul>
                {pode.editarPedagogico ? (
                  <label className="mt-2 flex items-center gap-2"><Checkbox checked={incluirNaoConfirmados} onChange={setIncluirNaoConfirmados} /> Marcar como “Sim” e registrar o pagamento</label>
                ) : (
                  <p className="mt-2 text-xs">Avise a Coordenação para marcar esses alunos como “Sim”. Depois, importe a planilha de novo.</p>
                )}
              </div>
            )}

            <Lista titulo="Não encontrados na base de alunos (aluno transferido ou nome diferente)" itens={plano.naoEncontrados.map(descreve)} tom="alerta" aberta={plano.naoEncontrados.length > 0} />
            <Lista titulo="Nome repetido na base — dar baixa manualmente" itens={plano.ambiguos.map(descreve)} tom="alerta" />
            <Lista titulo="Confirmados que não aparecem no relatório (ainda não pagaram)" itens={plano.semPagamento.map((pt) => `${d.alunos.get(pt.aluno_id)?.nome} (${x.turmaNome.get(pt.turma_id ?? "")})`)} />
            {plano.cancelados.length > 0 && <Lista titulo="Cancelados no ERP (serão marcados como cancelados)" itens={plano.cancelados.map((i) => i.aluno.nome)} />}
          </div>
        )}

        <DialogFooter>
          {matriz && <Button variant="ghost" onClick={() => { setMatriz(null); setMapa(null); }}>Trocar arquivo</Button>}
          {plano && <Button variant="outline" onClick={exportarPendencias}>Exportar conferência</Button>}
          {plano && (
            <Button variant="ok" disabled={aplicando || (!plano.pagar.length && !plano.parciais.length && !plano.emAberto.length && !plano.cancelados.length && !(incluirNaoConfirmados && pode.editarPedagogico && plano.naoConfirmados.length))} onClick={aplicar}>
              {aplicando ? "Registrando…" : "Registrar pagamentos"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
