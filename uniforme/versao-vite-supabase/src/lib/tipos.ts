// Linhas das tabelas (espelham supabase/migrations). Datas: yyyy-mm-dd (date) ou ISO (timestamptz).
export type Papel = "vendedor" | "direcao";
export type FormatoRecibo = "a4" | "80mm" | "58mm";
export type Grade = "g1" | "g2" | "g3" | "g4" | "un";
export type Canal = "Secretaria" | "Ligação" | "WhatsApp" | "Layers";
export type Forma = "PIX" | "Dinheiro" | "Cartão de débito" | "Cartão de crédito" | "Boleto" | "Agenda digital" | "Transferência";
export type TipoItem = "pronta" | "encomenda";
export type StatusItem = "entregue" | "aguardando" | "separado" | "cancelado";
export type StatusPedido = "rascunho" | "enviado" | "cancelado";
export type StatusPedidoDerivado = "rascunho" | "enviado" | "parcial" | "recebido" | "encerrado" | "cancelado";

interface Carimbo {
  criado_por?: string | null;
  criado_em?: string | null;
  atualizado_por?: string | null;
  atualizado_em?: string | null;
}

export interface Profile { id: string; nome: string; email: string; ativo: boolean; created_at?: string }
export interface UserRole { id: string; user_id: string; role: Papel }

export interface Config extends Carimbo {
  id: 1;
  escola_nome: string;
  escola_cnpj: string;
  escola_endereco: string;
  escola_telefone: string;
  escola_email: string;
  estoque_minimo_padrao: number;
  prazo_encomenda_dias: number;
  alerta_retirada_dias: number;
  cobertura_dias: number;
  rodape_recibo: string;
  formato_recibo: FormatoRecibo;
  cupom_duas_vias: boolean;
}

export interface Aluno extends Carimbo {
  id: string; nome: string; serie: string; turma: string; matricula: string | null;
  responsavel: string; telefone: string; email: string; ativo: boolean;
}

export interface Fornecedor extends Carimbo {
  id: string; nome: string; contato: string; email: string; telefone: string;
  prazo_medio_dias: number; obs: string; ativo: boolean;
}

export interface Produto extends Carimbo {
  id: string; nome: string; categoria: string; fornecedor_id: string | null; estoque_minimo: number | null; ativo: boolean;
}

export interface ProdutoPreco extends Carimbo {
  id: string; produto_id: string; grade: Grade; preco_venda: number;
}

/** Componente do custo (confecção, bordado…) por grade. fornecedor_id nulo = fornecedor do produto. */
export interface ProdutoCusto extends Carimbo {
  id: string; produto_id: string; componente: string; fornecedor_id: string | null; grade: Grade; valor: number;
}

export type TipoDesconto = "valor" | "percentual";

export interface Venda extends Carimbo {
  id: string; numero: number; data: string; aluno_id: string | null;
  aluno_nome: string; aluno_serie: string; aluno_turma: string; aluno_responsavel: string; aluno_telefone: string;
  canal: Canal; vendedor_id: string | null; desconto: number; desconto_tipo: TipoDesconto; desconto_percentual: number | null; obs: string; cancelada: boolean; motivo_cancelamento: string | null;
}

export interface VendaItem extends Carimbo {
  id: string; venda_id: string; produto_id: string; nome: string; tamanho: string; qtd: number;
  preco_unit: number; custo: number | null; tipo: TipoItem; status: StatusItem;
  separado_em: string | null; entregue_em: string | null;
}

export interface VendaPagamento extends Carimbo {
  id: string; venda_id: string; data: string; forma: Forma; parcelas: number; valor: number;
}

export interface Pedido extends Carimbo {
  id: string; numero: number; fornecedor_id: string; data_envio: string | null; previsao_entrega: string | null;
  status: StatusPedido; saldo_encerrado: boolean; obs: string;
}

export interface PedidoItem extends Carimbo {
  id: string; pedido_id: string; produto_id: string; tamanho: string; qtd: number; custo_unit: number | null;
}

export interface Entrega extends Carimbo {
  id: string; pedido_id: string; data: string; nota_fiscal: string; registrado_por: string | null;
}

export interface EntregaItem extends Carimbo { id: string; entrega_id: string; pedido_item_id: string; qtd: number }

export interface Ajuste extends Carimbo { id: string; data: string; motivo: string; obs: string }
export interface AjusteItem extends Carimbo { id: string; ajuste_id: string; produto_id: string; tamanho: string; delta: number }

export interface Lancamento extends Carimbo {
  id: string; tipo: "fornecedor" | "despesa"; fornecedor_id: string | null; pedido_fornecedor_id: string | null;
  descricao: string; categoria: string; valor: number; competencia: string; vencimento: string | null;
  pago: boolean; data_pagamento: string | null; forma: Forma | null;
}

export interface Evento {
  id: number; entidade: string; registro_id: string; ref_id: string | null; acao: "insert" | "update" | "delete";
  usuario_id: string | null; em: string; mudancas: Record<string, unknown> | null;
}

export interface Tabelas {
  profiles: Profile;
  user_roles: UserRole;
  config: Config;
  alunos: Aluno;
  fornecedores: Fornecedor;
  produtos: Produto;
  produto_precos: ProdutoPreco;
  produto_custos: ProdutoCusto;
  vendas: Venda;
  venda_itens: VendaItem;
  venda_pagamentos: VendaPagamento;
  pedidos_fornecedor: Pedido;
  pedido_fornecedor_itens: PedidoItem;
  entregas_fornecedor: Entrega;
  entrega_fornecedor_itens: EntregaItem;
  ajustes_estoque: Ajuste;
  ajuste_estoque_itens: AjusteItem;
  lancamentos_financeiros: Lancamento;
  eventos: Evento;
}
export type NomeTabela = keyof Tabelas;
