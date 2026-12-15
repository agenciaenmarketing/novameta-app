import type { Cobranca, CustoPasseio, FormaPagamento, ParametrosPrecificacao, Participacao, Passeio, TaxasPagamento } from "./types";
import { alunosEstimados, cenario, impostos, mixDasFormas, resultado, TAXAS_PADRAO, taxaDaCobranca } from "./precificacao";
import { statusCobrancaEfetivo } from "./cobranca";
import { hojeISO } from "./format";

export interface LinhaCustoFechamento {
  custo: CustoPasseio;
  previsto: number;
  realizado: number;
  desvioPct: number | null;
}

export interface Fechamento {
  presentes: number;
  confirmados: number;
  pagantes: number;
  isentos: number;
  inadimplentes: number;
  reembolsos: number;
  valorReembolsado: number;
  valorInadimplente: number;
  receitaBruta: number;
  taxas: number;
  impostos: number;
  receitaLiquida: number;
  custoTotal: number;
  lucro: number;
  margem: number; // %
  resultadoPorAluno: number;
  custos: LinhaCustoFechamento[];
  previsto: { receitaBruta: number; custoTotal: number; lucro: number; margem: number; alunos: number };
  comparativo: { item: string; previsto: number; realizado: number; desvioPct: number | null }[];
  porForma: { forma: FormaPagamento | "nao_informada"; qtd: number; recebido: number; taxas: number }[];
}

export const desvio = (prev: number, real: number): number | null => (prev ? ((real - prev) / Math.abs(prev)) * 100 : null);

export function calcularFechamento(
  passeio: Passeio,
  participacoes: Participacao[],
  cobrancas: Cobranca[],
  custos: CustoPasseio[],
  params: ParametrosPrecificacao,
  elegiveis: number,
  hoje = hojeISO(),
  taxasCfg: TaxasPagamento = TAXAS_PADRAO,
): Fechamento {
  // Previsão e taxas reais usam as taxas de cada forma de pagamento.
  params = { ...params, mix_pagamento: mixDasFormas(passeio.formas_pagamento, taxasCfg) };
  const porForma = new Map<string, { qtd: number; recebido: number; taxas: number }>();
  const cob = new Map(cobrancas.map((c) => [c.participacao_id, c]));
  let pagantes = 0, isentos = 0, inad = 0, reemb = 0, valorReemb = 0, valorInad = 0, bruta = 0, taxas = 0;
  const confirmados = participacoes.filter((p) => p.resposta === "sim");
  for (const p of confirmados) {
    const c = cob.get(p.id);
    const s = statusCobrancaEfetivo(c, hoje);
    const valor = Number(c?.valor ?? passeio.valor_final ?? 0);
    if (s === "pago") {
      pagantes++;
      const pago = Number(c?.valor_pago ?? valor);
      bruta += pago;
      const taxa = c?.taxa_real != null ? Number(c.taxa_real) : taxaDaCobranca(c?.forma ?? null, pago, taxasCfg);
      taxas += taxa;
      const k = c?.forma ?? "nao_informada";
      const pf = porForma.get(k) ?? { qtd: 0, recebido: 0, taxas: 0 };
      pf.qtd++; pf.recebido += pago; pf.taxas += taxa;
      porForma.set(k, pf);
    } else if (s === "isento") isentos++;
    else if (s === "reembolsado") { reemb++; valorReemb += Number(c?.valor_pago ?? 0); }
    else if (s === "emitido" || s === "vencido" || s === "nao_emitido") { inad++; valorInad += valor; }
  }
  // Sem o modo presença, participantes = confirmados (eventos antigos com check-in usam a presença).
  const presentes = participacoes.some((p) => p.presenca_ida) ? participacoes.filter((p) => p.presenca_ida).length : confirmados.length;
  const imp = impostos(params);
  const valorImpostos = bruta * imp.pct + pagantes * imp.porAluno;
  const receitaLiquida = bruta - taxas - valorImpostos;

  const alunosPrev = alunosEstimados(elegiveis, params.adesao_estimada);
  const cen = cenario(custos, params, alunosPrev);
  const linhas: LinhaCustoFechamento[] = custos.map((c) => {
    const previsto = cen.linhas.get(c.id) ?? 0;
    const realizado = c.valor_realizado != null ? Number(c.valor_realizado) : previsto;
    return { custo: c, previsto, realizado, desvioPct: desvio(previsto, realizado) };
  });
  const custoTotal = linhas.reduce((s, l) => s + l.realizado, 0);
  const lucro = receitaLiquida - custoTotal;
  const margem = bruta > 0 ? (lucro / bruta) * 100 : 0;

  const rPrev = resultado(cen, params, passeio.valor_final ?? 0);
  const previsto = {
    receitaBruta: rPrev.receitaBruta, custoTotal: rPrev.custoTotal, lucro: rPrev.lucro,
    margem: rPrev.margem * 100, alunos: alunosPrev,
  };
  return {
    presentes, confirmados: confirmados.length, pagantes, isentos, inadimplentes: inad, reembolsos: reemb,
    valorReembolsado: valorReemb, valorInadimplente: valorInad,
    receitaBruta: bruta, taxas, impostos: valorImpostos, receitaLiquida, custoTotal, lucro, margem,
    resultadoPorAluno: presentes > 0 ? lucro / presentes : 0,
    custos: linhas,
    previsto,
    porForma: [...porForma.entries()].map(([forma, v]) => ({ forma: forma as FormaPagamento | "nao_informada", ...v })),
    comparativo: [
      { item: "Alunos", previsto: alunosPrev, realizado: presentes, desvioPct: desvio(alunosPrev, presentes) },
      { item: "Receita bruta", previsto: previsto.receitaBruta, realizado: bruta, desvioPct: desvio(previsto.receitaBruta, bruta) },
      { item: "Custo total", previsto: previsto.custoTotal, realizado: custoTotal, desvioPct: desvio(previsto.custoTotal, custoTotal) },
      { item: "Lucro", previsto: previsto.lucro, realizado: lucro, desvioPct: desvio(previsto.lucro, lucro) },
      { item: "Margem (%)", previsto: previsto.margem, realizado: margem, desvioPct: desvio(previsto.margem, margem) },
    ],
  };
}
