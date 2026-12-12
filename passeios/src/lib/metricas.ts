import type { Cobranca, MotivoNao, Participacao, Turma } from "./types";
import { MOTIVOS_NAO } from "./rotulos";

const motivosZerados = () => Object.fromEntries(Object.keys(MOTIVOS_NAO).map((k) => [k, 0])) as Record<MotivoNao, number>;
import { statusCobrancaEfetivo, diasAtraso } from "./cobranca";
import { diffDias, hojeISO, somarDias } from "./format";

export type Semaforo = "verde" | "amarelo" | "vermelho";

export interface LimitesSemaforo {
  /** p.p. abaixo da meta que ainda é amarelo */
  faixaAmarela: number;
}

export const SEMAFORO_PADRAO: LimitesSemaforo = { faixaAmarela: 15 };

export function semaforo(valorPct: number, metaPct: number, lim: LimitesSemaforo = SEMAFORO_PADRAO): Semaforo {
  if (valorPct >= metaPct) return "verde";
  if (valorPct >= metaPct - lim.faixaAmarela) return "amarelo";
  return "vermelho";
}

export interface MetricasSala {
  turmaId: string | null;
  turma: string;
  total: number;
  sim: number;
  nao: number;
  pendentes: number;
  taxaResposta: number; // %
  adesao: number; // % Sim sobre total
  recusa: number; // % Não sobre total
  motivos: Record<MotivoNao, number>;
  emitidas: number;
  taxaEmissao: number; // % das Sim com cobrança emitida (ou além)
  pagos: number;
  taxaPagamento: number; // % das Sim pagas/isentas
  valorAberto: number;
  vencidos: number;
  valorVencido: number;
  presentes: number;
}

const pctDe = (a: number, b: number) => (b > 0 ? (a / b) * 100 : 0);

export function metricasGrupo(
  turmaId: string | null,
  turmaNome: string,
  parts: Participacao[],
  cobPorPart: Map<string, Cobranca>,
  valorPasseio: number | null,
  hoje = hojeISO(),
): MetricasSala {
  const m: MetricasSala = {
    turmaId, turma: turmaNome, total: parts.length, sim: 0, nao: 0, pendentes: 0,
    taxaResposta: 0, adesao: 0, recusa: 0, motivos: motivosZerados(),
    emitidas: 0, taxaEmissao: 0, pagos: 0, taxaPagamento: 0, valorAberto: 0, vencidos: 0, valorVencido: 0, presentes: 0,
  };
  const comCheckin = parts.some((p) => p.presenca_ida);
  for (const p of parts) {
    if (comCheckin ? p.presenca_ida : p.resposta === "sim") m.presentes++;
    if (p.resposta === "pendente") { m.pendentes++; continue; }
    if (p.resposta === "nao") { m.nao++; if (p.motivo_nao) m.motivos[p.motivo_nao]++; continue; }
    m.sim++;
    const c = cobPorPart.get(p.id);
    const s = statusCobrancaEfetivo(c, hoje);
    const valor = Number(c?.valor ?? valorPasseio ?? 0);
    if (s !== "nao_emitido") m.emitidas++;
    if (s === "pago" || s === "isento") m.pagos++;
    if (s === "nao_emitido" || s === "emitido" || s === "vencido") m.valorAberto += valor;
    if (s === "vencido") { m.vencidos++; m.valorVencido += valor; }
  }
  m.taxaResposta = pctDe(m.sim + m.nao, m.total);
  m.adesao = pctDe(m.sim, m.total);
  m.recusa = pctDe(m.nao, m.total);
  m.taxaEmissao = pctDe(m.emitidas, m.sim);
  m.taxaPagamento = pctDe(m.pagos, m.sim);
  return m;
}

export function metricasPorSala(
  participacoes: Participacao[],
  cobrancas: Cobranca[],
  turmas: Turma[],
  valorPasseio: number | null,
  hoje = hojeISO(),
): { salas: MetricasSala[]; geral: MetricasSala } {
  const cob = new Map(cobrancas.map((c) => [c.participacao_id, c]));
  const nomes = new Map(turmas.map((t) => [t.id, t.nome]));
  const grupos = new Map<string, Participacao[]>();
  for (const p of participacoes) {
    const k = p.turma_id ?? "";
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k)!.push(p);
  }
  const salas = [...grupos.entries()]
    .map(([k, ps]) => metricasGrupo(k || null, nomes.get(k) ?? "Sem turma", ps, cob, valorPasseio, hoje))
    .sort((a, b) => a.turma.localeCompare(b.turma, "pt-BR"));
  return { salas, geral: metricasGrupo(null, "Geral", participacoes, cob, valorPasseio, hoje) };
}

