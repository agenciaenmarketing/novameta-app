import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Download } from "lucide-react";
import { useB } from "@/data";
import { agReceb, agVendas, deslocarRef, periodo, resumoItens, ROTULO_ANTERIOR, totV, variacao, pagInfo } from "@/lib/dominio";
import { exportarPainel } from "@/lib/relatorios";
import { fDias, hoje, hora, moeda, num, nVenda, pct, r2 } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BarrasHorizontais, ColunasEmpilhadas, Legenda, Mistura } from "@/components/Graficos";
import { PeriodoPicker, type PeriodoSel } from "@/components/PeriodoPicker";
import { Cabecalho, Kpi, Kpis, Secao, Selo, TabelaCard, Tam, Vazio } from "@/components/comum";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function Painel() {
  const { base, calc } = useB();
  const nav = useNavigate();
  const [p, setP] = useState<PeriodoSel>({ gran: "mes", ref: hoje().slice(0, 7) });
  const per = useMemo(() => periodo(p), [p]);
  const ant = useMemo(() => periodo({ gran: p.gran, ref: deslocarRef(p, -1) }), [p]);
  const A = useMemo(() => agVendas(base, per), [base, per]);
  const B = useMemo(() => agVendas(base, ant), [base, ant]);
  const R = useMemo(() => agReceb(base, per), [base, per]);
  const RB = useMemo(() => agReceb(base, ant), [base, ant]);
  const rot = ROTULO_ANTERIOR[p.gran];
  const prz = calc.prz;

  const avisos = [
    { n: prz.atrasadas.length, t: `encomenda(s) aguardando há mais de ${prz.prazo} dias`, grave: true, ir: "/encomendas?filtro=aguardando" },
    { n: prz.poAtrasados.length, t: "pedido(s) ao fornecedor atrasado(s)", grave: true, ir: "/compras?aba=pedidos" },
    { n: prz.paradas.length, t: `encomenda(s) prontas há mais de ${prz.prazoRet} dias sem retirada`, grave: false, ir: "/encomendas?filtro=separado" },
    { n: calc.abaixoMin, t: "tamanho(s) abaixo do estoque mínimo", grave: false, ir: "/compras" },
    { n: calc.contasVencidas.length, t: "conta(s) a pagar vencida(s)", grave: true, ir: "/financeiro" },
    { n: calc.aReceber > 0 ? 1 : 0, v: moeda(calc.aReceber), t: "a receber de responsáveis", grave: false, ir: "/historico?pag=pendentes&per=tudo" },
  ].filter((a) => a.n > 0);

  const dados = per.buckets.map((b) => {
    const x = A.buckets.get(b.key) ?? { p: 0, e: 0, n: 0 };
    return { label: b.label, full: b.full, p: r2(x.p), e: r2(x.e), extra: x.n ? `${x.n} pedido(s)` : null };
  });
  const formas = [...R.formas.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ rotulo: k, v }));
  const top = [...A.prod.values()].sort((a, b) => b.receita - a.receita).slice(0, 10);
  const canais = new Map<string, number>();
  for (const v of A.vs) canais.set(v.canal, (canais.get(v.canal) ?? 0) + totV(v));
  const dV = variacao(A.total, B.total, rot), dR = variacao(R.total, RB.total, rot), dN = variacao(A.n, B.n, rot), dT = variacao(A.ticket, B.ticket, rot), dP = variacao(A.pecas, B.pecas, rot);

  return (
    <>
      <Cabecalho
        titulo="Painel da Direção"
        descricao={<>Vendas efetivadas, recebimentos e o que está atrasado. Período: <b className="text-foreground">{per.label}</b>.</>}
        acoes={<><PeriodoPicker p={p} set={setP} /><Button variant="marca" onClick={() => exportarPainel(base, per, calc.userMap, true)}><Download /> Exportar Excel</Button></>}
      />
      <Secao titulo="Avisos" detalhe="situação de hoje" className="mt-2">
        {!avisos.length ? (
          <Card className="flex items-center gap-3 p-4"><CheckCircle2 className="h-6 w-6 text-ok" /><div><p className="font-semibold">Tudo em dia</p><p className="text-sm text-muted-foreground">Sem encomendas ou pedidos atrasados.</p></div></Card>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {avisos.map((a) => (
              <button key={a.t} onClick={() => nav(a.ir)} className={cn("flex items-center gap-3 rounded-lg border border-l-4 bg-card p-3 text-left transition hover:shadow-sm", a.grave ? "border-l-erro" : "border-l-alerta")}>
                <AlertTriangle className={cn("h-5 w-5 shrink-0", a.grave ? "text-erro" : "text-alerta")} />
                <div><p className="text-lg font-semibold leading-tight">{a.v ?? num(a.n)}</p><p className="text-sm text-muted-foreground">{a.t}</p></div>
              </button>
            ))}
          </div>
        )}
      </Secao>
      <Kpis className="mt-6">
        <Kpi rotulo="Vendas efetivadas" valor={moeda(A.total)} detalhe={dV.d} tom={dV.tom} />
        <Kpi rotulo="Recebido no período" valor={moeda(R.total)} detalhe={dR.d} tom={dR.tom} />
        <Kpi rotulo="Pedidos" valor={num(A.n)} detalhe={dN.d} tom={dN.tom} />
        <Kpi rotulo="Peças vendidas" valor={num(A.pecas)} detalhe={dP.d} tom={dP.tom} />
        <Kpi rotulo="Ticket médio" valor={moeda(A.ticket)} detalhe={dT.d} tom={dT.tom} />
      </Kpis>
      <Card className="mt-6 space-y-3 p-4">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="font-semibold">Vendas por {p.gran === "ano" ? "mês" : p.gran === "mes" ? "dia" : "hora"}</h2>
          <span className="text-xs text-muted-foreground">valor das vendas efetivadas, por tipo</span>
          <div className="ml-auto"><Legenda /></div>
        </div>
        {A.n ? <ColunasEmpilhadas dados={dados} /> : <Vazio titulo="Nenhuma venda neste período" />}
      </Card>
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="space-y-3 p-4">
          <div><h2 className="font-semibold">Formas de pagamento</h2><p className="text-xs text-muted-foreground">valores recebidos no período</p></div>
          {formas.length ? <BarrasHorizontais linhas={formas} /> : <p className="text-sm text-muted-foreground">Nenhum recebimento no período.</p>}
        </Card>
        <Card className="space-y-3 p-4">
          <div><h2 className="font-semibold">Onde o pedido foi feito</h2><p className="text-xs text-muted-foreground">valor vendido por canal</p></div>
          {canais.size ? <BarrasHorizontais linhas={[...canais].sort((a, b) => b[1] - a[1]).map(([rotulo, v]) => ({ rotulo, v }))} /> : <p className="text-sm text-muted-foreground">Sem vendas no período.</p>}
        </Card>
        <Card className="space-y-3 p-4">
          <h2 className="font-semibold">Pronta entrega × encomenda</h2>
          <Mistura a={A.pronta} b={A.enc} />
          <p className="text-xs text-muted-foreground">{num(A.pP)} peças de pronta entrega · {num(A.pE)} peças por encomenda</p>
          <div className="grid grid-cols-2 gap-2">
            <Kpi rotulo="Encomenda até o aluno" valor={fDias(prz.mediaEntregar)} />
            <Kpi rotulo="Pedido ao fornecedor" valor={fDias(prz.leadMedio)} />
          </div>
        </Card>
      </div>
      <Secao titulo="Produtos mais vendidos" detalhe={per.label}>
        {!top.length ? <Vazio titulo="Sem vendas no período" /> : (
          <TabelaCard>
            <table className="tabela">
              <thead><tr><th>Produto</th><th>Tamanhos mais vendidos</th><th className="n">Peças</th><th className="n">Receita</th><th className="n">Participação</th></tr></thead>
              <tbody>
                {top.map((x) => (
                  <tr key={x.id}>
                    <td><b>{x.nome}</b><span className="sub">{x.cat}</span></td>
                    <td><div className="flex flex-wrap gap-2">{Object.entries(x.tams).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t, q]) => <span key={t} className="flex items-center gap-1 text-xs"><Tam t={t} />{q}</span>)}</div></td>
                    <td className="n">{num(x.pecas)}</td><td className="n font-semibold">{moeda(x.receita)}</td><td className="n">{pct(x.receita, A.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TabelaCard>
        )}
      </Secao>
      {p.gran === "dia" && A.vs.length > 0 && (
        <Secao titulo="Vendas do dia">
          <TabelaCard>
            <table className="tabela">
              <thead><tr><th>Hora</th><th>Nº</th><th>Aluno</th><th>Itens</th><th className="n">Total</th><th>Pagamento</th></tr></thead>
              <tbody>{[...A.vs].sort((a, b) => a.data.localeCompare(b.data)).map((v) => <tr key={v.id}><td>{hora(v.data)}</td><td className="numtag">{nVenda(v.numero)}</td><td>{v.aluno_nome}</td><td className="text-xs">{resumoItens(v)}</td><td className="n">{moeda(totV(v))}</td><td><Selo e={pagInfo(v)} /></td></tr>)}</tbody>
            </table>
          </TabelaCard>
        </Secao>
      )}
    </>
  );
}
