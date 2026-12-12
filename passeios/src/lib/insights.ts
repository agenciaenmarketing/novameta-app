// Insights por regras: usados quando a IA não está disponível e como contexto enviado à IA.
import type { MetricasSala } from "./metricas";
import { moeda, pct } from "./format";

export interface ContextoInsights {
  passeio: string;
  meta: number;
  minimoAlunos: number;
  diasParaPrazo: number | null;
  salas: MetricasSala[];
  geral: MetricasSala;
  projecao: { adesaoAtual: number; adesaoProjetada: number; simProjetado: number };
  pontoEquilibrio?: number | null; // pagantes
  pendentesPorSala?: Record<string, string[]>;
  cobrancaPriorizada?: { aluno: string; turma: string; valor: number; diasAtraso: number }[];
}

export function insightsCoordenacao(c: ContextoInsights): string {
  const out: string[] = [];
  const baixas = c.salas.filter((s) => s.adesao < c.meta).sort((a, b) => a.adesao - b.adesao);
  if (!baixas.length) out.push(`- **Todas as salas estão na meta** de ${pct(c.meta, 0)} de adesão. Foque em autorizações pendentes.`);
  for (const s of baixas.slice(0, 3)) {
    const nomes = c.pendentesPorSala?.[s.turma] ?? [];
    out.push(`- **${s.turma}**: adesão ${pct(s.adesao, 0)} (meta ${pct(c.meta, 0)}), ${s.pendentes} pendente(s)${nomes.length ? `: ${nomes.slice(0, 6).join(", ")}${nomes.length > 6 ? "…" : ""}` : ""}.`);
  }
  if (baixas.length) {
    out.push("- **Ações sugeridas:**");
    out.push("  - Recado em sala reforçando o objetivo pedagógico;");
    out.push("  - Pedir ao(à) professor(a) responsável que lembre a turma na próxima aula;");
    out.push("  - Contato direto com os responsáveis dos pendentes (agenda digital ou ligação);");
    if (c.diasParaPrazo != null && c.diasParaPrazo <= 2 && c.projecao.adesaoProjetada < c.meta) out.push("  - Avaliar **prorrogar o prazo** de confirmação em 2–3 dias.");
  }
  const recusaValor = c.geral.nao ? (c.geral.motivos.valor / c.geral.nao) * 100 : 0;
  if (recusaValor >= 30) out.push(`- ${pct(recusaValor, 0)} das recusas citam **valor**: sinalize à Direção (bolsas/parcelamento).`);
  if (c.projecao.simProjetado < c.minimoAlunos) out.push(`- ⚠️ Projeção de ${c.projecao.simProjetado} alunos fica **abaixo do mínimo** de ${c.minimoAlunos}.`);
  return out.join("\n");
}

export function insightsFinanceiro(c: ContextoInsights): string {
  const out: string[] = [];
  const piores = [...c.salas].sort((a, b) => b.valorAberto - a.valorAberto).filter((s) => s.valorAberto > 0);
  for (const s of piores.slice(0, 3)) {
    out.push(`- **${s.turma}**: ${moeda(s.valorAberto)} em aberto, ${s.vencidos} vencido(s), pagamento ${pct(s.taxaPagamento, 0)} das confirmações.`);
  }
  if (!piores.length) out.push("- **Nenhum valor em aberto.** Todos os confirmados estão pagos ou isentos.");
  const lista = c.cobrancaPriorizada ?? [];
  if (lista.length) {
    out.push("- **Cobrar primeiro:**");
    for (const i of lista.slice(0, 8)) out.push(`  - ${i.aluno} (${i.turma}) — ${moeda(i.valor)}${i.diasAtraso ? `, ${i.diasAtraso} dia(s) de atraso` : ""}`);
  }
  const emitir = c.geral.sim - c.geral.emitidas;
  if (emitir > 0) out.push(`- ${emitir} confirmação(ões) ainda **sem cobrança emitida**.`);
  return out.join("\n");
}

export function insightsDirecao(c: ContextoInsights): string {
  const out: string[] = [];
  const g = c.geral;
  out.push(`- Adesão geral **${pct(g.adesao, 0)}** (meta ${pct(c.meta, 0)}), projeção de **${pct(c.projecao.adesaoProjetada, 0)}** no prazo (${c.projecao.simProjetado} alunos).`);
  out.push(`- Pagamento: ${pct(g.taxaPagamento, 0)} das confirmações; ${moeda(g.valorAberto)} em aberto, ${moeda(g.valorVencido)} vencidos.`);
  if (c.pontoEquilibrio != null) {
    const ok = c.projecao.simProjetado >= c.pontoEquilibrio;
    out.push(ok
      ? `- Viável: projeção acima do ponto de equilíbrio (${c.pontoEquilibrio} pagantes).`
      : `- ⚠️ **Risco de viabilidade**: projeção abaixo do ponto de equilíbrio (${c.pontoEquilibrio} pagantes). Considere ações de adesão, rever custos ou prorrogar prazo.`);
  }
  if (c.projecao.simProjetado < c.minimoAlunos) out.push(`- ⚠️ Projeção abaixo do mínimo de ${c.minimoAlunos} alunos definido.`);
  const recusaValor = g.nao ? (g.motivos.valor / g.nao) * 100 : 0;
  if (recusaValor >= 30) out.push(`- ${pct(recusaValor, 0)} das recusas por **valor** — alerta para a precificação dos próximos passeios e eventos.`);
  const criticas = c.salas.filter((s) => s.adesao < c.meta - 15);
  if (criticas.length) out.push(`- Salas críticas: ${criticas.map((s) => `${s.turma} (${pct(s.adesao, 0)})`).join(", ")}.`);
  return out.join("\n");
}
