// Importação do relatório de recebidos (ex.: SophiA "Relatório de contas recebidas").
// O relatório vem agrupado por série, com cabeçalho repetido, linhas de total e a data
// só na primeira linha de cada dia. Lemos a matriz inteira e extraímos um pagamento por linha.
import type { Aluno, Cobranca, FormaPagamento, Participacao } from "./types";
import { parseMoeda } from "./format";
import { normalizar } from "./utils";

export const CAMPOS_BAIXA = [
  { campo: "nome", rotulo: "Aluno / sacado", apelidos: ["sacado", "aluno", "nome", "nome do aluno", "estudante", "pagador"] },
  { campo: "turma", rotulo: "Série / turma", apelidos: ["turma", "serie", "serie turma", "classe"] },
  { campo: "matricula", rotulo: "Matrícula", apelidos: ["matricula", "ra", "codigo do aluno", "cod aluno"] },
  { campo: "data_pagamento", rotulo: "Data do pagamento", apelidos: ["data", "data pagamento", "data de pagamento", "data baixa", "data da baixa", "dt pagamento", "data recebimento", "data credito"] },
  { campo: "valor_pago", rotulo: "Valor recebido", apelidos: ["recebido", "valor recebido", "valor pago", "valor pagamento", "vl pagamento", "vl pago", "valor baixa", "valor liquidado"] },
  { campo: "valor", rotulo: "Valor previsto", apelidos: ["previsto", "total previsto", "valor", "valor titulo", "valor do titulo", "valor original"] },
  { campo: "vencimento", rotulo: "Vencimento", apelidos: ["vcto", "vencimento", "data vencimento", "dt vencimento", "venc"] },
  { campo: "situacao", rotulo: "Situação", apelidos: ["situacao", "status"] },
  { campo: "forma", rotulo: "Forma de pagamento", apelidos: ["forma pg", "forma pg.", "forma", "forma de pagamento", "forma recebimento"] },
  { campo: "descricao", rotulo: "Descrição / parcela", apelidos: ["descr", "descr.", "descricao", "historico", "parcela"] },
] as const;

export type CampoBaixa = (typeof CAMPOS_BAIXA)[number]["campo"];
export type MapaBaixa = Partial<Record<CampoBaixa, number>>;

const limpa = (h: string) => normalizar(h).replace(/[.:º°]/g, "").replace(/_/g, " ").replace(/\s+/g, " ").trim();

export function sugerirMapaBaixa(cabecalho: string[]): MapaBaixa {
  const m: MapaBaixa = {};
  const norm = cabecalho.map(limpa);
  const usados = new Set<number>();
  for (const def of CAMPOS_BAIXA) {
    const ap = def.apelidos.map(limpa);
    let idx = norm.findIndex((h, i) => h && !usados.has(i) && ap.includes(h));
    if (idx < 0) idx = norm.findIndex((h, i) => h && !usados.has(i) && ap.some((a) => a.length > 3 && h.includes(a)));
    if (idx >= 0) {
      m[def.campo] = idx;
      usados.add(idx);
    }
  }
  return m;
}

/** dd/mm/aaaa, d/m/aa, aaaa-mm-dd → aaaa-mm-dd (padrão brasileiro: dia primeiro). */
export function parseDataBR(s: string | undefined | null): string | null {
  if (!s) return null;
  const t = String(s).trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(\s|$)/);
  if (m) {
    const ano = m[3].length === 2 ? `20${m[3]}` : m[3];
    const dia = Number(m[1]), mes = Number(m[2]);
    if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
    return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  }
  return null;
}

const CANCELADO = /(cancelad|estornad|isent)/;
const ABERTO = /(nao pago|em aberto|aberto|pendente|a vencer|vencid|atras)/;
const PAGO = /(pago|paga|quitad|liquidad|baixad|recebid|compensad)/;

export type SituacaoLinha = "pago" | "aberto" | "cancelado";

/** A coluna de situação manda; sem ela, valor ou data de recebimento indicam pago. */
export function situacaoDaLinha(situacao: string, dataPagamento: string | null, valorPago: number | null): SituacaoLinha {
  const s = normalizar(situacao);
  if (CANCELADO.test(s)) return "cancelado";
  if (ABERTO.test(s)) return "aberto";
  if (PAGO.test(s)) return "pago";
  if ((valorPago != null && valorPago > 0) || dataPagamento) return "pago";
  return "aberto";
}

export function formaDoTexto(s: string): FormaPagamento | null {
  const t = normalizar(s);
  if (!t) return null;
  if (/pix/.test(t)) return "pix";
  if (/boleto|cobranca bancaria|bancari/.test(t)) return "boleto";
  if (/cart/.test(t)) return /parcel|credito/.test(t) ? "cartao_parcelado" : "cartao_vista";
  if (/dinheiro|especie/.test(t)) return "dinheiro";
  return null;
}

