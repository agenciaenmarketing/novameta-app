import type { Canal, Forma, Grade, Papel } from "./tipos";

export const GRUPOS: Record<Grade, { rotulo: string; tam: string[] }> = {
  g1: { rotulo: "2/4/6/8", tam: ["2", "4", "6", "8"] },
  g2: { rotulo: "10/12/14/16", tam: ["10", "12", "14", "16"] },
  g3: { rotulo: "P/M/G", tam: ["P", "M", "G"] },
  g4: { rotulo: "GG/EG", tam: ["GG", "EG"] },
  un: { rotulo: "Único", tam: ["UN"] },
};
export const ORDEM_GRUPOS: Grade[] = ["g1", "g2", "g3", "g4", "un"];
export const ORDEM_TAM = ["2", "4", "6", "8", "10", "12", "14", "16", "P", "M", "G", "GG", "EG", "UN"];
export const FORMAS: Forma[] = ["PIX", "Dinheiro", "Cartão de débito", "Cartão de crédito", "Boleto", "Agenda digital", "Transferência"];
/** Onde o pedido foi feito. */
export const CANAIS: Canal[] = ["Secretaria", "Ligação", "WhatsApp", "Layers"];
export const CATS_DESPESA = ["Embalagens e sacolas", "Frete", "Bordado / personalização", "Taxas de cartão", "Outras"];
export const MOTIVOS_AJUSTE = ["Entrada avulsa (sem pedido)", "Devolução de cliente", "Troca", "Avaria / perda", "Correção de contagem"];
export const SERIES_SUG = ["Berçário", "Maternal I", "Maternal II", "Pré I", "Pré II", "1º ano", "2º ano", "3º ano", "4º ano", "5º ano", "6º ano", "7º ano", "8º ano", "9º ano", "1ª série EM", "2ª série EM", "3ª série EM"];
export const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const MESES_L = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export const PAPEIS: Record<Papel, string> = { vendedor: "Vendedor (secretaria)", direcao: "Direção" };
