// Tipos espelham as tabelas do Supabase (supabase/migrations). Se divergir, o SQL manda.

export type Papel = "coordenacao" | "financeiro" | "direcao" | "professor";

/** Por onde a família respondeu. */
export type CanalResposta = "comunicado" | "layers_atendimento" | "telefone" | "whatsapp" | "pessoalmente";

export type Segmento = "infantil" | "fund1" | "fund2" | "medio";

export type StatusPasseio =
  | "rascunho"
  | "precificacao"
  | "aberto"
  | "em_cobranca"
  | "confirmado"
  | "realizado"
  | "fechado"
  | "cancelado";

export type Resposta = "pendente" | "sim" | "nao";
export type MotivoNao =
  | "valor"
  | "data"
  | "compromisso"
  | "saude"
  | "seguranca"
  | "transporte"
  | "alimentacao"
  | "interesse"
  | "outro";

export type FormaPagamento = "boleto" | "pix" | "cartao_vista" | "cartao_parcelado" | "dinheiro";

/** Status gravado. "vencido" nunca é gravado: é derivado (ver statusCobrancaEfetivo). */
export type StatusCobranca = "nao_emitido" | "emitido" | "pago" | "isento" | "cancelado" | "reembolsado";
export type StatusCobrancaEfetivo = StatusCobranca | "vencido";

export type TipoCusto = "fixo" | "por_aluno" | "por_aluno_dia" | "por_veiculo" | "por_acompanhante";

export type PublicoDisparo =
  | "todos"
  | "pendentes"
  | "sim"
  | "sem_autorizacao"
  | "emitidos_nao_pagos"
  | "vencidos"
  | "pagos"
  | "presentes";

export type StatusComunicado = "rascunho" | "aprovado" | "enviado" | "dispensado";

export interface Profile {
  id: string;
  nome: string;
  email: string;
  ativo: boolean;
  created_at?: string;
}

export interface UserRole {
  id: string;
  user_id: string;
  role: Papel;
}

export interface Turma {
  id: string;
  nome: string;
  segmento: Segmento;
  ano_letivo: number;
  professor: string | null;
  ativo: boolean;
}

export interface Aluno {
  id: string;
  matricula: string;
  nome: string;
  turma_id: string | null;
  responsavel: string | null;
  telefone: string | null;
  email: string | null;
  ativo: boolean;
  updated_at?: string;
}

export interface Passeio {
  id: string;
  tipo: TipoAtividade;
  chamada: string | null; // frase de impacto do comunicado
  nao_permitido: string | null;
  avisos: string | null;
  nome: string;
  destino: string;
  objetivo: string | null;
  data: string; // yyyy-mm-dd
  hora_saida: string | null; // HH:MM
  hora_retorno: string | null;
  programacao: string | null; // roteiro do dia
  valor_inclui: string | null; // o que o valor cobre (texto às famílias)
  politica_cancelamento: string | null; // desistência, reembolso, chuva
  local_embarque: string | null;
  prazo_confirmacao: string | null;
  vencimento_pagamento: string | null;
  formas_pagamento: FormaPagamento[];
  parcelas_max: number;
  o_que_levar: string | null;
  uniforme: string | null;
  lanche_incluso: boolean;
  lanche_obs: string | null;
  contato_responsavel: string | null;
  meta_adesao: number; // %
  minimo_alunos: number;
  valor_final: number | null;
  status: StatusPasseio;
  aprendizados: string | null;
  fechado_em: string | null;
  /** Etiquetas livres (ex.: "2027", "fim de ano", "fund1"). */
  tags: string[];
  /** Gratuito para os alunos (sem cobrança; a adesão abre sem precificação). */
  gratuito?: boolean;
  /** Gratuito e sem custo para o colégio (nada a lançar). */
  sem_custo?: boolean;
  created_at?: string;
}

/** Opção que a família escolhe ao responder Sim (ex.: curso de férias semanal/quinzenal/mensal). */
export interface Plano {
  id: string;
  passeio_id: string;
  nome: string;
  descricao: string | null;
  dias: number;
  valor: number | null;
  mix_pct: number;
  ordem: number;
}

export interface PasseioTurma {
  passeio_id: string;
  turma_id: string;
}

