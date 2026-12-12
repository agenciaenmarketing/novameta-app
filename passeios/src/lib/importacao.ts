import type { Aluno, Segmento, Turma } from "./types";
import { normalizar } from "./utils";

export const CAMPOS_IMPORTACAO = [
  { campo: "matricula", rotulo: "Matrícula", obrigatorio: false, apelidos: ["matricula", "ra", "codigo", "cod aluno", "codigo do aluno", "registro"] },
  { campo: "nome", rotulo: "Nome do aluno", obrigatorio: true, apelidos: ["nome", "aluno", "nome do aluno", "nome aluno", "estudante"] },
  { campo: "turma", rotulo: "Série / turma", obrigatorio: true, apelidos: ["turma", "serie", "série", "classe", "sala", "serie/turma", "ano/serie"] },
  { campo: "segmento", rotulo: "Segmento", obrigatorio: false, apelidos: ["segmento", "curso", "nivel", "nivel de ensino", "ensino"] },
  { campo: "responsavel", rotulo: "Responsável", obrigatorio: false, apelidos: ["responsavel", "nome do responsavel", "responsavel financeiro", "mae", "pai", "filiacao"] },
  { campo: "telefone", rotulo: "Telefone", obrigatorio: false, apelidos: ["telefone", "celular", "whatsapp", "fone", "tel", "telefone responsavel", "celular responsavel"] },
  { campo: "situacao", rotulo: "Situação", obrigatorio: false, apelidos: ["situacao", "status", "situacao do aluno"] },
  { campo: "email", rotulo: "E-mail", obrigatorio: false, apelidos: ["email", "e-mail", "email responsavel", "e-mail responsavel"] },
] as const;

export type CampoImportacao = (typeof CAMPOS_IMPORTACAO)[number]["campo"];
export type Mapeamento = Partial<Record<CampoImportacao, number>>; // campo → índice da coluna

export interface Planilha {
  cabecalho: string[];
  linhas: string[][];
}

export function sugerirMapeamento(cabecalho: string[]): Mapeamento {
  const m: Mapeamento = {};
  const norm = cabecalho.map((h) => normalizar(h));
  for (const def of CAMPOS_IMPORTACAO) {
    let idx = norm.findIndex((h) => (def.apelidos as readonly string[]).includes(h));
    if (idx < 0) idx = norm.findIndex((h) => def.apelidos.some((a) => h.includes(a)));
    if (idx >= 0 && !Object.values(m).includes(idx)) m[def.campo] = idx;
  }
  return m;
}

export function inferirSegmento(texto: string | undefined, turma: string): Segmento {
  const t = normalizar(`${texto ?? ""} ${turma}`);
  if (/infantil|maternal|jardim|bercario|pre|grupo|g[1-5]\b|ed\.? inf/.test(t)) return "infantil";
  if (/medio|em\b|[1-3]a? ?serie|[1-3]º? ?ano em/.test(t)) return "medio";
  if (/fund(amental)? ?(ii|2)|\b[6-9]º? ?ano|\b[6-9]a\b/.test(t)) return "fund2";
  if (/fund(amental)? ?(i|1)|\b[1-5]º? ?ano/.test(t)) return "fund1";
  return "fund1";
}

/** Chave estável para alunos sem matrícula: "NOME-" + nome sem acentos. */
export function matriculaPorNome(nome: string): string {
  return "NOME-" + normalizar(nome).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").toUpperCase();
}

export interface LinhaImportada {
  matricula: string;
  nome: string;
  turma: string;
  segmento: Segmento;
  responsavel: string | null;
  telefone: string | null;
  email: string | null;
}

