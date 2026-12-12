// DRE dos eventos: resultado do ano por mês, por categoria e por evento.
import type { Cobranca, CustoPasseio, ParametrosPrecificacao, Participacao, Passeio, TaxasPagamento } from "./types";
import { calcularFechamento } from "./fechamento";
import { PARAMETROS_PADRAO, TAXAS_PADRAO } from "./precificacao";

export interface DreEvento {
  passeio: Passeio;
  mes: number; // 1..12
  faturado: number; // valor cobrado dos confirmados (inclui isentos)
  isencoes: number;
  aReceber: number; // não pagos (inadimplência ou ainda a vencer)
  reembolsos: number;
  recebido: number;
  taxas: number;
  impostos: number;
  liquida: number;
  custos: Map<string, number>; // por item de custo (realizado ou previsto)
  custoTotal: number;
  resultado: number;
  alunos: number;
}

const normal = (s: string) => {
  const t = s.trim().replace(/\s+/g, " ");
  return t ? t[0].toUpperCase() + t.slice(1).toLowerCase() : "Outros";
};

export function dreEvento(
  p: Passeio, parts: Participacao[], cobs: Cobranca[], custos: CustoPasseio[], params: ParametrosPrecificacao | undefined,
  taxas: TaxasPagamento = TAXAS_PADRAO, hoje?: string,
): DreEvento {
  const f = calcularFechamento(p, parts, cobs, custos, params ?? { passeio_id: p.id, ...PARAMETROS_PADRAO }, parts.length, hoje, taxas);
  const sim = new Set(parts.filter((x) => x.resposta === "sim").map((x) => x.id));
  const cobsSim = cobs.filter((c) => sim.has(c.participacao_id));
  const val = (c: Cobranca) => Number(c.valor ?? p.valor_final ?? 0);
  const isencoes = cobsSim.filter((c) => c.status === "isento").reduce((s, c) => s + val(c), 0);
  const faturado = cobsSim.filter((c) => c.status !== "cancelado").reduce((s, c) => s + (c.status === "pago" ? Number(c.valor_pago ?? val(c)) : val(c)), 0);
  const porItem = new Map<string, number>();
  for (const l of f.custos) porItem.set(normal(l.custo.categoria), (porItem.get(normal(l.custo.categoria)) ?? 0) + l.realizado);
  return {
    passeio: p, mes: Number(p.data.slice(5, 7)),
    faturado, isencoes, aReceber: f.valorInadimplente, reembolsos: f.valorReembolsado,
    recebido: f.receitaBruta, taxas: f.taxas, impostos: f.impostos, liquida: f.receitaLiquida,
    custos: porItem, custoTotal: f.custoTotal, resultado: f.lucro, alunos: f.confirmados,
  };
}

export type DreTotais = Omit<DreEvento, "passeio" | "mes"> & { eventos: number };

export function somarDre(linhas: DreEvento[]): DreTotais {
  const t: DreTotais = { faturado: 0, isencoes: 0, aReceber: 0, reembolsos: 0, recebido: 0, taxas: 0, impostos: 0, liquida: 0, custos: new Map(), custoTotal: 0, resultado: 0, alunos: 0, eventos: linhas.length };
  for (const l of linhas) {
    t.faturado += l.faturado; t.isencoes += l.isencoes; t.aReceber += l.aReceber; t.reembolsos += l.reembolsos;
    t.recebido += l.recebido; t.taxas += l.taxas; t.impostos += l.impostos; t.liquida += l.liquida;
    t.custoTotal += l.custoTotal; t.resultado += l.resultado; t.alunos += l.alunos;
    for (const [k, v] of l.custos) t.custos.set(k, (t.custos.get(k) ?? 0) + v);
  }
  return t;
}

/** Agrupa as linhas do DRE por uma chave (mês, categoria ou evento), mantendo a ordem das chaves. */
export function agruparDre(linhas: DreEvento[], chave: (l: DreEvento) => string, ordem: string[]): { chave: string; total: DreTotais }[] {
  return ordem.map((k) => ({ chave: k, total: somarDre(linhas.filter((l) => chave(l) === k)) }));
}
