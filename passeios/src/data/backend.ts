import type { NomeTabela, Papel, Profile, Tabelas } from "@/lib/types";

/** Filtro de igualdade por coluna; array = "in". */
export type Filtro = Record<string, string | number | boolean | null | (string | number)[]>;

export interface Usuario {
  profile: Profile;
  papeis: Papel[];
}

export type TarefaIA =
  | "comunicado_oficial"
  | "lembrete"
  | "justificativa_preco"
  | "insights_coordenacao"
  | "insights_financeiro"
  | "insights_direcao";

export interface Backend {
  modo: "api" | "supabase" | "demo";
  select<K extends NomeTabela>(tabela: K, filtro?: Filtro): Promise<Tabelas[K][]>;
  insert<K extends NomeTabela>(tabela: K, linhas: Partial<Tabelas[K]>[]): Promise<Tabelas[K][]>;
  update<K extends NomeTabela>(tabela: K, filtro: Filtro, patch: Partial<Tabelas[K]>): Promise<Tabelas[K][]>;
  upsert<K extends NomeTabela>(tabela: K, linhas: Partial<Tabelas[K]>[], onConflict: string): Promise<Tabelas[K][]>;
  remove<K extends NomeTabela>(tabela: K, filtro: Filtro): Promise<void>;

  gerarParticipacoes(passeioId: string): Promise<number>;
  statusPagamento(passeioId: string): Promise<{ participacao_id: string; pago: boolean }[]>;
  marcarComunicadoEnviado(id: string): Promise<void>;
  dispensarComunicado(id: string): Promise<void>;

  /** Texto da IA; null quando indisponível (o app usa os textos-padrão). */
  ia(tarefa: TarefaIA, contexto: unknown): Promise<string | null>;

  usuarioAtual(): Promise<Usuario | null>;
  entrar(email: string, senha: string): Promise<void>;
  cadastrar(email: string, senha: string, nome: string): Promise<void>;
  /** Envia e-mail com link para criar nova senha. */
  recuperarSenha(email: string): Promise<void>;
  /** Define a senha do usuário logado (convite ou recuperação). */
  definirSenha(senha: string): Promise<void>;
  sair(): Promise<void>;
  aoMudarSessao(cb: () => void): () => void;

  /** Retorna o id do novo usuário (para vincular turmas do professor). */
  convidarUsuario(email: string, nome: string, papel: Papel): Promise<string | null>;
  definirPapeis(userId: string, papeis: Papel[]): Promise<void>;
  ativarUsuario(userId: string, ativo: boolean): Promise<void>;
  /** Apaga a conta da pessoa (login e permissões). */
  excluirUsuario?(userId: string): Promise<void>;

  /** Só API: link do último convite (para copiar se o e-mail não chegar). */
  ultimoConvite?(): string | null;
  /** Só API: migração única dos dados exportados do Supabase. */
  importar?(dados: unknown): Promise<Record<string, number>>;

  /** Só modo demo: troca de usuário sem senha. */
  trocarUsuarioDemo?(userId: string): void;
  resetarDemo?(): void;
}
