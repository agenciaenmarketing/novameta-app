import type { TipoAtividade } from "./types";

/** Palavras que mudam entre passeio e evento ("o passeio" / "o evento"). */
export function termos(tipo: TipoAtividade | null | undefined) {
  const ev = tipo === "evento";
  return {
    nome: ev ? "evento" : "passeio",
    Nome: ev ? "Evento" : "Passeio",
    o: ev ? "o evento" : "o passeio",
    O: ev ? "O evento" : "O passeio",
    do: ev ? "do evento" : "do passeio",
    no: ev ? "no evento" : "no passeio",
    ao: ev ? "ao evento" : "ao passeio",
    emoji: ev ? "🎉" : "🚌",
  };
}

export const TIPOS_ATIVIDADE: Record<TipoAtividade, string> = { passeio: "Passeio", evento: "Evento" };
