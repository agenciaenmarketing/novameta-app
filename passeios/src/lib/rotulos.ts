import type {
  FormaPagamento, MotivoNao, Papel, PublicoDisparo, Resposta, Segmento, StatusCobrancaEfetivo,
  StatusComunicado, StatusPasseio, TipoCusto,
} from "./types";

export const PAPEIS: Record<Papel, string> = {
  coordenacao: "Coordenação Pedagógica",
  financeiro: "Financeiro / Administrativo",
  direcao: "Direção",
  professor: "Professor(a) – presença",
};

export const CANAIS_RESPOSTA: Record<import("./types").CanalResposta, string> = {
  comunicado: "Comunicado Oficial",
  layers_atendimento: "Atendimento Layers",
  telefone: "Telefone/Ligação",
  whatsapp: "WhatsApp",
  pessoalmente: "Pessoalmente",
};

export const SEGMENTOS: Record<Segmento, string> = {
  infantil: "Ed. Infantil",
  fund1: "Fund. I",
  fund2: "Fund. II",
  medio: "Médio",
};

export const STATUS_PASSEIO: Record<StatusPasseio, string> = {
  rascunho: "Rascunho",
  precificacao: "Precificação",
  aberto: "Aberto para adesão",
  em_cobranca: "Em cobrança",
  confirmado: "Confirmado",
  realizado: "Realizado",
  fechado: "Fechado",
  cancelado: "Cancelado",
};

export const FLUXO_PASSEIO: StatusPasseio[] = [
  "rascunho", "precificacao", "aberto", "em_cobranca", "confirmado", "realizado", "fechado",
];

export const RESPOSTAS: Record<Resposta, string> = { pendente: "Pendente", sim: "Sim", nao: "Não" };

export const MOTIVOS_NAO: Record<MotivoNao, string> = {
  valor: "Valor / questão financeira",
  data: "Data ou horário",
  compromisso: "Compromisso familiar / viagem",
  saude: "Saúde do aluno",
  seguranca: "Insegurança da família",
  transporte: "Transporte / distância",
  alimentacao: "Restrição alimentar",
  interesse: "Falta de interesse do aluno",
  outro: "Outro",
};

/** Rótulo curto para tabelas e gráficos. */
export const MOTIVOS_NAO_CURTO: Record<MotivoNao, string> = {
  valor: "Valor", data: "Data", compromisso: "Compromisso", saude: "Saúde", seguranca: "Segurança",
  transporte: "Transporte", alimentacao: "Alimentação", interesse: "Interesse", outro: "Outro",
};

export const FORMAS: Record<FormaPagamento, string> = {
  boleto: "Boleto",
  pix: "PIX",
  cartao_vista: "Cartão à vista",
  cartao_parcelado: "Cartão parcelado",
  dinheiro: "Dinheiro",
};

export const STATUS_COBRANCA: Record<StatusCobrancaEfetivo, string> = {
  nao_emitido: "Não emitido",
  emitido: "Emitido",
  pago: "Pago",
  vencido: "Vencido",
  isento: "Isento",
  cancelado: "Cancelado",
  reembolsado: "Reembolsado",
};

export const TIPOS_CUSTO: Record<TipoCusto, string> = {
  fixo: "Fixo (total)",
  por_aluno: "Por aluno",
  por_aluno_dia: "Por aluno por dia",
  por_veiculo: "Por veículo",
  por_acompanhante: "Por acompanhante",
};

export const PUBLICOS: Record<PublicoDisparo, string> = {
  todos: "Todos os alunos",
  pendentes: "Pendentes",
  sim: "Confirmados (Sim)",
  sem_autorizacao: "Confirmados sem autorização",
  emitidos_nao_pagos: "Emitidos não pagos",
  vencidos: "Vencidos",
  pagos: "Pagos",
  presentes: "Presentes",
};

export const STATUS_COMUNICADO: Record<StatusComunicado, string> = {
  rascunho: "Rascunho",
  aprovado: "Aprovado",
  enviado: "Enviado",
  dispensado: "Dispensado",
};
