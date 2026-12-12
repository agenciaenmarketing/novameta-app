import type { Cobranca, Participacao, StatusCobrancaEfetivo } from "./types";
import { diffDias, hojeISO } from "./format";

/** "Vencido" é automático: emitido + vencimento anterior a hoje. */
export function statusCobrancaEfetivo(c: Pick<Cobranca, "status" | "vencimento"> | null | undefined, hoje = hojeISO()): StatusCobrancaEfetivo {
  if (!c) return "nao_emitido";
  if (c.status === "emitido" && c.vencimento && c.vencimento < hoje) return "vencido";
  return c.status;
}

export function diasAtraso(c: Pick<Cobranca, "vencimento"> | null | undefined, hoje = hojeISO()): number {
  if (!c?.vencimento) return 0;
  return Math.max(0, diffDias(c.vencimento, hoje));
}

/** Pago para fins de embarque/listas: pago ou isento. */
export function quitado(s: StatusCobrancaEfetivo): boolean {
  return s === "pago" || s === "isento";
}

export interface TotaisFinanceiros {
  previsto: number;
  recebido: number;
  emAberto: number;
  vencido: number;
  qtdNaoEmitido: number;
  qtdEmitido: number;
  qtdPago: number;
  qtdVencido: number;
  qtdIsento: number;
  qtdCancelado: number;
  qtdReembolsado: number;
}

/**
 * Totais do financeiro considerando só participações "Sim".
 * Previsto = valor da cobrança (ou valor do passeio) para quem não é isento/cancelado/reembolsado.
 */
export function totaisFinanceiros(
  participacoes: Participacao[],
  cobrancas: Cobranca[],
  valorPasseio: number | null,
  hoje = hojeISO(),
): TotaisFinanceiros {
  const porPart = new Map(cobrancas.map((c) => [c.participacao_id, c]));
  const t: TotaisFinanceiros = {
    previsto: 0, recebido: 0, emAberto: 0, vencido: 0,
    qtdNaoEmitido: 0, qtdEmitido: 0, qtdPago: 0, qtdVencido: 0, qtdIsento: 0, qtdCancelado: 0, qtdReembolsado: 0,
  };
  for (const p of participacoes) {
    if (p.resposta !== "sim") continue;
    const c = porPart.get(p.id);
    const s = statusCobrancaEfetivo(c, hoje);
    const valor = Number(c?.valor ?? valorPasseio ?? 0);
    switch (s) {
      case "nao_emitido": t.qtdNaoEmitido++; t.previsto += valor; t.emAberto += valor; break;
      case "emitido": t.qtdEmitido++; t.previsto += valor; t.emAberto += valor; break;
      case "vencido": t.qtdVencido++; t.previsto += valor; t.emAberto += valor; t.vencido += valor; break;
      case "pago": t.qtdPago++; t.previsto += valor; t.recebido += Number(c?.valor_pago ?? valor); break;
      case "isento": t.qtdIsento++; break;
      case "cancelado": t.qtdCancelado++; break;
      case "reembolsado": t.qtdReembolsado++; break;
    }
  }
  return t;
}
