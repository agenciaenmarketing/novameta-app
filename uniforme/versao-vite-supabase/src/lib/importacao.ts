// Importação da base de alunos (CSV/XLSX do SophiA ou outro): mapeia colunas e casa com a base sem duplicar.
import type { Aluno } from "./tipos";

const norm = (s: string) => (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export type CampoAluno = "nome" | "serie" | "turma" | "matricula" | "responsavel" | "telefone" | "email";
export const CAMPOS_ALUNO: { k: CampoAluno; rotulo: string; sin: string[] }[] = [
  { k: "nome", rotulo: "Nome do aluno", sin: ["nome", "aluno", "nome do aluno", "estudante", "nome completo", "nome aluno"] },
  { k: "serie", rotulo: "Série / ano", sin: ["serie", "ano", "ano/serie", "serie/ano", "curso", "segmento", "nivel", "etapa"] },
  { k: "turma", rotulo: "Turma", sin: ["turma", "classe", "sala"] },
  { k: "matricula", rotulo: "Matrícula", sin: ["matricula", "ra", "codigo", "cod", "id", "numero matricula"] },
  { k: "responsavel", rotulo: "Responsável", sin: ["responsavel", "responsavel financeiro", "nome do responsavel", "mae", "pai", "resp"] },
  { k: "telefone", rotulo: "Telefone / WhatsApp", sin: ["telefone", "celular", "whatsapp", "fone", "tel", "contato", "telefone responsavel", "celular responsavel"] },
  { k: "email", rotulo: "E-mail", sin: ["email", "e-mail", "email responsavel"] },
];

export type Mapa = Record<CampoAluno, number>;

export function mapearColunas(cab: string[]): Mapa {
  const h = cab.map(norm);
  const out = {} as Mapa;
  const usados = new Set<number>();
  for (const c of CAMPOS_ALUNO) {
    let i = h.findIndex((x, j) => !usados.has(j) && c.sin.includes(x));
    if (i < 0) i = h.findIndex((x, j) => !usados.has(j) && c.sin.some((s) => x.includes(s)));
    out[c.k] = i;
    if (i >= 0) usados.add(i);
  }
  return out;
}

export interface LinhaPlano { dados: Record<CampoAluno, string>; existente: Aluno | null }

/** Casa por matrícula; sem matrícula, por nome + série. */
export function planejarImportacao(linhas: string[][], mapa: Mapa, existentes: Aluno[]): LinhaPlano[] {
  const porMat = new Map(existentes.filter((a) => a.matricula).map((a) => [String(a.matricula), a]));
  const porNome = new Map(existentes.map((a) => [norm(a.nome) + "|" + norm(a.serie), a]));
  const vistos = new Set<string>();
  const out: LinhaPlano[] = [];
  for (const l of linhas) {
    const dados = Object.fromEntries(CAMPOS_ALUNO.map((c) => [c.k, mapa[c.k] >= 0 ? String(l[mapa[c.k]] ?? "").trim() : ""])) as Record<CampoAluno, string>;
    if (!dados.nome) continue;
    const chave = dados.matricula || norm(dados.nome) + "|" + norm(dados.serie);
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    const existente = (dados.matricula && porMat.get(dados.matricula)) || porNome.get(norm(dados.nome) + "|" + norm(dados.serie)) || null;
    out.push({ dados, existente });
  }
  return out;
}

/** Linha pronta para gravar: no existente, só sobrescreve campos preenchidos. */
export function linhaParaGravar(p: LinhaPlano): Partial<Aluno> {
  const preenchidos = Object.fromEntries(Object.entries(p.dados).filter(([, v]) => v !== ""));
  if (p.existente) return { id: p.existente.id, ...preenchidos, ativo: true };
  return { ...p.dados, matricula: p.dados.matricula || null, ativo: true };
}
