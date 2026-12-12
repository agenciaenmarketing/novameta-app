import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useB } from "@/data";
import { MESES, MESES_L } from "@/lib/constantes";
import { agVendas, calcPrazos, faltaPO, media, periodo, soma } from "@/lib/dominio";
import { addDias, dayKey, diffDias, fDias, hoje, num, nPedido, nVenda, pad, pct } from "@/lib/format";
import { BarrasHorizontais, ColunasEmpilhadas, Legenda, Mistura } from "@/components/Graficos";
import { Cabecalho, Kpi, Kpis, Secao, TabelaCard, Tam, Vazio } from "@/components/comum";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";

export default function Prazos() {
  const { base, calc } = useB();
  const nav = useNavigate();
  const [jan, setJan] = useState("90");
  const H = hoje();
  const desde = jan === "tudo" ? null : addDias(H, -+jan);
  const P = useMemo(() => calcPrazos(base, desde, H), [base, desde, H]);
  const meses = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - (5 - i));
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  });
  const mix = meses.map((m) => {
    const A = agVendas(base, periodo({ gran: "mes", ref: m }));
    return { label: MESES[+m.slice(5) - 1], full: `${MESES_L[+m.slice(5) - 1]} de ${m.slice(0, 4)}`, p: A.pP, e: A.pE, vp: A.pronta, ve: A.enc };
  });
  const tP = soma(mix, (m) => m.p), tE = soma(mix, (m) => m.e);
  const porMes = meses.map((m) => {
    const xs = P.enc.filter((e) => e.it.status === "entregue" && e.it.entregue_em && dayKey(e.it.entregue_em).startsWith(m)).map((e) => diffDias(e.v.data, e.it.entregue_em));
    return { m, n: xs.length, med: media(xs) };
  });
  const prz = calc.prz;

  return (
    <>
      <Cabecalho
        titulo="Prazos e entregas"
        descricao="Quanto tempo as encomendas levam para chegar ao aluno, como cada fornecedor está cumprindo os prazos e quanto vendemos de pronta entrega."
        acoes={<Select className="w-48" value={jan} onChange={(e) => setJan(e.target.value)}><option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option><option value="365">Últimos 12 meses</option><option value="tudo">Desde o início</option></Select>}
      />
      <Kpis>
        <Kpi rotulo="Encomenda: venda até chegar" valor={fDias(P.mediaChegar)} detalhe="média" />
        <Kpi rotulo="Encomenda: venda até o aluno" valor={fDias(P.mediaEntregar)} detalhe={P.nEntregues ? `${pct(P.noPrazo, P.nEntregues)} dentro de ${P.prazo} dias` : "sem entregas no período"} tom={P.nEntregues && P.noPrazo / P.nEntregues < 0.7 ? "down" : ""} />
        <Kpi rotulo="Fornecedor: até entrega completa" valor={fDias(P.leadMedio)} detalhe={`1ª entrega em ${fDias(P.lead1Medio)}`} />
        <Kpi rotulo="Pedidos entregues no prazo" valor={P.poAvaliados ? pct(P.poNoPrazo, P.poAvaliados) : "—"} detalhe={`${P.poAvaliados} pedido(s) avaliado(s)`} />
        <Kpi rotulo="Vendas de pronta entrega" valor={pct(tP, tP + tE)} detalhe="das peças nos últimos 6 meses" />
      </Kpis>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3 p-4">
          <div><h2 className="font-semibold">Encomendas atrasadas</h2><p className="text-xs text-muted-foreground">aguardando há mais de {P.prazo} dias</p></div>
          {!prz.atrasadas.length ? <p className="text-sm text-ok">Nenhuma encomenda atrasada.</p> : (
            <TabelaCard>
              <table className="tabela">
                <thead><tr><th>Aluno</th><th>Item</th><th className="n">Dias</th></tr></thead>
                <tbody>{prz.atrasadas.slice(0, 8).map((e) => <tr key={e.it.id}><td>{e.v.aluno_nome}<span className="sub">nº {nVenda(e.v.numero)}</span></td><td>{e.it.nome} <Tam t={e.it.tamanho} /></td><td className="n font-bold text-erro">{e.dias}</td></tr>)}</tbody>
              </table>
            </TabelaCard>
          )}
          {prz.paradas.length > 0 && <p className="text-sm text-marca-laranja"><b>{prz.paradas.length}</b> encomenda(s) prontas há mais de {P.prazoRet} dias sem retirada.</p>}
        </Card>
        <Card className="space-y-3 p-4">
          <div><h2 className="font-semibold">Pedidos ao fornecedor atrasados</h2><p className="text-xs text-muted-foreground">passaram da data prevista</p></div>
          {!prz.poAtrasados.length ? <p className="text-sm text-ok">Nenhum pedido atrasado.</p> : (
            <TabelaCard>
              <table className="tabela">
                <thead><tr><th>Pedido</th><th>Fornecedor</th><th className="n">Falta</th><th className="n">Atraso</th></tr></thead>
                <tbody>{prz.poAtrasados.map((x) => <tr key={x.po.id} className="clicavel" onClick={() => nav(`/chegada?pedido=${x.po.id}`)}><td className="numtag">{nPedido(x.po.numero)}</td><td>{calc.fornMap.get(x.po.fornecedor_id)?.nome}</td><td className="n">{faltaPO(x.po)} pç</td><td className="n font-bold text-erro">{x.diasAtraso} d</td></tr>)}</tbody>
              </table>
            </TabelaCard>
          )}
        </Card>
      </div>
      <Secao titulo="Desempenho por fornecedor">
        {!P.fornRows.length ? <Vazio titulo="Sem pedidos no período" /> : (
          <TabelaCard>
            <table className="tabela">
              <thead><tr><th>Fornecedor</th><th className="n">Pedidos</th><th className="n">Peças</th><th className="n">1ª entrega</th><th className="n">Entrega completa</th><th className="n">No prazo</th><th className="n">Com entrega parcial</th><th className="n">Em aberto</th></tr></thead>
              <tbody>
                {P.fornRows.map((r) => (
                  <tr key={r.fid}>
                    <td><b>{calc.fornMap.get(r.fid)?.nome ?? "—"}</b></td><td className="n">{r.n}</td><td className="n">{num(r.pecas)}</td><td className="n">{fDias(r.lead1)}</td><td className="n">{fDias(r.leadT)}</td>
                    <td className="n">{r.avaliados ? pct(r.noPrazo, r.avaliados) : "—"}</td><td className="n">{r.parciais}</td>
                    <td className={r.atrasados ? "n font-bold text-erro" : "n"}>{r.abertos}{r.atrasados ? ` (${r.atrasados} atrasado${r.atrasados > 1 ? "s" : ""})` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TabelaCard>
        )}
      </Secao>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3 p-4">
          <div className="flex flex-wrap items-baseline gap-2"><h2 className="font-semibold">Pronta entrega × encomenda</h2><span className="text-xs text-muted-foreground">peças vendidas por mês</span></div>
          <Legenda />
          <ColunasEmpilhadas dados={mix} fmtEixo={(v) => num(v)} fmtValor={(v) => `${num(v)} pç`} altura={220} />
          <Mistura a={soma(mix, (m) => m.vp)} b={soma(mix, (m) => m.ve)} />
        </Card>
        <Card className="space-y-3 p-4">
          <div className="flex flex-wrap items-baseline gap-2"><h2 className="font-semibold">Tempo de entrega das encomendas</h2><span className="text-xs text-muted-foreground">da venda até o aluno receber</span></div>
          <BarrasHorizontais linhas={P.faixas.map((f) => ({ rotulo: f.l, v: f.n }))} fmt={(v) => `${num(v)} itens`} />
          <TabelaCard>
            <table className="tabela">
              <thead><tr><th>Mês</th><th className="n">Entregues</th><th className="n">Média</th></tr></thead>
              <tbody>{porMes.map((r) => <tr key={r.m}><td>{MESES_L[+r.m.slice(5) - 1]}</td><td className="n">{r.n}</td><td className="n">{fDias(r.med)}</td></tr>)}</tbody>
            </table>
          </TabelaCard>
        </Card>
      </div>
    </>
  );
}