/** "Wet'n Wild - 1ª/3" → { k: 1, n: 3 } */
export function parcelaDaDescricao(s: string): { k: number; n: number } | null {
  const m = s.match(/(\d+)\s*[ªaº°]?\s*\/\s*(\d+)/);
  return m ? { k: Number(m[1]), n: Number(m[2]) } : null;
}

export interface LinhaBaixa {
  linha: number;
  nome: string;
  matricula: string;
  turma: string | null; // série da seção do relatório, se houver
  situacao: SituacaoLinha;
  dataPagamento: string | null;
  valorPago: number | null;
  valor: number | null;
  vencimento: string | null;
  forma: FormaPagamento | null;
  parcela: { k: number; n: number } | null;
}

const PARECE_TURMA = /(\bano\b|serie|jardim|maternal|bercario|infantil|medio|fundamental|\bem\b|\bef\b)/;

export interface LeituraRecebidos {
  cabecalho: string[];
  mapa: MapaBaixa;
  linhas: LinhaBaixa[];
}

/**
 * Lê a matriz bruta da planilha. Acha o cabeçalho (linha com coluna de aluno/sacado),
 * ignora cabeçalhos repetidos, totais e rodapés, e herda a data da linha anterior.
 */
export function lerRecebidos(matriz: string[][], mapaManual?: MapaBaixa): LeituraRecebidos | null {
  const idxCab = matriz.findIndex((l) => {
    const m = sugerirMapaBaixa(l.map(String));
    return m.nome != null && (m.valor_pago != null || m.valor != null || m.situacao != null || m.data_pagamento != null);
  });
  if (idxCab < 0) return null;
  const cabecalho = matriz[idxCab].map(String);
  const mapa = mapaManual ?? sugerirMapaBaixa(cabecalho);
  if (mapa.nome == null) return { cabecalho, mapa, linhas: [] };
  const assinatura = cabecalho.map(limpa).join("|");

  const linhas: LinhaBaixa[] = [];
  let turma: string | null = null;
  let ultimaData: string | null = null;
  // Seção de série que aparece logo antes do primeiro cabeçalho.
  for (let i = idxCab - 1; i >= 0 && i >= idxCab - 3; i--) {
    const cel = matriz[i].map((c) => String(c).trim()).filter(Boolean);
    if (cel.length === 1 && PARECE_TURMA.test(normalizar(cel[0]))) { turma = cel[0]; break; }
  }
  for (let i = idxCab + 1; i < matriz.length; i++) {
    const l = matriz[i].map((c) => String(c ?? "").trim());
    if (l.map(limpa).join("|") === assinatura) { ultimaData = null; continue; } // cabeçalho repetido
    const preenchidas = l.filter(Boolean);
    if (!preenchidas.length) continue;
    const get = (c: CampoBaixa) => (mapa[c] != null ? l[mapa[c]!] ?? "" : "");
    const nome = get("nome");
    if (!nome) {
      // Linha de seção (só a série) ou total/rodapé.
      if (preenchidas.length === 1 && PARECE_TURMA.test(normalizar(preenchidas[0])) && !/total/i.test(preenchidas[0])) {
        turma = preenchidas[0];
        ultimaData = null;
      }
      continue;
    }
    if (/^total|^\*/i.test(nome)) continue;
    // Títulos do relatório ("Unidade: Colégio…") não têm valor nem situação.
    if (!get("valor_pago") && !get("valor") && !get("situacao")) continue;
    const dataLinha = parseDataBR(get("data_pagamento"));
    if (dataLinha) ultimaData = dataLinha;
    const dataPagamento = dataLinha ?? (mapa.data_pagamento != null ? ultimaData : null);
    const valorPago = parseMoeda(get("valor_pago"));
    linhas.push({
      linha: i + 1,
      nome,
      matricula: get("matricula"),
      turma: get("turma") || turma,
      situacao: situacaoDaLinha(get("situacao"), dataPagamento, valorPago),
      dataPagamento,
      valorPago,
      valor: parseMoeda(get("valor")),
      vencimento: parseDataBR(get("vencimento")),
      forma: formaDoTexto(get("forma")),
      parcela: parcelaDaDescricao(get("descricao")),
    });
  }
  return { cabecalho, mapa, linhas };
}

/** Junta parcelas do mesmo aluno: soma recebido, guarda a última data, detecta quitação parcial. */
export interface PagamentoAluno {
  chave: string;
  nome: string;
  matricula: string;
  turma: string | null;
  linhas: LinhaBaixa[];
  situacao: SituacaoLinha | "parcial";
  totalPago: number;
  ultimaData: string | null;
  vencimento: string | null;
  forma: FormaPagamento | null;
  parcelasPagas: number;
  parcelasTotal: number | null;
}

const chaveNome = (s: string) => normalizar(s).replace(/\s+/g, " ").trim();

