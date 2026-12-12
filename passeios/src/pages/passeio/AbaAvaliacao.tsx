import { useMemo, useState } from "react";
import { AlertTriangle, ClipboardCopy, Sparkles, TrendingUp } from "lucide-react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { db, useDados } from "@/data";
import { useAuth } from "@/auth/AuthContext";
import type { PasseioQ } from "@/hooks/usePasseio";
import { evolucaoDiaria, metricasPorSala, motivosAgregados, priorizarCobranca, projecaoAdesao, semaforo, SEMAFORO_PADRAO } from "@/lib/metricas";
import { diffDias, data, hojeISO, moeda, pct, somarDias } from "@/lib/format";
import { MOTIVOS_NAO_CURTO as MOTIVOS_NAO } from "@/lib/rotulos";
import { pontoEquilibrio } from "@/lib/precificacao";
import { insightsCoordenacao, insightsDirecao, insightsFinanceiro, type ContextoInsights } from "@/lib/insights";
import { statusCobrancaEfetivo } from "@/lib/cobranca";
import { copiar } from "@/components/Disparos";
import { mensagemCobranca } from "@/lib/comunicados";
import { Kpi, PontoSemaforo, TextoMarkdown } from "@/components/comum";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { TarefaIA } from "@/data/backend";