export function aplicarMapeamento(p: Planilha, m: Mapeamento): { linhas: LinhaImportada[]; erros: string[] } {
  const linhas: LinhaImportada[] = [];
  const erros: string[] = [];
  const vistos = new Set<string>();
  p.linhas.forEach((l, i) => {
    const get = (c: CampoImportacao) => (m[c] != null ? String(l[m[c]!] ?? "").trim() : "");
    const nome = get("nome");
    const turma = get("turma");
    // Sem matrícula na planilha, o nome completo vira a chave do aluno.
    const matricula = get("matricula") || (nome ? matriculaPorNome(nome) : "");
    if (!nome && !get("matricula")) return; // linha vazia
    // Situação do SophiA (Ativa, Inativa, Transferida, Cancelada…): só ativos entram na base.
    if (/inativ|transfer|cancel|tranc|desist|evad|conclu/.test(normalizar(get("situacao")))) return;
    if (!nome || !turma) {
      erros.push(`Linha ${i + 2}: nome e série/turma são obrigatórios.`);
      return;
    }
    if (vistos.has(matricula)) {
      erros.push(`Linha ${i + 2}: ${nome} aparece repetido no arquivo (mantida a primeira linha).`);
      return;
    }
    vistos.add(matricula);
    linhas.push({
      matricula, nome, turma,
      segmento: inferirSegmento(get("segmento"), turma),
      responsavel: get("responsavel") || null,
      telefone: get("telefone") || null,
      email: get("email") || null,
    });
  });
  return { linhas, erros };
}

export interface PlanoImportacao {
  turmasNovas: { nome: string; segmento: Segmento }[];
  novos: LinhaImportada[];
  atualizados: { aluno: Aluno; linha: LinhaImportada; mudouTurma: boolean }[];
  inalterados: number;
  inativar: Aluno[];
  reativar: Aluno[];
}

/** Deduplica por matrícula; detecta troca de turma; lista ativos ausentes no arquivo para inativar. */
export function planejarImportacao(linhas: LinhaImportada[], alunos: Aluno[], turmas: Turma[]): PlanoImportacao {
  const porMatricula = new Map(alunos.map((a) => [a.matricula, a]));
  // Fallback por nome: casa a planilha com alunos cadastrados sem matrícula (ou com outra chave).
  const porNome = new Map<string, Aluno[]>();
  for (const a of alunos) {
    const k = normalizar(a.nome).replace(/\s+/g, " ");
    porNome.set(k, [...(porNome.get(k) ?? []), a]);
  }
  const encontrados = new Set<string>();
  const turmaPorNome = new Map(turmas.map((t) => [normalizar(t.nome), t]));
  const plano: PlanoImportacao = { turmasNovas: [], novos: [], atualizados: [], inalterados: 0, inativar: [], reativar: [] };
  const novasVistas = new Set<string>();
  for (const l of linhas) {
    const tn = normalizar(l.turma);
    if (!turmaPorNome.has(tn) && !novasVistas.has(tn)) {
      novasVistas.add(tn);
      plano.turmasNovas.push({ nome: l.turma, segmento: l.segmento });
    }
    const homonimos = porNome.get(normalizar(l.nome).replace(/\s+/g, " ")) ?? [];
    const a = porMatricula.get(l.matricula) ?? (homonimos.length === 1 && !encontrados.has(homonimos[0].id) ? homonimos[0] : undefined);
    if (!a) { plano.novos.push(l); continue; }
    encontrados.add(a.id);
    const turmaAtual = turmas.find((t) => t.id === a.turma_id);
    const mudouTurma = normalizar(turmaAtual?.nome ?? "") !== tn;
    const mudouDados =
      a.nome !== l.nome ||
      (a.matricula !== l.matricula && !l.matricula.startsWith("NOME-")) ||
      (l.responsavel != null && a.responsavel !== l.responsavel) ||
      (l.telefone != null && a.telefone !== l.telefone) ||
      (l.email != null && a.email !== l.email);
    if (!a.ativo) plano.reativar.push(a);
    if (mudouTurma || mudouDados || !a.ativo) plano.atualizados.push({ aluno: a, linha: l, mudouTurma });
    else plano.inalterados++;
  }
  plano.inativar = alunos.filter((a) => a.ativo && !encontrados.has(a.id));
  return plano;
}