export function agruparPorAluno(linhas: LinhaBaixa[]): PagamentoAluno[] {
  const g = new Map<string, PagamentoAluno>();
  for (const l of linhas) {
    // Sem matrícula, nome + série separa homônimos de turmas diferentes.
    const chave = l.matricula ? `m:${l.matricula}` : `n:${chaveNome(l.nome)}|${chaveNome(l.turma ?? "")}`;
    const p = g.get(chave) ?? {
      chave, nome: l.nome, matricula: l.matricula, turma: l.turma, linhas: [], situacao: "aberto" as PagamentoAluno["situacao"],
      totalPago: 0, ultimaData: null, vencimento: l.vencimento, forma: l.forma, parcelasPagas: 0, parcelasTotal: null,
    };
    p.linhas.push(l);
    g.set(chave, p);
  }
  for (const p of g.values()) {
    const pagas = p.linhas.filter((l) => l.situacao === "pago");
    p.totalPago = pagas.reduce((s, l) => s + (l.valorPago ?? l.valor ?? 0), 0);
    p.ultimaData = pagas.map((l) => l.dataPagamento).filter(Boolean).sort().at(-1) ?? null;
    p.forma = pagas.find((l) => l.forma)?.forma ?? p.forma;
    p.parcelasTotal = Math.max(0, ...p.linhas.map((l) => l.parcela?.n ?? 0)) || null;
    p.parcelasPagas = new Set(pagas.map((l) => l.parcela?.k ?? 1)).size;
    if (p.linhas.every((l) => l.situacao === "cancelado")) p.situacao = "cancelado";
    else if (!pagas.length) p.situacao = "aberto";
    else if (p.parcelasTotal && p.parcelasPagas < p.parcelasTotal) p.situacao = "parcial";
    else p.situacao = "pago";
  }
  return [...g.values()];
}

export interface ItemPlanoBaixa {
  pagamento: PagamentoAluno;
  participacao: Participacao;
  aluno: Aluno;
}

export interface PlanoBaixas {
  pagar: ItemPlanoBaixa[]; // vão virar "Pago"
  parciais: ItemPlanoBaixa[]; // pagaram só parte das parcelas
  emAberto: ItemPlanoBaixa[];
  jaPagos: ItemPlanoBaixa[];
  cancelados: ItemPlanoBaixa[];
  naoConfirmados: { pagamento: PagamentoAluno; aluno: Aluno; participacao: Participacao | null }[];
  naoEncontrados: PagamentoAluno[];
  ambiguos: PagamentoAluno[];
  semPagamento: Participacao[]; // confirmados que não aparecem no relatório
}

/** Cruza por matrícula; sem ela, pelo nome completo, usando a série para desempatar homônimos. */
export function planejarBaixas(pagamentos: PagamentoAluno[], participacoes: Participacao[], alunos: Aluno[], cobrancas: Cobranca[], turmaNome: Map<string, string>): PlanoBaixas {
  const plano: PlanoBaixas = { pagar: [], parciais: [], emAberto: [], jaPagos: [], cancelados: [], naoConfirmados: [], naoEncontrados: [], ambiguos: [], semPagamento: [] };
  const partPorAluno = new Map(participacoes.map((p) => [p.aluno_id, p]));
  const cobPorPart = new Map(cobrancas.map((c) => [c.participacao_id, c]));
  const porMatricula = new Map(alunos.map((a) => [a.matricula.trim(), a]));
  const porNome = new Map<string, Aluno[]>();
  for (const a of alunos) porNome.set(chaveNome(a.nome), [...(porNome.get(chaveNome(a.nome)) ?? []), a]);
  const vistos = new Set<string>();

  for (const pg of pagamentos) {
    let aluno = pg.matricula ? porMatricula.get(pg.matricula.trim()) : undefined;
    if (!aluno) {
      let cand = porNome.get(chaveNome(pg.nome)) ?? [];
      if (cand.length > 1 && pg.turma) {
        const t = chaveNome(pg.turma);
        const mesmaTurma = cand.filter((a) => chaveNome(turmaNome.get(a.turma_id ?? "") ?? "") === t);
        if (mesmaTurma.length) cand = mesmaTurma;
      }
      if (cand.length > 1) {
        const noPasseio = cand.filter((a) => partPorAluno.has(a.id));
        if (noPasseio.length === 1) cand = noPasseio;
      }
      if (cand.length > 1) { plano.ambiguos.push(pg); continue; }
      aluno = cand[0];
    }
    if (!aluno) { plano.naoEncontrados.push(pg); continue; }
    const part = partPorAluno.get(aluno.id) ?? null;
    if (!part || part.resposta !== "sim") {
      if (pg.situacao === "pago" || pg.situacao === "parcial") plano.naoConfirmados.push({ pagamento: pg, aluno, participacao: part });
      continue;
    }
    vistos.add(part.id);
    const item = { pagamento: pg, participacao: part, aluno };
    const atual = cobPorPart.get(part.id)?.status;
    if (pg.situacao === "cancelado") plano.cancelados.push(item);
    else if (pg.situacao === "parcial") plano.parciais.push(item);
    else if (pg.situacao === "pago") (atual === "pago" ? plano.jaPagos : plano.pagar).push(item);
    else plano.emAberto.push(item);
  }
  plano.semPagamento = participacoes.filter((p) => p.resposta === "sim" && !vistos.has(p.id));
  return plano;
}