export function AbaAvaliacao({ q }: { q: PasseioQ }) {
  const d = q.dados!;
  const x = q.derivados!;
  const p = d.passeio;
  const { pode } = useAuth();
  const hoje = hojeISO();
  const cfg = useDados(async () => (await db.select("configuracoes", { chave: "semaforo" }))[0]?.valor as { faixa_amarela?: number } | undefined);
  const faixa = { faixaAmarela: Number(cfg.dados?.faixa_amarela ?? SEMAFORO_PADRAO.faixaAmarela) };

  // Coordenação não lê cobranças: monta cobranças "virtuais" pago/não pago para as métricas de pagamento.
  const cobrancas = useMemo(() => {
    if (pode.financeiroCompleto) return d.cobrancas;
    return d.participacoes.filter((pt) => pt.resposta === "sim").map((pt) => ({
      id: pt.id, participacao_id: pt.id, passeio_id: p.id, forma: null, valor: null, parcelas: 1, emitido_em: null, vencimento: null,
      status: x.pago(pt.id) ? ("pago" as const) : ("emitido" as const), pago_em: null, valor_pago: null, taxa_real: null, observacoes: null,
      canal_informacao: null, registrado_por: null, origem: null,
    }));
  }, [d, x, pode.financeiroCompleto, p.id]);

  const { salas, geral } = useMemo(() => metricasPorSala(d.participacoes, cobrancas, d.todasTurmas, p.valor_final, hoje), [d, cobrancas, p.valor_final, hoje]);
  const ranking = [...salas].sort((a, b) => (pode.verPedagogicoCompleto ? b.adesao - a.adesao : b.taxaPagamento - a.taxaPagamento));

  const abertura = useMemo(() => {
    const oficial = d.comunicados.find((c) => c.chave === "oficial");
    const datas = d.participacoes.map((pt) => pt.respondido_em?.slice(0, 10)).filter(Boolean) as string[];
    const primeira = datas.sort()[0];
    return oficial?.data_prevista ?? primeira ?? somarDias(hoje, -7);
  }, [d, hoje]);
  const fimSerie = p.prazo_confirmacao && p.prazo_confirmacao < hoje ? p.prazo_confirmacao : hoje;
  const serie = useMemo(() => evolucaoDiaria(d.participacoes, abertura, fimSerie).map((s) => ({ ...s, dia: data(s.dia).slice(0, 5) })), [d.participacoes, abertura, fimSerie]);
  const proj = projecaoAdesao(d.participacoes, abertura, p.prazo_confirmacao, hoje);
  const motivos = motivosAgregados(d.participacoes);
  const pe = pode.direcao && p.valor_final ? pontoEquilibrio(d.custos, x.parametros, p.valor_final, Math.max(d.participacoes.length * 2, 200)) : null;
  const abaixoEquilibrio = pe != null && proj.simProjetado - (x.parametros.gratuidades || 0) < pe;

  const priorizada = useMemo(() => (pode.financeiroCompleto ? priorizarCobranca(d.participacoes, d.cobrancas, p.valor_final, hoje) : []), [d, p.valor_final, hoje, pode.financeiroCompleto]);
  const partPorId = new Map(d.participacoes.map((pt) => [pt.id, pt]));

  const contexto: ContextoInsights = {
    passeio: p.nome, meta: p.meta_adesao, minimoAlunos: p.minimo_alunos,
    diasParaPrazo: p.prazo_confirmacao ? diffDias(hoje, p.prazo_confirmacao) : null,
    salas, geral, projecao: proj, pontoEquilibrio: pe,
    pendentesPorSala: Object.fromEntries(salas.map((s) => [s.turma, d.participacoes.filter((pt) => pt.turma_id === s.turmaId && pt.resposta === "pendente").map((pt) => d.alunos.get(pt.aluno_id)?.nome ?? "")])),
    cobrancaPriorizada: priorizada.slice(0, 15).map((i) => {
      const pt = partPorId.get(i.participacaoId)!;
      return { aluno: d.alunos.get(pt.aluno_id)?.nome ?? "", turma: x.turmaNome.get(pt.turma_id ?? "") ?? "", valor: i.valor, diasAtraso: i.diasAtraso };
    }),
  };

  const perfis: { tarefa: TarefaIA; titulo: string; regra: () => string; ver: boolean }[] = [
    { tarefa: "insights_direcao", titulo: "Visão da Direção", regra: () => insightsDirecao(contexto), ver: pode.direcao },
    { tarefa: "insights_coordenacao", titulo: "Ações de chamada (Coordenação)", regra: () => insightsCoordenacao(contexto), ver: pode.verPedagogicoCompleto },
    { tarefa: "insights_financeiro", titulo: "Ações de cobrança (Financeiro)", regra: () => insightsFinanceiro(contexto), ver: pode.financeiroCompleto },
  ];

  const recado = (partId: string) => {
    const pt = partPorId.get(partId)!;
    const a = d.alunos.get(pt.aluno_id);
    const c = x.cobPorPart.get(partId);
    copiar(mensagemCobranca(a?.responsavel ?? null, a?.nome ?? "", p, c?.valor ?? p.valor_final, c?.vencimento ?? p.vencimento_pagamento, statusCobrancaEfetivo(c, hoje) === "vencido"));
  };

  return (
    <div className="space-y-4">
      {pode.verPedagogicoCompleto && (
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Kpi rotulo="Taxa de resposta" valor={pct(geral.taxaResposta, 0)} detalhe={`${geral.pendentes} pendente(s)`} />
          <Kpi rotulo="Adesão atual" valor={pct(geral.adesao, 0)} destaque={semaforo(geral.adesao, p.meta_adesao, faixa)} detalhe={`meta ${pct(p.meta_adesao, 0)}`} />
          <Kpi rotulo="Projeção no prazo" valor={pct(proj.adesaoProjetada, 0)} detalhe={`≈ ${proj.simProjetado} alunos · prazo ${data(p.prazo_confirmacao)}`} destaque={proj.adesaoProjetada >= p.meta_adesao ? "verde" : "amarelo"} />
          <Kpi rotulo="Recusa" valor={pct(geral.recusa, 0)} detalhe={`${geral.nao} “Não”`} />
        </div>
      )}
      {pode.verPedagogicoCompleto && (
        <div className={`flex items-start gap-2 rounded-md p-3 text-sm ${abaixoEquilibrio || proj.simProjetado < p.minimo_alunos ? "bg-red-50 text-red-800" : "bg-accent"}`}>
          <TrendingUp className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            No ritmo atual, adesão final estimada em <strong>{pct(proj.adesaoProjetada, 0)}</strong> ({proj.simProjetado} alunos).
            {proj.simProjetado < p.minimo_alunos && <> <AlertTriangle className="inline h-4 w-4" /> Abaixo do mínimo de {p.minimo_alunos} alunos.</>}
            {pe != null && (abaixoEquilibrio
              ? <> <AlertTriangle className="inline h-4 w-4" /> Abaixo do ponto de equilíbrio ({pe} pagantes).</>
              : <> Acima do ponto de equilíbrio ({pe} pagantes).</>)}
          </span>
        </div>
      )}

      <Card>
        <CardHeader><CardTitle>Avaliação por sala</CardTitle><CardDescription>Semáforo: verde ≥ meta; amarelo até {faixa.faixaAmarela} p.p. abaixo; vermelho abaixo disso.</CardDescription></CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="tabela">
            <thead>
              <tr>
                <th>#</th><th>Sala</th>
                {pode.verPedagogicoCompleto && <><th className="text-right">Resposta</th><th className="min-w-[140px]">Adesão</th><th className="text-right">Recusa</th><th className="hidden lg:table-cell">Motivos</th><th className="text-right">Pend.</th></>}
                {pode.financeiroCompleto && <><th className="text-right">Emissão</th><th className="text-right">Vencidos</th><th className="text-right">Em aberto</th></>}
                <th className="text-right">Pagamento</th>
              </tr>
            </thead>
            <tbody>
              {[...ranking, geral].map((s, i) => {
                const sem = semaforo(s.adesao, p.meta_adesao, faixa);
                const ehGeral = s === geral;
                return (
                  <tr key={s.turma} className={ehGeral ? "bg-muted/50 font-semibold" : ""}>
                    <td>{ehGeral ? "" : i + 1}</td>
                    <td className="whitespace-nowrap">{pode.verPedagogicoCompleto && !ehGeral && <PontoSemaforo s={sem} />} {s.turma}</td>
                    {pode.verPedagogicoCompleto && (
                      <>
                        <td className="text-right">{pct(s.taxaResposta, 0)}</td>
                        <td><div className="flex items-center gap-2"><Progress value={s.adesao} cor={sem === "verde" ? "bg-ok" : sem === "amarelo" ? "bg-alerta" : "bg-erro"} /><span className="w-10 text-right text-xs">{pct(s.adesao, 0)}</span></div></td>
                        <td className="text-right">{pct(s.recusa, 0)}</td>
                        <td className="hidden text-xs text-muted-foreground lg:table-cell">{(Object.keys(s.motivos) as (keyof typeof s.motivos)[]).filter((k) => s.motivos[k]).map((k) => `${MOTIVOS_NAO[k]} ${s.motivos[k]}`).join(" · ") || "—"}</td>
                        <td className="text-right">{s.pendentes}</td>
                      </>
                    )}
                    {pode.financeiroCompleto && (
                      <>
                        <td className="text-right">{pct(s.taxaEmissao, 0)}</td>
                        <td className="text-right">{s.vencidos ? <span className="text-erro">{s.vencidos}</span> : 0}</td>
                        <td className="text-right">{moeda(s.valorAberto)}</td>
                      </>
                    )}
                    <td className="text-right">{pct(s.taxaPagamento, 0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {pode.verPedagogicoCompleto && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Evolução diária</CardTitle><CardDescription>Adesão e respostas acumuladas desde {data(abertura)}.</CardDescription></CardHeader>
            <CardContent className="h-64">
              {serie.length > 1 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={serie} margin={{ left: -20, right: 8, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
                    <XAxis dataKey="dia" fontSize={11} />
                    <YAxis domain={[0, 100]} fontSize={11} unit="%" />
                    <Tooltip formatter={(v) => pct(Number(v), 0)} />
                    <Legend />
                    <ReferenceLine y={p.meta_adesao} stroke="#faa300" strokeDasharray="4 4" label={{ value: "meta", fontSize: 10, fill: "#b87800" }} />
                    <Line type="monotone" dataKey="adesao" name="Adesão (Sim)" stroke="#242021" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="resposta" name="Responderam" stroke="#7852bc" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : <p className="text-sm text-muted-foreground">Dados insuficientes para o gráfico.</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Motivos de recusa</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {motivos.map((m) => (
                <div key={m.motivo}>
                  <div className="mb-1 flex justify-between text-sm"><span>{MOTIVOS_NAO[m.motivo]}</span><span>{m.qtd} · {pct(m.pct, 0)}</span></div>
                  <Progress value={m.pct} cor={m.motivo === "valor" && m.pct >= 30 ? "bg-erro" : "bg-marca-grafite"} />
                </div>
              ))}
              {motivos.find((m) => m.motivo === "valor" && m.pct >= 30) && (
                <p className="flex items-start gap-1 rounded bg-red-50 p-2 text-xs text-red-800"><AlertTriangle className="h-4 w-4 shrink-0" /> “Valor” é motivo relevante de recusa — considerar na precificação de futuros passeios.</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {pode.financeiroCompleto && priorizada.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Lista de cobrança priorizada</CardTitle><CardDescription>Ordenada por dias de atraso e valor.</CardDescription></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="tabela">
              <thead><tr><th>Aluno</th><th>Sala</th><th className="text-right">Valor</th><th className="text-right">Atraso</th><th /></tr></thead>
              <tbody>
                {priorizada.slice(0, 20).map((i) => {
                  const pt = partPorId.get(i.participacaoId)!;
                  return (
                    <tr key={i.participacaoId}>
                      <td>{d.alunos.get(pt.aluno_id)?.nome}</td>
                      <td>{x.turmaNome.get(pt.turma_id ?? "")}</td>
                      <td className="text-right">{moeda(i.valor)}</td>
                      <td className="text-right">{i.diasAtraso ? <span className="text-erro">{i.diasAtraso} dia(s)</span> : i.status === "nao_emitido" ? "a emitir" : "em dia"}</td>
                      <td className="text-right">{i.status !== "nao_emitido" && <Button size="sm" variant="outline" onClick={() => recado(i.participacaoId)}><ClipboardCopy /> Copiar recado</Button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {perfis.filter((pf) => pf.ver).map((pf) => <CardInsight key={pf.tarefa} titulo={pf.titulo} tarefa={pf.tarefa} regra={pf.regra} contexto={contexto} />)}
      </div>
    </div>
  );
}

function CardInsight({ titulo, tarefa, regra, contexto }: { titulo: string; tarefa: TarefaIA; regra: () => string; contexto: ContextoInsights }) {
  const [texto, setTexto] = useState<string | null>(null);
  const [fonte, setFonte] = useState<"regras" | "ia">("regras");
  const [gerando, setGerando] = useState(false);
  const atual = texto ?? regra();
  const gerar = async () => {
    setGerando(true);
    const r = await db.ia(tarefa, contexto);
    if (r) { setTexto(r); setFonte("ia"); } else { setTexto(regra()); setFonte("regras"); toast.info("IA indisponível: exibindo análise por regras."); }
    setGerando(false);
  };
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div><CardTitle>{titulo}</CardTitle><CardDescription>{fonte === "ia" ? "Gerado por IA" : "Análise automática por regras"}</CardDescription></div>
        <Button size="sm" variant="outline" onClick={gerar} disabled={gerando}><Sparkles /> {gerando ? "Gerando…" : "Insights IA"}</Button>
      </CardHeader>
      <CardContent><TextoMarkdown texto={atual} /></CardContent>
    </Card>
  );
}

