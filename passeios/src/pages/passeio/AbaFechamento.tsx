import { useEffect, useMemo, useState } from "react";
import { FileDown, Lock, Save } from "lucide-react";
import { toast } from "sonner";
import { db, mudou } from "@/data";
import type { PasseioQ } from "@/hooks/usePasseio";
import type { CustoPasseio } from "@/lib/types";
import { calcularFechamento } from "@/lib/fechamento";
import { data, hora, moeda, numero, parseMoeda, pct } from "@/lib/format";
import { somenteLeitura } from "@/lib/passeio";
import { CANAIS_RESPOSTA, FORMAS, MOTIVOS_NAO, TIPOS_CUSTO } from "@/lib/rotulos";
import { metricasPorSala, motivosAgregados } from "@/lib/metricas";
import { pdfRelatorio } from "@/lib/pdf";
import { cn } from "@/lib/utils";
import { Kpi, useConfirmar } from "@/components/comum";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { useTaxas } from "@/hooks/useTaxas";
import { termos } from "@/lib/termos";

function Desvio({ v, inverso }: { v: number | null; inverso?: boolean }) {
  if (v == null) return <span className="text-muted-foreground">—</span>;
  const ruim = inverso ? v > 0.5 : v < -0.5;
  const bom = inverso ? v < -0.5 : v > 0.5;
  return <span className={cn(ruim && "text-erro", bom && "text-ok")}>{v > 0 ? "+" : ""}{numero(v)}%</span>;
}

/** Valor realizado: vazio = ainda não lançado (o cálculo usa o previsto, mostrado como sugestão). */
function Realizado({ valor, previsto, disabled, onChange }: { valor: number | null; previsto: number; disabled?: boolean; onChange: (n: number | null) => void }) {
  const fmt = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));
  const [txt, setTxt] = useState(fmt(valor));
  useEffect(() => {
    if ((txt.trim() === "" ? null : parseMoeda(txt)) !== valor) setTxt(fmt(valor));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);
  return (
    <div className="flex items-center gap-1">
      <Input
        inputMode="decimal"
        className="h-8"
        value={txt}
        disabled={disabled}
        placeholder={numero(previsto, 2)}
        title={valor == null ? "Sem valor lançado: o fechamento usa o previsto" : undefined}
        onChange={(e) => {
          setTxt(e.target.value);
          if (e.target.value.trim() === "") return onChange(null);
          const n = parseMoeda(e.target.value);
          if (n != null) onChange(n);
        }}
      />
      {valor == null && !disabled && previsto > 0 && (
        <Button size="sm" variant="ghost" className="h-8 px-2 text-xs" onClick={() => onChange(Math.round(previsto * 100) / 100)} title="Usar o valor previsto">= prev.</Button>
      )}
    </div>
  );
}

