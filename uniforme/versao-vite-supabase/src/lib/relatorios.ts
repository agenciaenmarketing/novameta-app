// Planilhas do painel e do financeiro.
import { agReceb, agVendas, ativos, calcDRE, calcFluxo, competencia, itemInfo, pagInfo, pagoV, saldoV, situacaoVenda, subV, tamIdx, totV, type Base, type Periodo } from "./dominio";
import { exportarExcel, type Aba } from "./exportar";
import { data, hora, nPedido, r2, tamRotulo } from "./format";

const nomeArq = (prefixo: string, per: Periodo) => `${prefixo}-${per.gran === "dia" ? per.ini : per.gran === "mes" ? per.ini.slice(0, 7) : per.ini.slice(0, 4)}.xlsx`;

export function abasFinanceiras(d: Base, per: Periodo): Aba[] {
  const dre = calcDRE(d, per);
  const fl = calcFluxo(d, per);
  return [
    { nome: "Mini DRE", linhas: [["Período", per.label], ["Receita bruta de vendas", r2(dre.bruto)], ["(-) Descontos", r2(dre.desc)], ["= Receita líquida", r2(dre.liquida)], ["(-) Compras de uniformes", r2(dre.compras)], ["(-) Outras despesas", r2(dre.despesas)], ["= Resultado", r2(dre.resultado)], ["Margem", dre.margem === null ? "" : Math.round(dre.margem * 1000) / 10 + "%"]] },
    { nome: "Fluxo de caixa", linhas: [["Período", "Entradas", "Saídas", "Saldo", "Acumulado"], ...fl.rows.map((r) => [r.label, r2(r.ent), r2(r.sai), r2(r.saldo), r2(r.acc)])] },
  ];
}

export function exportarPainel(d: Base, per: Periodo, nomes: Map<string, string>, comFinanceiro: boolean) {
  const A = agVendas(d, per);
  const R = agReceb(d, per);
  const cat = new Map(d.produtos.map((p) => [p.id, p.categoria]));
  const vendas: (string | number)[][] = [["Nº", "Data", "Hora", "Aluno", "Série", "Turma", "Responsável", "Pedido por", "Atendimento", "Peças", "Subtotal", "Desconto", "Total", "Pago", "Saldo", "Pagamento", "Situação"]];
  const itens: (string | number)[][] = [["Nº venda", "Data", "Aluno", "Série", "Produto", "Categoria", "Tamanho", "Qtd", "Preço unit.", "Total", "Tipo", "Situação", "Separado em", "Entregue em"]];
  for (const v of [...A.vs].sort((a, b) => a.data.localeCompare(b.data))) {
    vendas.push([v.numero, data(v.data), hora(v.data), v.aluno_nome, v.aluno_serie, v.aluno_turma, v.aluno_responsavel, v.canal, nomes.get(v.vendedor_id ?? "") ?? "", ativos(v).reduce((s, i) => s + i.qtd, 0), subV(v), +v.desconto || 0, totV(v), pagoV(v), saldoV(v), pagInfo(v)[0], situacaoVenda(v)[0]]);
    for (const i of ativos(v)) itens.push([v.numero, data(v.data), v.aluno_nome, v.aluno_serie, i.nome, cat.get(i.produto_id) ?? "", tamRotulo(i.tamanho), i.qtd, i.preco_unit, r2(i.qtd * i.preco_unit), i.tipo === "pronta" ? "Pronta entrega" : "Encomenda", itemInfo(i)[0], i.separado_em ? data(i.separado_em) : "", i.entregue_em ? data(i.entregue_em) : ""]);
  }
  const prods = [...A.prod.values()].sort((a, b) => b.receita - a.receita);
  const prod: (string | number)[][] = [["Produto", "Categoria", "Tamanho", "Peças", "Receita"]];
  for (const p of prods) for (const [t, q] of Object.entries(p.tams).sort((a, b) => tamIdx(a[0]) - tamIdx(b[0]))) prod.push([p.nome, p.cat, tamRotulo(t), q, ""]);
  for (const p of prods) prod.push([p.nome, p.cat, "TOTAL", p.pecas, r2(p.receita)]);
  const porB: (string | number)[][] = [[per.gran === "ano" ? "Mês" : per.gran === "mes" ? "Dia" : "Hora", "Pedidos", "Pronta entrega (R$)", "Encomenda (R$)", "Total (R$)"]];
  for (const b of per.buckets) { const x = A.buckets.get(b.key) ?? { p: 0, e: 0, n: 0 }; porB.push([b.full || b.label, x.n, r2(x.p), r2(x.e), r2(x.p + x.e)]); }
  const rec: (string | number)[][] = [["Data", "Nº venda", "Aluno", "Forma", "Parcelas", "Valor"]];
  for (const { v, p } of [...R.lista].sort((a, b) => a.p.data.localeCompare(b.p.data))) rec.push([data(p.data), v.numero, v.aluno_nome, p.forma, p.parcelas || 1, +p.valor]);
  const resumo: (string | number)[][] = [
    ["Período", per.label], ["Vendas (R$)", r2(A.total)], ["Pedidos", A.n], ["Peças", A.pecas], ["Ticket médio (R$)", r2(A.ticket)],
    ["Pronta entrega (R$)", r2(A.pronta)], ["Encomenda (R$)", r2(A.enc)], ["Peças pronta entrega", A.pP], ["Peças encomenda", A.pE], ["Recebido no período (R$)", r2(R.total)],
    [], ["Forma de pagamento", "Valor (R$)"], ...[...R.formas.entries()].map(([k, v]) => [k, r2(v)]),
  ];
  const abas: Aba[] = [
    { nome: "Resumo", linhas: resumo }, { nome: "Vendas", linhas: vendas }, { nome: "Itens vendidos", linhas: itens }, { nome: "Produtos", linhas: prod },
    { nome: per.gran === "ano" ? "Por mês" : per.gran === "mes" ? "Por dia" : "Por hora", linhas: porB }, { nome: "Recebimentos", linhas: rec },
  ];
  if (comFinanceiro) abas.push(...abasFinanceiras(d, per));
  exportarExcel(nomeArq("uniformes", per), abas);
}

export function exportarFinanceiro(d: Base, per: Periodo, fornecedores: Map<string, { nome: string }>) {
  const nPed = new Map(d.pedidos.map((p) => [p.id, p.numero]));
  exportarExcel(nomeArq("financeiro", per), [
    ...abasFinanceiras(d, per),
    {
      nome: "Lançamentos",
      linhas: [["Competência", "Tipo", "Descrição", "Fornecedor", "Pedido", "Categoria", "Valor", "Vencimento", "Situação", "Pago em", "Forma"],
        ...[...d.financeiro].sort((a, b) => competencia(a).localeCompare(competencia(b))).map((l) => [
          data(competencia(l)), l.tipo === "fornecedor" ? "Fornecedor" : "Despesa", l.descricao, fornecedores.get(l.fornecedor_id ?? "")?.nome ?? "",
          l.pedido_fornecedor_id ? nPedido(nPed.get(l.pedido_fornecedor_id)) : "", l.categoria, +l.valor, data(l.vencimento), l.pago ? "Pago" : "A pagar", l.pago ? data(l.data_pagamento) : "", l.forma ?? "",
        ])],
    },
  ]);
}