/** Série diária de adesão acumulada (% Sim sobre total) a partir de respondido_em. */
export function evolucaoDiaria(participacoes: Participacao[], inicio: string, fim: string): { dia: string; adesao: number; resposta: number }[] {
  const total = participacoes.length;
  if (!total) return [];
  const out: { dia: string; adesao: number; resposta: number }[] = [];
  const dias = Math.max(0, diffDias(inicio, fim));
  for (let i = 0; i <= dias; i++) {
    const dia = somarDias(inicio, i);
    let sim = 0, resp = 0;
    for (const p of participacoes) {
      if (p.resposta === "pendente" || !p.respondido_em) continue;
      if (p.respondido_em.slice(0, 10) <= dia) {
        resp++;
        if (p.resposta === "sim") sim++;
      }
    }
    out.push({ dia, adesao: pctDe(sim, total), resposta: pctDe(resp, total) });
  }
  return out;
}

/**
 * Projeção linear de adesão final: ritmo médio diário de "Sim" desde a abertura,
 * extrapolado até o prazo de confirmação, limitado ao total de pendentes.
 */
export function projecaoAdesao(
  participacoes: Participacao[],
  abertura: string,
  prazo: string | null,
  hoje = hojeISO(),
): { adesaoAtual: number; adesaoProjetada: number; simProjetado: number } {
  const total = participacoes.length;
  const sim = participacoes.filter((p) => p.resposta === "sim").length;
  const pend = participacoes.filter((p) => p.resposta === "pendente").length;
  const atual = pctDe(sim, total);
  if (!prazo || hoje >= prazo || !total) return { adesaoAtual: atual, adesaoProjetada: atual, simProjetado: sim };
  const decorridos = Math.max(1, diffDias(abertura, hoje));
  const restantes = Math.max(0, diffDias(hoje, prazo));
  const ritmo = sim / decorridos;
  const extra = Math.min(pend, Math.round(ritmo * restantes));
  return { adesaoAtual: atual, adesaoProjetada: pctDe(sim + extra, total), simProjetado: sim + extra };
}

export interface ItemCobrancaPriorizada {
  participacaoId: string;
  valor: number;
  diasAtraso: number;
  status: string;
  score: number;
}

/** Prioriza por dias de atraso e depois por valor. */
export function priorizarCobranca(
  participacoes: Participacao[],
  cobrancas: Cobranca[],
  valorPasseio: number | null,
  hoje = hojeISO(),
): ItemCobrancaPriorizada[] {
  const cob = new Map(cobrancas.map((c) => [c.participacao_id, c]));
  const itens: ItemCobrancaPriorizada[] = [];
  for (const p of participacoes) {
    if (p.resposta !== "sim") continue;
    const c = cob.get(p.id);
    const s = statusCobrancaEfetivo(c, hoje);
    if (s !== "emitido" && s !== "vencido" && s !== "nao_emitido") continue;
    const valor = Number(c?.valor ?? valorPasseio ?? 0);
    const atraso = s === "vencido" ? diasAtraso(c, hoje) : 0;
    itens.push({ participacaoId: p.id, valor, diasAtraso: atraso, status: s, score: atraso * 1000 + valor });
  }
  return itens.sort((a, b) => b.score - a.score);
}

export function motivosAgregados(participacoes: Participacao[]): { motivo: MotivoNao; qtd: number; pct: number }[] {
  const nao = participacoes.filter((p) => p.resposta === "nao");
  const cont = motivosZerados();
  for (const p of nao) if (p.motivo_nao) cont[p.motivo_nao]++;
  return (Object.keys(cont) as MotivoNao[])
    .map((m) => ({ motivo: m, qtd: cont[m], pct: pctDe(cont[m], nao.length) }))
    .filter((m) => m.qtd > 0)
    .sort((a, b) => b.qtd - a.qtd);
}
