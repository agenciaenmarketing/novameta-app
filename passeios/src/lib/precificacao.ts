import type { CustoPasseio, FormaPagamento, MixPagamento, ParametrosPrecificacao, Plano, TaxasPagamento } from "./types";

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

/**
 * Cenário de custos para um número de alunos participantes.
 * `diasMedios` multiplica os custos "por aluno por dia" (1 quando não há planos).
 */
export function cenario(custos: CustoPasseio[], p: ParametrosPrecificacao, alunos: number, diasMedios = 1): Cenario & { linhas: Map<string, number> } {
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
      case "por_aluno_dia":
        custoAlunos += v * alunos * diasMedios;
        linhas.set(c.id, v * alunos * diasMedios);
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

// ---------------------------------------------------------------------------
// Planos (ex.: curso de férias semanal/quinzenal/mensal): um preço por plano.
// ---------------------------------------------------------------------------

/** Participação estimada de cada plano (%), normalizada para somar 100. Sem estimativa: partes iguais. */
export function mixPlanos(planos: Pick<Plano, "id" | "mix_pct">[]): Map<string, number> {
  const total = planos.reduce((s, x) => s + (Number(x.mix_pct) || 0), 0);
  return new Map(planos.map((x) => [x.id, total > 0 ? (Number(x.mix_pct) || 0) / total : 1 / planos.length]));
}

export function diasMedios(planos: Pick<Plano, "id" | "mix_pct" | "dias">[]): number {
  if (!planos.length) return 1;
  const mix = mixPlanos(planos);
  return planos.reduce((s, x) => s + (mix.get(x.id) ?? 0) * Math.max(1, x.dias || 1), 0);
}

export interface LinhaPlano {
  plano: Pick<Plano, "id" | "nome" | "dias" | "mix_pct">;
  alunos: number;
  pagantes: number;
  /** Custo direto por aluno (itens por aluno e por aluno/dia). */
  custoDireto: number;
  /** Parte dos custos compartilhados (fixo, veículo, acompanhante), rateada por aluno-dia. */
  custoRateado: number;
  custoPorPagante: number;
  /** Cenário só deste plano: alimenta as mesmas fórmulas de preço e resultado. */
  cen: Cenario;
  sugestoes: { nome: Sugestao["nome"]; margemPct: number; preco: number | null }[];
}

/**
 * Custos e preços sugeridos por plano.
 * Cada plano paga o próprio custo direto (por aluno + por aluno/dia × dias) e uma fatia dos custos
 * compartilhados proporcional aos dias de participação (aluno-dia).
 */
export function precificarPlanos(custos: CustoPasseio[], p: ParametrosPrecificacao, planos: Pick<Plano, "id" | "nome" | "dias" | "mix_pct">[], alunos: number): LinhaPlano[] {
  if (!planos.length) return [];
  const mix = mixPlanos(planos);
  const cen = cenario(custos, p, alunos, diasMedios(planos));
  const porAluno = custos.filter((c) => c.tipo === "por_aluno").reduce((s, c) => s + (Number(c.valor_previsto) || 0), 0);
  const porDia = custos.filter((c) => c.tipo === "por_aluno_dia").reduce((s, c) => s + (Number(c.valor_previsto) || 0), 0);
  const compartilhado = cen.custoFixo + cen.custoVeiculos + cen.custoAcompanhantes;
  const fracPagante = cen.alunos > 0 ? cen.pagantes / cen.alunos : 0;
  const alunosDe = (id: string) => cen.alunos * (mix.get(id) ?? 0);
  const alunoDias = planos.reduce((s, x) => s + alunosDe(x.id) * Math.max(1, x.dias || 1), 0);
  return planos.map((pl) => {
    const dias = Math.max(1, pl.dias || 1);
    const a = alunosDe(pl.id);
    const pagantes = a * fracPagante;
    const custoDireto = porAluno + porDia * dias;
    const rateadoTotal = alunoDias > 0 ? compartilhado * ((a * dias) / alunoDias) : 0;
    const custoTotal = custoDireto * a + rateadoTotal;
    const c: Cenario = { ...cen, alunos: a, pagantes, custoTotal, custoFixo: 0, custoAlunos: custoDireto * a, custoAcompanhantes: 0, custoVeiculos: rateadoTotal };
    const mk = (nome: Sugestao["nome"], margemPct: number) => ({ nome, margemPct, preco: pagantes > 0 ? precoParaMargem(c, p, margemPct) : null });
    return {
      plano: pl, alunos: a, pagantes, custoDireto,
      custoRateado: a > 0 ? rateadoTotal / a : 0,
      custoPorPagante: pagantes > 0 ? custoTotal / pagantes : 0,
      cen: c,
      sugestoes: [mk("Acessível", p.margem_minima_pct), mk("Recomendado", p.margem_alvo_pct), mk("Premium", p.margem_premium_pct)],
    };
  });
}

/** Resultado somando todos os planos, cada um no seu preço. */
export function resultadoPlanos(linhas: LinhaPlano[], p: ParametrosPrecificacao, precos: Map<string, number>): Resultado {
  const tot: Resultado = { preco: 0, receitaBruta: 0, inadimplencia: 0, taxas: 0, impostos: 0, custoTotal: 0, lucro: 0, margem: 0 };
  for (const l of linhas) {
    const r = resultado(l.cen, p, precos.get(l.plano.id) ?? 0);
    tot.receitaBruta += r.receitaBruta; tot.inadimplencia += r.inadimplencia; tot.taxas += r.taxas;
    tot.impostos += r.impostos; tot.custoTotal += r.custoTotal; tot.lucro += r.lucro;
  }
  const pag = linhas.reduce((s, l) => s + l.pagantes, 0);
  tot.preco = pag > 0 ? tot.receitaBruta / pag : 0; // preço médio
  tot.margem = tot.receitaBruta > 0 ? tot.lucro / tot.receitaBruta : 0;
  return tot;
}

export interface CenarioComparado {
  nome: "Pessimista" | "Realista" | "Otimista";
  adesao: number;
  alunos: number;
  custoTotal: number;
  custoPorAluno: number;
  precoRecomendado: number | null;
  resultado: Resultado;
}

/**
 * Três cenários de adesão lado a lado (−25%, estimada, +15%), no preço escolhido.
 * Com planos, o preço é a tabela de preços por plano.
 */
export function cenariosComparados(
  custos: CustoPasseio[], p: ParametrosPrecificacao, elegiveis: number, preco: number,
  planos: Pick<Plano, "id" | "nome" | "dias" | "mix_pct">[] = [], precos: Map<string, number> = new Map(),
): CenarioComparado[] {
  const base = p.adesao_estimada;
  const def: [CenarioComparado["nome"], number][] = [
    ["Pessimista", Math.max(0, Math.round(base * 0.75))],
    ["Realista", base],
    ["Otimista", Math.min(100, Math.round(base * 1.15))],
  ];
  return def.map(([nome, adesao]) => {
    const alunos = alunosEstimados(elegiveis, adesao);
    if (planos.length) {
      const linhas = precificarPlanos(custos, p, planos, alunos);
      const r = resultadoPlanos(linhas, p, precos);
      return { nome, adesao, alunos, custoTotal: r.custoTotal, custoPorAluno: alunos ? r.custoTotal / alunos : 0, precoRecomendado: null, resultado: r };
    }
    const c = cenario(custos, p, alunos);
    return { nome, adesao, alunos, custoTotal: c.custoTotal, custoPorAluno: alunos ? c.custoTotal / alunos : 0, precoRecomendado: precoParaMargem(c, p, p.margem_alvo_pct), resultado: resultado(c, p, preco) };
  });
}
