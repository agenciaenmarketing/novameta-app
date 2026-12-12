// Importação das respostas do comunicado exportadas da Layers ("Respostas").
// A planilha tem uma linha por responsável: Destinatário (aluno), Turma, Usuário (responsável),
// Resposta (Sim/Não/-) e Data da resposta. Juntamos por aluno e ficamos com a resposta mais recente.
import type { Aluno, Participacao, Resposta } from "./types";
import { normalizar } from "./utils";
import { parseDataBR } from "./baixas";

export interface RespostaLayers {
  aluno: string;
  turma: string;
  resposta: Exclude<Resposta, "pendente"> | null; // null = ninguém respondeu
  data: string | null; // aaaa-mm-dd
  respondidoPor: string | null;
  conflito: boolean; // um responsável disse Sim e outro Não
  visualizado: boolean;
}

const limpa = (h: string) => normalizar(h).replace(/[()]/g, "").replace(/\s+/g, " ").trim();
const chave = (s: string) => normalizar(s).replace(/\s+/g, " ").trim();

export function lerRespostasLayers(matriz: string[][]): RespostaLayers[] | null {
  const idx = matriz.findIndex((l) => {
    const h = l.map((c) => limpa(String(c)));
    return h.some((c) => c.startsWith("destinatario")) && h.includes("resposta");
  });
  if (idx < 0) return null;
  const h = matriz[idx].map((c) => limpa(String(c)));
  const col = (pred: (c: string) => boolean) => h.findIndex(pred);
  const cAluno = col((c) => c.startsWith("destinatario"));
  const cTurma = col((c) => c.startsWith("turma"));
  const cUsuario = col((c) => c === "usuario" || c.startsWith("responsavel"));
  const cResp = col((c) => c === "resposta");
  const cData = col((c) => c.startsWith("data da resposta") || c === "data resposta");
  const cVis = col((c) => c.startsWith("visualizado"));

  const grupos = new Map<string, RespostaLayers & { _respostas: { r: "sim" | "nao"; d: string | null; por: string }[] }>();
  for (const l of matriz.slice(idx + 1)) {
    const aluno = String(l[cAluno] ?? "").trim();
    if (!aluno) continue;
    const turma = cTurma >= 0 ? String(l[cTurma] ?? "").trim() : "";
    const k = `${chave(aluno)}|${chave(turma)}`;
    const g = grupos.get(k) ?? { aluno, turma, resposta: null, data: null, respondidoPor: null, conflito: false, visualizado: false, _respostas: [] };
    const r = chave(String(l[cResp] ?? ""));
    const d = cData >= 0 ? parseDataBR(String(l[cData] ?? "")) : null;
    if (r === "sim" || r === "nao") g._respostas.push({ r, d, por: cUsuario >= 0 ? String(l[cUsuario] ?? "").trim() : "" });
    if (cVis >= 0 && parseDataBR(String(l[cVis] ?? ""))) g.visualizado = true;
    grupos.set(k, g);
  }
  return [...grupos.values()].map(({ _respostas, ...g }) => {
    if (_respostas.length) {
      const ultima = [..._respostas].sort((a, b) => (a.d ?? "").localeCompare(b.d ?? "")).at(-1)!;
      g.resposta = ultima.r;
      g.data = ultima.d;
      g.respondidoPor = ultima.por || null;
      g.conflito = new Set(_respostas.map((x) => x.r)).size > 1;
    }
    return g;
  });
}

export interface ItemRespostas {
  r: RespostaLayers;
  aluno: Aluno;
  participacao: Participacao | null;
}

export interface PlanoRespostas {
  aplicar: ItemRespostas[]; // estavam pendentes e vão receber a resposta
  divergentes: ItemRespostas[]; // sistema tem resposta diferente da planilha
  iguais: number;
  semResposta: number; // família não respondeu (continua pendente)
  foraDoPasseio: ItemRespostas[]; // aluno existe mas não está no passeio
  naoEncontrados: RespostaLayers[];
  conflitos: ItemRespostas[]; // responsáveis responderam diferente
}

export function planejarRespostas(respostas: RespostaLayers[], participacoes: Participacao[], alunos: Aluno[], turmaNome: Map<string, string>): PlanoRespostas {
  const plano: PlanoRespostas = { aplicar: [], divergentes: [], iguais: 0, semResposta: 0, foraDoPasseio: [], naoEncontrados: [], conflitos: [] };
  const partPorAluno = new Map(participacoes.map((p) => [p.aluno_id, p]));
  const porNome = new Map<string, Aluno[]>();
  for (const a of alunos) porNome.set(chave(a.nome), [...(porNome.get(chave(a.nome)) ?? []), a]);
  for (const r of respostas) {
    let cand = porNome.get(chave(r.aluno)) ?? [];
    if (cand.length > 1 && r.turma) {
      const mesma = cand.filter((a) => chave(turmaNome.get(a.turma_id ?? "") ?? "") === chave(r.turma));
      if (mesma.length) cand = mesma;
    }
    if (cand.length > 1) {
      const noPasseio = cand.filter((a) => partPorAluno.has(a.id));
      if (noPasseio.length === 1) cand = noPasseio;
    }
    if (cand.length !== 1) {
      if (r.resposta) plano.naoEncontrados.push(r);
      continue;
    }
    const aluno = cand[0];
    const participacao = partPorAluno.get(aluno.id) ?? null;
    if (!r.resposta) { plano.semResposta++; continue; }
    const item = { r, aluno, participacao };
    if (r.conflito) plano.conflitos.push(item);
    if (!participacao) plano.foraDoPasseio.push(item);
    else if (participacao.resposta === "pendente") plano.aplicar.push(item);
    else if (participacao.resposta === r.resposta) plano.iguais++;
    else plano.divergentes.push(item);
  }
  return plano;
}
