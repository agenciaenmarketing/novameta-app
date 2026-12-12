// Itens de custo sugeridos por categoria: atalhos para não esquecer nada na precificação.
// Os valores ficam zerados: cada evento tem orçamento próprio.
import type { TipoAtividade, TipoCusto } from "./types";

export interface ItemModelo {
  categoria: string;
  tipo: TipoCusto;
  capacidade?: number;
  dica: string;
}

const COMUNS: ItemModelo[] = [
  { categoria: "Seguro", tipo: "por_aluno", dica: "Seguro de acidentes pessoais por aluno." },
  { categoria: "Reserva para imprevistos", tipo: "fixo", dica: "Valor total separado para o inesperado." },
];

export const MODELOS_CUSTO: Record<TipoAtividade, ItemModelo[]> = {
  passeio: [
    { categoria: "Ônibus", tipo: "por_veiculo", capacidade: 46, dica: "Valor por ônibus; o sistema calcula quantos são necessários." },
    { categoria: "Ingresso", tipo: "por_aluno", dica: "Entrada do local, por aluno." },
    { categoria: "Ingresso acompanhante", tipo: "por_acompanhante", dica: "Entrada de professores/monitores." },
    { categoria: "Lanche", tipo: "por_aluno", dica: "Se o lanche estiver incluso." },
    { categoria: "Guia / monitoria", tipo: "fixo", dica: "Valor total contratado." },
    ...COMUNS,
  ],
  festa: [
    { categoria: "Decoração", tipo: "fixo", dica: "Valor total." },
    { categoria: "Som e iluminação", tipo: "fixo", dica: "Valor total." },
    { categoria: "Buffet / alimentação", tipo: "por_aluno", dica: "Por aluno participante." },
    { categoria: "Brinquedos / atrações", tipo: "fixo", dica: "Valor total." },
    { categoria: "Equipe de apoio", tipo: "por_acompanhante", dica: "Por pessoa da equipe." },
    { categoria: "Lembrancinha", tipo: "por_aluno", dica: "Por aluno." },
    ...COMUNS,
  ],
  evento_pedagogico: [
    { categoria: "Palestrante / oficineiro", tipo: "fixo", dica: "Cachê total." },
    { categoria: "Material pedagógico", tipo: "por_aluno", dica: "Por aluno." },
    { categoria: "Locação de espaço", tipo: "fixo", dica: "Valor total." },
    { categoria: "Lanche", tipo: "por_aluno", dica: "Por aluno." },
    { categoria: "Certificado", tipo: "por_aluno", dica: "Por aluno." },
    ...COMUNS,
  ],
  formatura: [
    { categoria: "Espaço / salão", tipo: "fixo", dica: "Valor total." },
    { categoria: "Beca e capelo", tipo: "por_aluno", dica: "Por formando." },
    { categoria: "Fotografia e filmagem", tipo: "fixo", dica: "Valor total." },
    { categoria: "Decoração", tipo: "fixo", dica: "Valor total." },
    { categoria: "Buffet", tipo: "por_aluno", dica: "Por formando (convidados à parte)." },
    { categoria: "Cerimonial", tipo: "fixo", dica: "Valor total." },
    { categoria: "Diploma / canudo", tipo: "por_aluno", dica: "Por formando." },
    ...COMUNS,
  ],
  curso: [
    { categoria: "Monitores / professores", tipo: "por_aluno_dia", dica: "Custo de equipe dividido por aluno por dia." },
    { categoria: "Material das oficinas", tipo: "por_aluno_dia", dica: "Por aluno por dia." },
    { categoria: "Lanche", tipo: "por_aluno_dia", dica: "Por aluno por dia." },
    { categoria: "Kit / camiseta", tipo: "por_aluno", dica: "Uma vez por aluno." },
    { categoria: "Coordenação do curso", tipo: "fixo", dica: "Valor total do período." },
    ...COMUNS,
  ],
};