export function AbaFechamento({ q }: { q: PasseioQ }) {
  const d = q.dados!;
  const x = q.derivados!;
  const p = d.passeio;
  const t = termos(p.tipo);
  const leitura = somenteLeitura(p);
  const { confirmar, dialogo } = useConfirmar();
  const [custos, setCustos] = useState<CustoPasseio[]>(d.custos);
  const [aprendizados, setAprendizados] = useState(p.aprendizados ?? "");
  useEffect(() => setCustos(d.custos), [d.custos]);
  useEffect(() => setAprendizados(p.aprendizados ?? ""), [p.aprendizados]);

  const taxasCfg = useTaxas();
  const f = useMemo(() => calcularFechamento(p, d.participacoes, d.cobrancas, custos, x.parametros, d.participacoes.length, undefined, taxasCfg), [p, d, custos, x.parametros, taxasCfg]);
  const setCusto = (id: string, patch: Partial<CustoPasseio>) => setCustos((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  const salvar = async (silencioso = false) => {
    try {
      for (const c of custos) {
        const a = d.custos.find((y) => y.id === c.id);
        if (a && a.valor_realizado !== c.valor_realizado) {
          await db.update("custos_passeio", { id: c.id }, { valor_realizado: c.valor_realizado });
        }
      }
      if ((p.aprendizados ?? "") !== aprendizados) await db.update("passeios", { id: p.id }, { aprendizados: aprendizados || null });
      if (!silencioso) toast.success("Fechamento salvo.");
      mudou();
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    }
  };

  const fechar = async () => {
    const semRealizado = custos.filter((c) => c.valor_realizado == null).length;
    const ok = await confirmar(`Fechar ${t.o}?`, {
      descricao: `${semRealizado ? `${semRealizado} custo(s) sem valor realizado usarão o previsto. ` : ""}Após fechar, ${t.o} fica somente leitura; só a Direção pode reabrir.`,
      acao: `Fechar ${t.nome}`,
      perigo: true,
    });
    if (!ok || !(await salvar(true))) return;
    try {
      await db.update("passeios", { id: p.id }, { status: "fechado" });
      relatorio(true); // fechou → já entrega o relatório geral (financeiro + adesão)
      toast.success(`${t.Nome} fechado. Relatório geral baixado.`);
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const relatorio = (recemFechado = false) => {
    const { salas, geral } = metricasPorSala(d.participacoes, d.cobrancas, d.todasTurmas, p.valor_final);
    const motivos = motivosAgregados(d.participacoes);
    const nao = d.participacoes.filter((pt) => pt.resposta === "nao").length;
    const canais = new Map<string, number>();
    for (const pt of d.participacoes) if (pt.resposta !== "pendente") {
      const k = pt.canal_resposta ? CANAIS_RESPOSTA[pt.canal_resposta] : "Não informado";
      canais.set(k, (canais.get(k) ?? 0) + 1);
    }
    const manuais = d.participacoes.filter((pt) => pt.origem_resposta === "manual").length;
    const respondidos = geral.sim + geral.nao;
    const presentesPct = f.confirmados ? (f.presentes / f.confirmados) * 100 : 0;
    const enviados = d.comunicados.filter((c) => c.status === "enviado").length;
    const fmtComp = (item: string, v: number) => (item === "Alunos" ? numero(v, 0) : item.includes("%") ? pct(v) : moeda(v));

    pdfRelatorio(
      `Relatório de fechamento — ${p.nome}`,
      [
        `${t.Nome} · ${p.destino} · ${data(p.data)}${p.hora_saida ? ` · ${hora(p.hora_saida)}–${hora(p.hora_retorno)}` : ""} · valor ${moeda(p.valor_final)}`,
        `Status: ${recemFechado ? `fechado em ${new Date().toLocaleDateString("pt-BR")}` : p.status === "fechado" ? `fechado em ${p.fechado_em ? new Date(p.fechado_em).toLocaleDateString("pt-BR") : "—"}` : "em fechamento"} · meta de adesão ${pct(p.meta_adesao, 0)}`,
      ],
      [
        {
          titulo: "Adesão e participação por série",
          head: ["Série", "Alunos", "Sim", "Não", "Sem resposta", "Adesão", "Pagos", "Participantes"],
          body: [
            ...salas.map((m) => [m.turma, m.total, m.sim, m.nao, m.pendentes, pct(m.adesao, 0), m.pagos, m.presentes]),
            ["TOTAL", geral.total, geral.sim, geral.nao, geral.pendentes, pct(geral.adesao, 0), geral.pagos, geral.presentes],
          ],
        },
        {
          titulo: "Respostas: canal e origem",
          head: ["Por onde a família respondeu", "Qtd", "% das respostas"],
          body: [
            ...[...canais.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v, pct(respondidos ? (v / respondidos) * 100 : 0, 0)]),
            ["Alterações manuais (Coordenação/Financeiro)", manuais, pct(respondidos ? (manuais / respondidos) * 100 : 0, 0)],
          ],
        },
        ...(motivos.length ? [{
          titulo: `Motivos do Não (${nao} recusa(s))`,
          head: ["Motivo", "Qtd", "% das recusas"],
          body: motivos.map((m) => [MOTIVOS_NAO[m.motivo], m.qtd, pct(m.pct, 0)]),
        }] : []),
        ...(d.planos.length ? [{
          titulo: "Adesão por plano",
          head: ["Plano", "Preço", "Alunos", "% dos confirmados", "Pagos", "Recebido"],
          body: [
            ...d.planos.map((pl) => {
              const pts = d.participacoes.filter((pt) => pt.resposta === "sim" && pt.plano_id === pl.id);
              const cobs = pts.map((pt) => x.cobPorPart.get(pt.id)).filter((c) => c?.status === "pago");
              return [pl.nome, moeda(pl.valor), pts.length, pct(f.confirmados ? (pts.length / f.confirmados) * 100 : 0, 0), cobs.length, moeda(cobs.reduce((s2, c) => s2 + Number(c!.valor_pago ?? c!.valor ?? 0), 0))];
            }),
            ["Sem plano informado", "—", d.participacoes.filter((pt) => pt.resposta === "sim" && !pt.plano_id).length, "", "", ""],
          ],
        }] : []),
        {
          titulo: "Participação e pagamentos",
          head: ["Confirmados", "Participantes", "Pagantes", "Isentos", "Inadimplentes", "Reembolsos"],
          body: [[f.confirmados, `${f.presentes} (${pct(presentesPct, 0)})`, f.pagantes, f.isentos, `${f.inadimplentes} (${moeda(f.valorInadimplente)})`, `${f.reembolsos} (${moeda(f.valorReembolsado)})`]],
        },
        {
          titulo: "Recebimentos por forma de pagamento",
          head: ["Forma", "Pagamentos", "Recebido", "Taxas", "Líquido"],
          body: [
            ...f.porForma.map((pf) => [pf.forma === "nao_informada" ? "Não informada" : FORMAS[pf.forma], pf.qtd, moeda(pf.recebido), moeda(pf.taxas), moeda(pf.recebido - pf.taxas)]),
            ["TOTAL", f.porForma.reduce((a, b) => a + b.qtd, 0), moeda(f.receitaBruta), moeda(f.taxas), moeda(f.receitaBruta - f.taxas)],
          ],
        },
        {
          titulo: "Resultado financeiro",
          head: ["Receita bruta", "Taxas", "Impostos", "Receita líquida", "Custo total", "Lucro", "Margem", "Por aluno"],
          body: [[moeda(f.receitaBruta), moeda(f.taxas), moeda(f.impostos), moeda(f.receitaLiquida), moeda(f.custoTotal), moeda(f.lucro), pct(f.margem), moeda(f.resultadoPorAluno)]],
        },
        {
          titulo: "Custos: previsto × realizado",
          head: ["Item", "Tipo", "Previsto", "Realizado", "Desvio"],
          body: [
            ...f.custos.map((l) => [l.custo.categoria, TIPOS_CUSTO[l.custo.tipo], moeda(l.previsto), moeda(l.realizado), l.desvioPct == null ? "—" : `${numero(l.desvioPct)}%`]),
            ["TOTAL", "", moeda(f.custos.reduce((a, l) => a + l.previsto, 0)), moeda(f.custoTotal), ""],
          ],
        },
        {
          titulo: "Planejado (precificação) × realizado",
          head: ["Item", "Planejado", "Realizado", "Desvio"],
          body: f.comparativo.map((c) => [c.item, fmtComp(c.item, c.previsto), fmtComp(c.item, c.realizado), c.desvioPct == null ? "—" : `${numero(c.desvioPct)}%`]),
        },
        {
          titulo: "Comunicação",
          head: ["Comunicados enviados", "Dispensados", "Pendentes"],
          body: [[enviados, d.comunicados.filter((c) => c.status === "dispensado").length, d.comunicados.length - enviados - d.comunicados.filter((c) => c.status === "dispensado").length]],
        },
      ],
      { titulo: `Aprendizados para o próximo ${t.nome}`, texto: aprendizados },
      `fechamento_${p.nome}.pdf`.replace(/\s+/g, "_"),
      [
        ["Alunos convidados", String(geral.total)],
        ["Adesão", pct(geral.adesao, 0)],
        ["Confirmados", String(f.confirmados)],
        ["Participantes", `${f.presentes} (${pct(presentesPct, 0)})`],
        ["Receita bruta", moeda(f.receitaBruta)],
        ["Custo total", moeda(f.custoTotal)],
        ["Lucro", moeda(f.lucro)],
        ["Margem", pct(f.margem)],
      ],
    );
  };

  return (
    <div className="space-y-4">
      {dialogo}
      {leitura && <div className="flex items-center gap-2 rounded-md bg-muted p-3 text-sm"><Lock className="h-4 w-4" /> {t.Nome} fechado — somente leitura. Use “Alterar status” para reabrir.</div>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Kpi rotulo="Participantes" valor={f.presentes} detalhe={`de ${f.confirmados} confirmados`} />
        <Kpi rotulo="Pagantes" valor={f.pagantes} />
        <Kpi rotulo="Isentos" valor={f.isentos} />
        <Kpi rotulo="Inadimplentes" valor={f.inadimplentes} detalhe={moeda(f.valorInadimplente)} destaque={f.inadimplentes ? "vermelho" : undefined} />
        <Kpi rotulo="Reembolsos" valor={f.reembolsos} detalhe={moeda(f.valorReembolsado)} />
        <Kpi rotulo="Resultado/aluno" valor={moeda(f.resultadoPorAluno)} destaque={f.resultadoPorAluno >= 0 ? "verde" : "vermelho"} />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-6">
        <Kpi rotulo="Receita bruta" valor={moeda(f.receitaBruta)} />
        <Kpi rotulo="Taxas reais" valor={moeda(f.taxas)} />
        <Kpi rotulo="Impostos" valor={moeda(f.impostos)} />
        <Kpi rotulo="Receita líquida" valor={moeda(f.receitaLiquida)} />
        <Kpi rotulo="Lucro" valor={moeda(f.lucro)} destaque={f.lucro >= 0 ? "verde" : "vermelho"} />
        <Kpi rotulo="Margem" valor={pct(f.margem)} destaque={f.margem >= 0 ? "verde" : "vermelho"} />
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader><CardTitle>Custos realizados</CardTitle><CardDescription>Previsto calculado com a adesão estimada da precificação.</CardDescription></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="tabela">
              <thead><tr><th>Item</th><th className="text-right">Previsto</th><th className="w-44">Realizado (R$)</th><th className="text-right">Desvio</th></tr></thead>
              <tbody>
                {f.custos.map((l) => (
                  <tr key={l.custo.id}>
                    <td><div className="font-medium">{l.custo.categoria}</div><div className="text-xs text-muted-foreground">{TIPOS_CUSTO[l.custo.tipo]}</div></td>
                    <td className="text-right">{moeda(l.previsto)}</td>
                    <td>
                      <Realizado valor={l.custo.valor_realizado} previsto={l.previsto} disabled={leitura} onChange={(n) => setCusto(l.custo.id, { valor_realizado: n })} />
                    </td>
                    <td className="text-right"><Desvio v={l.desvioPct} inverso /></td>
                  </tr>
                ))}
                {!f.custos.length && <tr><td colSpan={4} className="text-center text-muted-foreground">Sem custos cadastrados na precificação.</td></tr>}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader><CardTitle>Previsto × realizado</CardTitle></CardHeader>
          <CardContent>
            <table className="tabela">
              <thead><tr><th>Item</th><th className="text-right">Previsto</th><th className="text-right">Realizado</th><th className="text-right">Desvio</th></tr></thead>
              <tbody>
                {f.comparativo.map((c) => {
                  const fmt = (v: number) => (c.item === "Alunos" ? numero(v, 0) : c.item.includes("%") ? pct(v) : moeda(v));
                  return (
                    <tr key={c.item}>
                      <td>{c.item}</td>
                      <td className="whitespace-nowrap text-right">{fmt(c.previsto)}</td>
                      <td className="whitespace-nowrap text-right font-medium">{fmt(c.realizado)}</td>
                      <td className="text-right"><Desvio v={c.desvioPct} inverso={c.item === "Custo total"} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Aprendizados para o próximo {t.nome}</CardTitle></CardHeader>
        <CardContent>
          <Textarea rows={4} value={aprendizados} disabled={leitura} onChange={(e) => setAprendizados(e.target.value)} placeholder="O que funcionou, o que ajustar (horários, fornecedores, comunicação, preço)…" />
        </CardContent>
      </Card>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => relatorio()}><FileDown /> Relatório geral (PDF)</Button>
        {!leitura && <Button variant="outline" onClick={() => salvar()}><Save /> Salvar</Button>}
        {!leitura && <Button variant="destructive" onClick={fechar}><Lock /> Fechar {t.nome}</Button>}
      </div>
    </div>
  );
}
