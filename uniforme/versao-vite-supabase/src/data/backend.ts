import type { AjusteItem, NomeTabela, Papel, Pedido, PedidoItem, Profile, Tabelas, Venda, VendaItem, VendaPagamento } from "@/lib/tipos";

/** Filtro de igualdade por coluna; array = "in". */
export type Filtro = Record<string, string | number | boolean | null | (string | number)[]>;

export interface Usuario {
  profile: Profile;
  papeis: Papel[];
}

export interface Backend {
  modo: "supabase" | "demo";
  select<K extends NomeTabela>(tabela: K, filtro?: Filtro): Promise<Tabelas[K][]>;
  insert<K extends NomeTabela>(tabela: K, linhas: Partial<Tabelas[K]>[]): Promise<Tabelas[K][]>;
  update<K extends NomeTabela>(tabela: K, filtro: Filtro, patch: Partial<Tabelas[K]>): Promise<Tabelas[K][]>;
  upsert<K extends NomeTabela>(tabela: K, linhas: Partial<Tabelas[K]>[], onConflict: string): Promise<Tabelas[K][]>;
  remove<K extends NomeTabela>(tabela: K, filtro: Filtro): Promise<void>;

  /** Cria (sem id existente) ou edita a venda inteira. Itens e pagamentos ausentes são removidos. */
  salvarVenda(venda: Partial<Venda>, itens: Partial<VendaItem>[], pagamentos: Partial<VendaPagamento>[]): Promise<Venda>;
  /** Cria ou edita o pedido ao fornecedor com os itens. */
  salvarPedido(pedido: Partial<Pedido>, itens: Partial<PedidoItem>[]): Promise<Pedido>;
  /** Registra a chegada (parcial ou total). Retorna os itens de venda separados automaticamente. */
  registrarEntrega(pedidoId: string, data: string, notaFiscal: string, itens: { pedido_item_id: string; qtd: number }[]): Promise<string[]>;
  /** Ajuste de estoque. Entradas separam encomendas; retorna os itens separados. */
  registrarAjuste(data: string, motivo: string, obs: string, itens: Pick<AjusteItem, "produto_id" | "tamanho" | "delta">[]): Promise<string[]>;
  /** Separa por ordem de compra as encomendas que o estoque livre cobre. */
  alocarEncomendas(): Promise<string[]>;

  usuarioAtual(): Promise<Usuario | null>;
  entrar(email: string, senha: string): Promise<void>;
  cadastrar(email: string, senha: string, nome: string): Promise<void>;
  recuperarSenha(email: string): Promise<void>;
  definirSenha(senha: string): Promise<void>;
  sair(): Promise<void>;
  aoMudarSessao(cb: () => void): () => void;

  convidarUsuario(email: string, nome: string, papel: Papel): Promise<string | null>;
  definirPapeis(userId: string, papeis: Papel[]): Promise<void>;
  ativarUsuario(userId: string, ativo: boolean): Promise<void>;

  /** Só modo demo. */
  trocarUsuarioDemo?(userId: string): void;
  resetarDemo?(): void;
}
