import type { CustoPasseio, FormaPagamento, MixPagamento, ParametrosPrecificacao, TaxasPagamento } from "./types";

export const PARAMETROS_PADRAO: Omit<ParametrosPrecificacao, "passeio_id"> = {
  adesao_estimada: 80,
  gratuidades: 0,
  alunos_por_acompanhante: 10,
  min_acompanhantes: 2,
  mix_pagamento: [], // taxas de boleto/cartão entram no percentual de impostos e taxas
  impostos_pct: 8,
  impostos_modo: "pct",
  impostos_valor: 0,
  inadimplencia_pct: 3,
  margem_minima_pct: 5,
  margem_alvo_pct: 15,
  margem_premium_pct: 25,
  arredondamento: 1,
};

/** Taxas cobradas por forma de pagamento (editáveis em Configurações). */
export const TAXAS_PADRAO: TaxasPagamento = {
  boleto: { fixo: 3.5, pct: 0 },
  pix: { fixo: 0, pct: 0 },
  cartao_vista: { fixo: 0, pct: 3.2 },
  cartao_parcelado: { fixo: 0, pct: 4.5 },
  dinheiro: { fixo: 0, pct: 0 },
};

/** Para estimar o preço: divide as cobranças igualmente entre as formas aceitas no passeio/evento. */
export function mixDasFormas(formas: FormaPagamento[], taxas: TaxasPagamento = TAXAS_PADRAO): MixPagamento[] {
  const fs = formas.length ? formas : (["pix"] as FormaPagamento[]);
  return fs.map((forma) => ({ forma, pct: 100 / fs.length, taxa_fixa: taxas[forma]?.fixo ?? 0, taxa_pct: taxas[forma]?.pct ?? 0 }));
}

/** Taxa real de uma cobrança paga, pela forma usada. */
export function taxaDaCobranca(forma: FormaPagamento | null, valorPago: number, taxas: TaxasPagamento = TAXAS_PADRAO): number {
  if (!forma) return 0;
  const t = taxas[forma];
  return t ? t.fixo + (valorPago * t.pct) / 100 : 0;
}

export interface Cenario {
  alunos: number;
  pagantes: number;
  acompanhantes: number;
  veiculos: number;
  custoFixo: number;
  custoAlunos: number;
  custoAcompanhantes: number;
  custoVeiculos: number;
  custoTotal: number;
  taxaFixaMedia: number; // R$ por cobrança
  taxaPctMedia: number; // fração (0..1)
}

export interface Resultado {
  preco: number;
  receitaBruta: number;
  inadimplencia: number;
  taxas: number;
  impostos: number;
  custoTotal: number;
  lucro: number;
  margem: number; // fração sobre a receita bruta
}

export function mixMedio(mix: MixPagamento[]): { taxaFixa: number; taxaPct: number } {
  const total = mix.reduce((s, m) => s + (m.pct || 0), 0);
  if (total <= 0) return { taxaFixa: 0, taxaPct: 0 };
  let taxaFixa = 0;
  let taxaPct = 0;
  for (const m of mix) {
    const peso = (m.pct || 0) / total;
    taxaFixa += peso * (m.taxa_fixa || 0);
    taxaPct += peso * ((m.taxa_pct || 0) / 100);
  }
  return { taxaFixa, taxaPct };
}

export function acompanhantesPara(alunos: number, p: Pick<ParametrosPrecificacao, "alunos_por_acompanhante" | "min_acompanhantes">): number {
  if (alunos <= 0) return 0;
  const x = Math.max(1, p.alunos_por_acompanhante || 1);
  return Math.max(p.min_acompanhantes ?? 2, Math.ceil(alunos / x));
}

/** Total previsto de cada linha de custo para um número de alunos. */
export function totaisPorLinha(custos: CustoPasseio[], p: ParametrosPrecificacao, alunos: number): Map<string, number> {
  const c = cenario(custos, p, alunos);
  return c.linhas;
}

/** Cenário de custos para um número de alunos participantes. */
export function cenario(custos: CustoPasseio[], p: ParametrosPrecificacao, alunos: number): Cenario & { linhas: Map<string, number> } {
  alunos = Math.max(0, Math.round(alunos));
  const pagantes = Math.max(0, alunos - (p.gratuidades || 0));
  const acompanhantes = acompanhantesPara(alunos, p);
  const pessoas = alunos + acompanhantes;
  const capPadrao = custos.find((c) => c.tipo === "por_veiculo" && c.capacidade)?.capacidade ?? 0;

  const linhas = new Map<string, number>();
  let custoFixo = 0, custoAlunos = 0, custoAcompanhantes = 0, custoVeiculos = 0, veiculos = 0;
  for (const c of custos) {
    const v = Number(c.valor_previsto) || 0;
    switch (c.tipo) {
      case "fixo":
        custoFixo += v;
        linhas.set(c.id, v);
        break;
      case "por_aluno":
        custoAlunos += v * alunos;
        linhas.set(c.id, v * alunos);
        break;
      case "por_acompanhante":
        custoAcompanhantes += v * acompanhantes;
        linhas.set(c.id, v * acompanhantes);
        break;
      case "por_veiculo": {
        const cap = c.capacidade || capPadrao;
        const n = pessoas > 0 && cap > 0 ? Math.ceil(pessoas / cap) : pessoas > 0 ? 1 : 0;
        veiculos = Math.max(veiculos, n);
        custoVeiculos += v * n;
        linhas.set(c.id, v * n);
        break;
      }
    }
  }
  const { taxaFixa, taxaPct } = mixMedio(p.mix_pagamento || []);
  return {
    alunos, pagantes, acompanhantes, veiculos,
    custoFixo, custoAlunos, custoAcompanhantes, custoVeiculos,
    custoTotal: custoFixo + custoAlunos + custoAcompanhantes + custoVeiculos,
    taxaFixaMedia: taxaFixa,
    taxaPctMedia: taxaPct,
    linhas,
  };
}