export interface Participacao {
  id: string;
  passeio_id: string;
  aluno_id: string;
  turma_id: string | null;
  resposta: Resposta;
  motivo_nao: MotivoNao | null;
  motivo_obs: string | null;
  respondido_em: string | null; // ISO
  autorizacao: boolean;
  observacoes: string | null;
  presenca_ida: boolean;
  presenca_volta: boolean;
  checkin_em: string | null;
  avulso: boolean;
  canal_resposta: CanalResposta | null;
  respondido_por: string | null; // responsável que respondeu (ex.: importado da Layers)
  registrado_por: string | null; // usuário do sistema que registrou
  origem_resposta: OrigemRegistro | null;
  plano_id: string | null;
}

/** Como a informação entrou no sistema. */
export type OrigemRegistro = "layers" | "sophia" | "manual";

/** Categoria fixa do evento. */
export type TipoAtividade = "passeio" | "festa" | "evento_pedagogico" | "formatura" | "curso";

export interface Historico {
  id: string;
  passeio_id: string;
  participacao_id: string | null;
  tipo: "resposta" | "pagamento";
  de: string | null;
  para: string | null;
  canal: string | null;
  origem: OrigemRegistro | null;
  detalhe: string | null;
  usuario_id: string | null;
  em: string;
}

/** Taxa de cada forma de pagamento: R$ fixo por cobrança e % sobre o valor. */
export type TaxasPagamento = Record<FormaPagamento, { fixo: number; pct: number }>;

export interface Cobranca {
  id: string;
  participacao_id: string;
  passeio_id: string;
  forma: FormaPagamento | null;
  valor: number | null;
  parcelas: number;
  emitido_em: string | null;
  vencimento: string | null;
  status: StatusCobranca;
  pago_em: string | null;
  valor_pago: number | null;
  taxa_real: number | null;
  observacoes: string | null;
  canal_informacao: CanalResposta | null;
  registrado_por: string | null;
  origem: OrigemRegistro | null;
}

export interface CustoPasseio {
  id: string;
  passeio_id: string;
  categoria: string;
  descricao: string | null;
  tipo: TipoCusto;
  valor_previsto: number; // unitário (por aluno/veículo/acompanhante) ou total (fixo)
  capacidade: number | null; // só por_veiculo
  quantidade_realizada: number | null;
  valor_realizado: number | null; // total realizado
  comprovante_url: string | null;
}

export interface MixPagamento {
  forma: FormaPagamento;
  pct: number; // % das cobranças
  taxa_fixa: number; // R$ por cobrança
  taxa_pct: number; // % sobre o valor
}

export interface ParametrosPrecificacao {
  passeio_id: string;
  adesao_estimada: number; // %
  gratuidades: number;
  alunos_por_acompanhante: number;
  min_acompanhantes: number;
  mix_pagamento: MixPagamento[];
  impostos_pct: number;
  inadimplencia_pct: number;
  margem_minima_pct: number;
  margem_alvo_pct: number;
  margem_premium_pct: number;
  arredondamento: number;
  /** Impostos/taxas como % do preço ou como R$ por aluno pagante. */
  impostos_modo: "pct" | "valor";
  impostos_valor: number;
  /** Preço em estudo (antes de definir o valor final) e o texto que explica o valor. */
  preco_escolhido?: number | null;
  justificativa?: string | null;
}

export interface Comunicado {
  id: string;
  passeio_id: string;
  chave: string; // "oficial", "prazo-3", ...
  titulo: string;
  publico: PublicoDisparo;
  data_prevista: string | null;
  texto: string; // texto para a agenda digital
  status: StatusComunicado;
  ordem: number;
  aprovado_por: string | null;
  aprovado_em: string | null;
  enviado_por: string | null;
  enviado_em: string | null;
}

export interface AuditLog {
  id: string;
  tabela: string;
  registro_id: string | null;
  acao: string;
  usuario_id: string | null;
  antes: unknown;
  depois: unknown;
  em: string;
}

/** Professor com acesso só à consulta dos eventos das suas turmas. */
export interface ProfessorTurma {
  user_id: string;
  turma_id: string;
}

export interface Configuracao {
  chave: string;
  valor: unknown;
}

export interface Tabelas {
  profiles: Profile;
  user_roles: UserRole;
  turmas: Turma;
  alunos: Aluno;
  passeios: Passeio;
  passeio_turmas: PasseioTurma;
  participacoes: Participacao;
  cobrancas: Cobranca;
  custos_passeio: CustoPasseio;
  parametros_precificacao: ParametrosPrecificacao;
  comunicados: Comunicado;
  audit_log: AuditLog;
  configuracoes: Configuracao;
  professor_turmas: ProfessorTurma;
  historico: Historico;
  planos: Plano;
}

export type NomeTabela = keyof Tabelas;
