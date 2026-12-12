import type { TipoAtividade } from "./types";

export const NOME_SISTEMA = "Nova Meta Eventos";

type T = { nome: string; Nome: string; fem: boolean; emoji: string };
const BASE: Record<TipoAtividade, T> = {
  passeio: { nome: "passeio", Nome: "Passeio", fem: false, emoji: "🚌" },
  festa: { nome: "festa", Nome: "Festa", fem: true, emoji: "🎉" },
  evento_pedagogico: { nome: "evento", Nome: "Evento", fem: false, emoji: "📚" },
  formatura: { nome: "formatura", Nome: "Formatura", fem: true, emoji: "🎓" },
  curso: { nome: "curso", Nome: "Curso", fem: false, emoji: "🧩" },
};

/** Palavras que mudam conforme a categoria ("o passeio" / "a festa" / "o curso"). */
export function termos(tipo: TipoAtividade | string | null | undefined) {
  const t = BASE[(tipo === "evento" ? "evento_pedagogico" : tipo) as TipoAtividade] ?? BASE.passeio;
  const a = t.fem ? "a" : "o";
  const A = t.fem ? "A" : "O";
  return {
    nome: t.nome,
    Nome: t.Nome,
    o: `${a} ${t.nome}`,
    O: `${A} ${t.nome}`,
    do: `d${a} ${t.nome}`,
    no: `n${a} ${t.nome}`,
    ao: `${t.fem ? "à" : "ao"} ${t.nome}`,
    emoji: t.emoji,
  };
}

/** Categorias fixas (ordem de exibição). */
export const TIPOS_ATIVIDADE: Record<TipoAtividade, string> = {
  passeio: "Passeio",
  festa: "Festa",
  evento_pedagogico: "Evento pedagógico",
  formatura: "Formatura",
  curso: "Curso",
};