export function arredondarPara(v: number, multiplo: number): number {
  if (!multiplo || multiplo <= 0) return Math.round(v * 100) / 100;
  return Math.ceil(v / multiplo - 1e-9) * multiplo;
}

/**
 * Preço = (custo total / pagantes + taxa fixa média) ÷ (1 − taxa % média − impostos − inadimplência − margem).
 * Retorna null quando o passeio é inviável (sem pagantes ou deduções ≥ 100%).
 */
/** Imposto em % do preço (fração) e em R$ por pagante, conforme o modo escolhido. */
export function impostos(p: Pick<ParametrosPrecificacao, "impostos_pct" | "impostos_modo" | "impostos_valor">): { pct: number; porAluno: number } {
  return p.impostos_modo === "valor" ? { pct: 0, porAluno: Number(p.impostos_valor) || 0 } : { pct: (Number(p.impostos_pct) || 0) / 100, porAluno: 0 };
}

export function precoParaMargem(c: Cenario, p: ParametrosPrecificacao, margemPct: number, arredondar = true): number | null {
  if (c.pagantes <= 0) return null;
  const imp = impostos(p);
  const denom = 1 - c.taxaPctMedia - imp.pct - (p.inadimplencia_pct || 0) / 100 - margemPct / 100;
  if (denom <= 0) return null;
  const bruto = (c.custoTotal / c.pagantes + c.taxaFixaMedia + imp.porAluno) / denom;
  return arredondar ? arredondarPara(bruto, p.arredondamento) : bruto;
}

export function resultado(c: Cenario, p: ParametrosPrecificacao, preco: number): Resultado {
  const receitaBruta = preco * c.pagantes;
  const inadimplencia = receitaBruta * ((p.inadimplencia_pct || 0) / 100);
  const taxas = c.pagantes * c.taxaFixaMedia + receitaBruta * c.taxaPctMedia;
  const imp = impostos(p);
  const valorImpostos = receitaBruta * imp.pct + c.pagantes * imp.porAluno;
  const lucro = receitaBruta - inadimplencia - taxas - valorImpostos - c.custoTotal;
  return {
    preco, receitaBruta, inadimplencia, taxas, impostos: valorImpostos, custoTotal: c.custoTotal, lucro,
    margem: receitaBruta > 0 ? lucro / receitaBruta : 0,
  };
}

export function alunosEstimados(elegiveis: number, adesaoPct: number): number {
  return Math.round(elegiveis * (adesaoPct / 100));
}

export interface Sugestao {
  nome: "Acessível" | "Recomendado" | "Premium";
  margemPct: number;
  preco: number | null;
  resultado: Resultado | null;
}

export function sugestoes(custos: CustoPasseio[], p: ParametrosPrecificacao, elegiveis: number): Sugestao[] {
  const c = cenario(custos, p, alunosEstimados(elegiveis, p.adesao_estimada));
  const mk = (nome: Sugestao["nome"], margemPct: number): Sugestao => {
    const preco = precoParaMargem(c, p, margemPct);
    return { nome, margemPct, preco, resultado: preco == null ? null : resultado(c, p, preco) };
  };
  return [
    mk("Acessível", p.margem_minima_pct),
    mk("Recomendado", p.margem_alvo_pct),
    mk("Premium", p.margem_premium_pct),
  ];
}

/** Menor nº de pagantes com lucro ≥ 0 no preço dado. null se nunca empata até o limite. */
export function pontoEquilibrio(custos: CustoPasseio[], p: ParametrosPrecificacao, preco: number, limite = 1000): number | null {
  const grat = p.gratuidades || 0;
  for (let pagantes = 1; pagantes <= limite; pagantes++) {
    const c = cenario(custos, p, pagantes + grat);
    if (resultado(c, p, preco).lucro >= 0) return pagantes;
  }
  return null;
}

export interface LinhaSensibilidade {
  adesao: number;
  alunos: number;
  custoPorAluno: number;
  lucro: number;
  margem: number;
}

export function sensibilidade(custos: CustoPasseio[], p: ParametrosPrecificacao, elegiveis: number, preco: number): LinhaSensibilidade[] {
  const linhas: LinhaSensibilidade[] = [];
  for (let adesao = 50; adesao <= 100; adesao += 10) {
    const alunos = alunosEstimados(elegiveis, adesao);
    const c = cenario(custos, p, alunos);
    const r = resultado(c, p, preco);
    linhas.push({ adesao, alunos, custoPorAluno: alunos > 0 ? c.custoTotal / alunos : 0, lucro: r.lucro, margem: r.margem });
  }
  return linhas;
}
