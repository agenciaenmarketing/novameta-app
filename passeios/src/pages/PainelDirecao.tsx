import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Download, FileText, ListOrdered, TrendingUp } from "lucide-react";
import { db, useDados } from "@/data";
import type { Segmento, TipoAtividade } from "@/lib/types";
import { useTaxas } from "@/hooks/useTaxas";
import { agruparDre, dreEvento, somarDre, type DreEvento, type DreTotais } from "@/lib/dre";
import { data, moeda, pct } from "@/lib/format";
import { SEGMENTOS } from "@/lib/rotulos";
import { termos, TIPOS_ATIVIDADE } from "@/lib/termos";
import { exportar } from "@/lib/exportar";
import { pdfRelatorio } from "@/lib/pdf";
import { Cabecalho, Carregando, Erro, Kpi, Vazio } from "@/components/comum";
import { BadgeStatus } from "@/components/StatusPasseio";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Campo, Input, Select } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { categoria } from "./Passeios";

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
/** DRE consolidado oficial a partir deste ano (anos anteriores aparecem como referência). */
export const ANO_DRE = 2027;

type Visao = "mes" | "categoria" | "evento";

export default function PainelDirecao() {
  const anoAtual = new Date().getFullYear();
  const [ano, setAno] = useState(Math.max(anoAtual, 0));
  const [segmento, setSegmento] = useState<"" | Segmento>("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [tipo, setTipo] = useState<"" | TipoAtividade>("");
  const [tag, setTag] = useState("");
  const [visao, setVisao] = useState<Visao>("mes");
  const taxas = useTaxas();

  const { dados, carregando, erro } = useDados(async () => {
    const [passeios, pts, turmas, parts, cobs, custos, params] = await Promise.all([
      db.select("passeios"), db.select("passeio_turmas"), db.select("turmas"), db.select("participacoes"),
      db.select("cobrancas"), db.select("custos_passeio"), db.select("parametros_precificacao"),
    ]);
    return { passeios, pts, turmas, parts, cobs, custos, params };
  });

  const tags = useMemo(() => [...new Set((dados?.passeios ?? []).flatMap((p) => p.tags ?? []))].sort(), [dados]);

  const linhas = useMemo(() => {
    if (!dados) return [];
    const segTurma = new Map(dados.turmas.map((t) => [t.id, t.segmento]));
    return dados.passeios
      .filter((p) => Number(p.data.slice(0, 4)) === ano && (!de || p.data >= de) && (!ate || p.data <= ate))
      .filter((p) => !tipo || categoria(p) === tipo)
      .filter((p) => !tag || (p.tags ?? []).includes(tag))
      .filter((p) => !segmento || dados.pts.some((pt) => pt.passeio_id === p.id && segTurma.get(pt.turma_id) === segmento))
      .sort((a, b) => a.data.localeCompare(b.data))
      .map((p) => {
        const parts = dados.parts.filter((x) => x.passeio_id === p.id);
        const dre = dreEvento(p, parts, dados.cobs.filter((x) => x.passeio_id === p.id), dados.custos.filter((x) => x.passeio_id === p.id), dados.params.find((x) => x.passeio_id === p.id), taxas);
        const sim = parts.filter((x) => x.resposta === "sim").length;
        const segs = [...new Set(dados.pts.filter((pt) => pt.passeio_id === p.id).map((pt) => segTurma.get(pt.turma_id)).filter(Boolean))] as Segmento[];
        return { p, dre, adesao: parts.length ? (sim / parts.length) * 100 : 0, sim, total: parts.length, segs };
      });
  }, [dados, ano, segmento, de, ate, tipo, tag, taxas]);

  if (carregando) return <Carregando />;
  if (erro) return <Erro msg={erro} />;

  const validos = linhas.filter((l) => l.p.status !== "cancelado");
  const tot = somarDre(validos.map((l) => l.dre));
  const adesaoMedia = validos.length ? validos.reduce((s, l) => s + l.adesao, 0) / validos.length : 0;
  const anos = [...new Set((dados?.passeios ?? []).map((p) => Number(p.data.slice(0, 4))).concat(anoAtual, ANO_DRE))].sort((a, b) => b - a);

  const dres = validos.map((l) => l.dre);
  const colunas: { chave: string; rotulo: string; total: DreTotais }[] =
    visao === "mes"
      ? agruparDre(dres, (l) => String(l.mes), MESES.map((_, i) => String(i + 1))).map((g) => ({ ...g, rotulo: MESES[Number(g.chave) - 1] })).filter((g) => g.total.eventos > 0)
      : visao === "categoria"
        ? agruparDre(dres, (l) => categoria(l.passeio), Object.keys(TIPOS_ATIVIDADE)).filter((g) => g.total.eventos > 0).map((g) => ({ ...g, rotulo: TIPOS_ATIVIDADE[g.chave as TipoAtividade] }))
        : dres.map((l: DreEvento) => ({ chave: l.passeio.id, rotulo: l.passeio.nome, total: somarDre([l]) }));
  const itensCusto = [...tot.custos.entries()].sort((a, b) => b[1] - a[1]);

  const linhasDre: { rotulo: string; valor: (t: DreTotais) => number; tipo?: "sub" | "total" | "neg" | "info" }[] = [
    { rotulo: "Receita faturada (confirmados)", valor: (t) => t.faturado },
    { rotulo: "(−) Isenções e bolsas", valor: (t) => -t.isencoes, tipo: "neg" },
    { rotulo: "(−) A receber / inadimplência", valor: (t) => -t.aReceber, tipo: "neg" },
    { rotulo: "(=) Receita recebida", valor: (t) => t.recebido, tipo: "sub" },
    { rotulo: "(−) Taxas de pagamento", valor: (t) => -t.taxas, tipo: "neg" },
    { rotulo: "(−) Impostos", valor: (t) => -t.impostos, tipo: "neg" },
    { rotulo: "(=) Receita líquida", valor: (t) => t.liquida, tipo: "sub" },
    ...itensCusto.map(([k]) => ({ rotulo: `(−) ${k}`, valor: (t: DreTotais) => -(t.custos.get(k) ?? 0), tipo: "neg" as const })),
    { rotulo: "(=) Custos totais", valor: (t) => -t.custoTotal, tipo: "sub" },
    { rotulo: "(=) RESULTADO", valor: (t) => t.resultado, tipo: "total" },
    { rotulo: "Margem sobre o recebido", valor: (t) => (t.recebido ? (t.resultado / t.recebido) * 100 : 0), tipo: "info" },
    { rotulo: "Alunos confirmados", valor: (t) => t.alunos, tipo: "info" },
  ];
  const fmt = (r: (typeof linhasDre)[number], v: number) => ((v = Math.abs(v) < 0.005 ? 0 : v), r.rotulo.startsWith("Margem") ? pct(v) : r.rotulo.startsWith("Alunos") ? String(v) : moeda(v));

  const exportarDre = () => exportar(`dre_${ano}`, linhasDre.map((r) => ({
    Linha: r.rotulo, Total: Math.round(r.valor(tot) * 100) / 100,
    ...Object.fromEntries(colunas.map((c) => [c.rotulo, Math.round(r.valor(c.total) * 100) / 100])),
  })));
  const pdfDre = () => pdfRelatorio(`DRE dos eventos — ${ano}`, [`Nova Meta Eventos · ${validos.length} evento(s)`], [
    { titulo: "Resultado do ano", head: ["Linha", "Total"], body: linhasDre.map((r) => [r.rotulo, fmt(r, r.valor(tot))]) },
    {
      titulo: visao === "mes" ? "Por mês" : visao === "categoria" ? "Por categoria" : "Por evento",
      head: ["", "Recebido", "Custos", "Resultado", "Margem"],
      body: colunas.map((c) => [c.rotulo, moeda(c.total.recebido), moeda(c.total.custoTotal), moeda(c.total.resultado), pct(c.total.recebido ? (c.total.resultado / c.total.recebido) * 100 : 0)]),
    },
  ], null, `dre_${ano}.pdf`, [
    ["Recebido", moeda(tot.recebido)], ["Custos", moeda(tot.custoTotal)], ["Resultado", moeda(tot.resultado)],
    ["Margem", pct(tot.recebido ? (tot.resultado / tot.recebido) * 100 : 0)],
  ]);

  return (
    <>
      <Cabecalho titulo="Relatórios" descricao="Resultado de cada evento e o DRE do ano: quanto entrou, quanto saiu e quanto sobrou." />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Campo rotulo="Ano"><Select value={ano} onChange={(e) => setAno(Number(e.target.value))}>{anos.map((a) => <option key={a} value={a}>{a}</option>)}</Select></Campo>
        <Campo rotulo="Categoria">
          <Select value={tipo} onChange={(e) => setTipo(e.target.value as "" | TipoAtividade)}>
            <option value="">Todas</option>
            {Object.entries(TIPOS_ATIVIDADE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Campo>
        <Campo rotulo="Etiqueta">
          <Select value={tag} onChange={(e) => setTag(e.target.value)}>
            <option value="">Todas</option>
            {tags.map((t) => <option key={t} value={t}>#{t}</option>)}
          </Select>
        </Campo>
        <Campo rotulo="Segmento">
          <Select value={segmento} onChange={(e) => setSegmento(e.target.value as Segmento | "")}>
            <option value="">Todos</option>
            {Object.entries(SEGMENTOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Campo>
        <Campo rotulo="De"><Input type="date" value={de} onChange={(e) => setDe(e.target.value)} /></Campo>
        <Campo rotulo="Até"><Input type="date" value={ate} onChange={(e) => setAte(e.target.value)} /></Campo>
      </div>
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-5">
        <Kpi rotulo="Eventos" valor={validos.length} detalhe={`${linhas.length - validos.length} cancelado(s)`} />
        <Kpi rotulo="Alunos confirmados" valor={tot.alunos} detalhe={`adesão média ${pct(adesaoMedia, 0)}`} />
        <Kpi rotulo="Recebido no ano" valor={moeda(tot.recebido)} detalhe={tot.aReceber ? `${moeda(tot.aReceber)} a receber` : undefined} destaque="verde" />
        <Kpi rotulo="Custos no ano" valor={moeda(tot.custoTotal)} />
        <Kpi rotulo="Resultado do ano" valor={moeda(tot.resultado)} detalhe={tot.recebido ? `margem ${pct((tot.resultado / tot.recebido) * 100)}` : undefined} destaque={tot.resultado >= 0 ? "verde" : "vermelho"} />
      </div>

      <Tabs defaultValue="dre">
        <TabsList>
          <TabsTrigger value="dre"><TrendingUp /> DRE do ano</TabsTrigger>
          <TabsTrigger value="eventos"><ListOrdered /> Por evento</TabsTrigger>
        </TabsList>

        <TabsContent value="dre">
          {ano < ANO_DRE && (
            <p className="mb-3 rounded-md border border-dashed p-2 text-xs text-muted-foreground">O DRE consolidado passa a valer a partir de {ANO_DRE}. Anos anteriores aparecem só como referência.</p>
          )}
          {!validos.length ? <Vazio titulo={`Nenhum evento em ${ano}`} /> : (
            <Card>
              <CardHeader className="flex-row flex-wrap items-end justify-between gap-3">
                <div>
                  <CardTitle>DRE dos eventos — {ano}</CardTitle>
                  <CardDescription>Eventos ainda não fechados entram com o recebido até agora e custos realizados (ou previstos, quando ainda não lançados).</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <div className="inline-flex overflow-hidden rounded-md border text-xs font-semibold">
                    {([["mes", "Por mês"], ["categoria", "Por categoria"], ["evento", "Por evento"]] as const).map(([v, r]) => (
                      <button key={v} type="button" aria-pressed={visao === v} onClick={() => setVisao(v)} className={cn("px-3 py-1.5", visao === v ? "bg-marca-grafite text-white" : "bg-card hover:bg-muted")}>{r}</button>
                    ))}
                  </div>
                  <Button size="sm" variant="outline" onClick={exportarDre}><Download /> Excel</Button>
                  <Button size="sm" variant="outline" onClick={pdfDre}><FileText /> PDF</Button>
                </div>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="tabela">
                  <thead><tr><th className="sticky left-0 bg-muted">Linha</th><th className="text-right">Total</th>{colunas.map((c) => <th key={c.chave} className="text-right">{c.rotulo}</th>)}</tr></thead>
                  <tbody>
                    {linhasDre.map((r) => (
                      <tr key={r.rotulo} className={cn(r.tipo === "sub" && "font-semibold", r.tipo === "total" && "bg-accent font-bold", r.tipo === "info" && "text-muted-foreground")}>
                        <td className="sticky left-0 whitespace-nowrap bg-card">{r.rotulo}</td>
                        {[tot, ...colunas.map((c) => c.total)].map((t, i) => {
                          const v = r.valor(t);
                          return <td key={i} className={cn("text-right tabular-nums whitespace-nowrap", r.tipo !== "info" && v < 0 && r.tipo === "total" && "text-erro")}>{fmt(r, v)}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="eventos">
          {!linhas.length ? <Vazio titulo="Nenhum evento no período" /> : (
            <Card className="overflow-x-auto">
              <div className="flex justify-end p-3">
                <Button size="sm" variant="outline" onClick={() => exportar(`eventos_${ano}`, linhas.map((l) => ({ Nome: l.p.nome, Categoria: TIPOS_ATIVIDADE[categoria(l.p)], Etiquetas: (l.p.tags ?? []).join(", "), Data: data(l.p.data), Status: l.p.status, Segmentos: l.segs.map((s) => SEGMENTOS[s]).join(", "), "Adesão %": Math.round(l.adesao), Confirmados: l.sim, Recebido: l.dre.recebido, "A receber": l.dre.aReceber, Custos: Math.round(l.dre.custoTotal * 100) / 100, Resultado: Math.round(l.dre.resultado * 100) / 100, "Margem %": l.dre.recebido ? Math.round((l.dre.resultado / l.dre.recebido) * 1000) / 10 : 0 })))}><Download /> Excel</Button>
              </div>
              <table className="tabela">
                <thead><tr><th>Evento</th><th>Data</th><th>Status</th><th className="hidden md:table-cell">Segmentos</th><th className="text-right">Adesão</th><th className="text-right">Recebido</th><th className="text-right">Custos</th><th className="text-right">Resultado</th><th className="text-right">Margem</th></tr></thead>
                <tbody>
                  {linhas.map((l) => (
                    <tr key={l.p.id}>
                      <td><Link to={`/passeios/${l.p.id}`} className="font-medium hover:underline">{termos(categoria(l.p)).emoji} {l.p.nome}</Link><div className="text-xs text-muted-foreground">{TIPOS_ATIVIDADE[categoria(l.p)]}{(l.p.tags ?? []).map((t) => ` · #${t}`).join("")}</div></td>
                      <td>{data(l.p.data)}</td>
                      <td><BadgeStatus status={l.p.status} /></td>
                      <td className="hidden text-xs md:table-cell">{l.segs.map((s) => SEGMENTOS[s]).join(", ")}</td>
                      <td className="text-right">{pct(l.adesao, 0)}</td>
                      <td className="text-right">{moeda(l.dre.recebido)}</td>
                      <td className="text-right">{moeda(l.dre.custoTotal)}</td>
                      <td className={`text-right font-medium ${l.dre.resultado < 0 ? "text-erro" : ""}`}>{moeda(l.dre.resultado)}</td>
                      <td className="text-right">{pct(l.dre.recebido ? (l.dre.resultado / l.dre.recebido) * 100 : 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="p-3 text-xs text-muted-foreground">Para os ainda não fechados, resultado e margem são parciais (recebido até agora − custos realizados ou previstos).</p>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}
