// Modo demonstração: banco em memória (persistido no localStorage) que imita as regras do Supabase —
// RLS por papel, numeração sequencial, carimbos, eventos e as operações atômicas (RPC).
// A fonte da verdade das regras continua sendo supabase/migrations; mantenha os dois alinhados.
import type { Backend, Filtro, Usuario } from "./backend";
import type { NomeTabela, Papel, Tabelas, VendaItem } from "@/lib/tipos";
import { DEMO_USUARIOS, gerarDemo, type Banco } from "./seed";
import { calcEstoque, montarBase, simularAlocacao } from "@/lib/dominio";
import { hoje } from "@/lib/format";
import { uid } from "@/lib/utils";

const CHAVE = "novameta-uniformes-demo-v2";
const CHAVE_USUARIO = "novameta-uniformes-demo-usuario";

const PAIS: Partial<Record<NomeTabela, { filho: NomeTabela; fk: string }[]>> = {
  vendas: [{ filho: "venda_itens", fk: "venda_id" }, { filho: "venda_pagamentos", fk: "venda_id" }],
  pedidos_fornecedor: [{ filho: "entregas_fornecedor", fk: "pedido_id" }, { filho: "pedido_fornecedor_itens", fk: "pedido_id" }],
  entregas_fornecedor: [{ filho: "entrega_fornecedor_itens", fk: "entrega_id" }],
  ajustes_estoque: [{ filho: "ajuste_estoque_itens", fk: "ajuste_id" }],
  produtos: [{ filho: "produto_precos", fk: "produto_id" }, { filho: "produto_custos", fk: "produto_id" }],
};
const COM_CARIMBO = new Set<NomeTabela>([
  "config", "alunos", "fornecedores", "produtos", "produto_precos", "produto_custos", "vendas", "venda_itens", "venda_pagamentos",
  "pedidos_fornecedor", "pedido_fornecedor_itens", "entregas_fornecedor", "entrega_fornecedor_itens",
  "ajustes_estoque", "ajuste_estoque_itens", "lancamentos_financeiros",
]);

function casa(linha: Record<string, unknown>, filtro?: Filtro): boolean {
  if (!filtro) return true;
  return Object.entries(filtro).every(([k, v]) => (Array.isArray(v) ? v.includes(linha[k] as never) : linha[k] === v));
}
const clonar = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

export function criarLocalBackend(): Backend {
  let banco: Banco;
  try {
    const salvo = localStorage.getItem(CHAVE);
    banco = salvo ? JSON.parse(salvo) : gerarDemo();
  } catch {
    banco = gerarDemo();
  }
  let usuarioId: string | null = null;
  try {
    usuarioId = localStorage.getItem(CHAVE_USUARIO);
  } catch { /* sem storage */ }
  const ouvintes = new Set<() => void>();

  const salvar = () => {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(banco));
    } catch { /* cheio ou bloqueado: segue em memória */ }
  };

  const papeis = (): Papel[] => {
    if (!usuarioId) return [];
    if (!banco.profiles.find((p) => p.id === usuarioId)?.ativo) return [];
    return banco.user_roles.filter((r) => r.user_id === usuarioId).map((r) => r.role);
  };
  const dir = () => papeis().includes("direcao");
  const staff = () => papeis().length > 0;
  const negar = (msg = "Seu acesso não permite esta ação."): never => {
    throw new Error(msg);
  };

  // ---------- RLS ----------
  function visivel<K extends NomeTabela>(t: K, l: Tabelas[K]): boolean {
    if (t === "profiles") return staff() || (l as Tabelas["profiles"]).id === usuarioId;
    if (!staff()) return false;
    switch (t) {
      case "lancamentos_financeiros": return dir();
      case "user_roles": return dir() || (l as Tabelas["user_roles"]).user_id === usuarioId;
      case "eventos": return dir() || !["lancamentos_financeiros", "user_roles"].includes((l as Tabelas["eventos"]).entidade);
      default: return true;
    }
  }
  function podeEscrever(t: NomeTabela, op: "insert" | "update" | "delete", antes?: any): boolean {
    switch (t) {
      case "profiles": return dir() || (op === "update" && antes?.id === usuarioId);
      case "user_roles": case "config": case "fornecedores": case "produtos": case "produto_precos": case "produto_custos": case "lancamentos_financeiros":
        return dir();
      case "alunos": case "vendas": return op === "delete" ? dir() : staff();
      case "ajustes_estoque": case "ajuste_estoque_itens": return op === "delete" ? dir() : op === "insert" && staff();
      case "eventos": return false;
      case "pedidos_fornecedor": case "pedido_fornecedor_itens": case "entregas_fornecedor": case "entrega_fornecedor_itens":
        return dir();
      default: return staff();
    }
  }

  // ---------- Triggers ----------
  const pegaEvento = (t: NomeTabela, acao: "insert" | "update" | "delete", antes: any, depois: any) => {
    if (!COM_CARIMBO.has(t) && t !== "profiles" && t !== "user_roles") return;
    const r = depois ?? antes;
    let mud: Record<string, unknown> | null;
    if (acao === "update") {
      mud = {};
      for (const k of Object.keys(depois)) {
        if (k === "atualizado_em" || k === "atualizado_por") continue;
        if (JSON.stringify(antes[k] ?? null) !== JSON.stringify(depois[k] ?? null)) mud[k] = [antes[k] ?? null, depois[k] ?? null];
      }
      if (!Object.keys(mud).length) return;
    } else {
      const { criado_por: _a, criado_em: _b, atualizado_por: _c, atualizado_em: _d, ...resto } = r;
      mud = resto;
    }
    banco.eventos.push({
      id: (banco.eventos.at(-1)?.id ?? 0) + 1, entidade: t, registro_id: String(r.id ?? ""),
      ref_id: r.venda_id ?? r.pedido_id ?? r.ajuste_id ?? r.user_id ?? r.id ?? null,
      acao, usuario_id: usuarioId, em: new Date().toISOString(), mudancas: mud,
    });
    if (banco.eventos.length > 4000) banco.eventos.splice(0, banco.eventos.length - 4000);
  };

  function antesGravar(t: NomeTabela, op: "insert" | "update", novo: any, antigo: any) {
    const agora = new Date().toISOString();
    if (COM_CARIMBO.has(t)) {
      if (op === "insert") {
        novo.criado_por ??= usuarioId;
        novo.criado_em ??= agora;
      } else {
        novo.criado_por = antigo.criado_por ?? null;
        novo.criado_em = antigo.criado_em ?? null;
      }
      novo.atualizado_por = usuarioId;
      novo.atualizado_em = agora;
    }
    if (t === "venda_itens") {
      const it = novo as VendaItem;
      if (it.tipo === "pronta" && !["entregue", "cancelado"].includes(it.status)) negar("Item de pronta entrega só pode estar entregue ou cancelado.");
      if (it.status === "aguardando") it.separado_em = null;
      else if (it.status === "separado" || (it.status === "entregue" && it.tipo === "encomenda")) it.separado_em ??= agora;
      if (it.status === "entregue") it.entregue_em ??= agora;
      else it.entregue_em = null;
    }
    if (t === "profiles" && op === "update" && novo.ativo !== antigo.ativo && !dir()) negar("Só a Direção ativa ou desativa usuários.");
  }

  const defaults: Partial<Record<NomeTabela, () => Record<string, unknown>>> = {
    alunos: () => ({ serie: "", turma: "", matricula: null, responsavel: "", telefone: "", email: "", ativo: true }),
    fornecedores: () => ({ contato: "", email: "", telefone: "", prazo_medio_dias: 20, obs: "", ativo: true }),
    produtos: () => ({ categoria: "", fornecedor_id: null, estoque_minimo: null, ativo: true }),
    produto_custos: () => ({ fornecedor_id: null }),
    venda_itens: () => ({ custo: null, separado_em: null, entregue_em: null }),
    venda_pagamentos: () => ({ data: hoje(), parcelas: 1 }),
    pedido_fornecedor_itens: () => ({ custo_unit: null }),
    entregas_fornecedor: () => ({ data: hoje(), nota_fiscal: "", registrado_por: usuarioId }),
    ajustes_estoque: () => ({ data: hoje(), obs: "" }),
    lancamentos_financeiros: () => ({ fornecedor_id: null, pedido_fornecedor_id: null, descricao: "", categoria: "", vencimento: null, pago: false, data_pagamento: null, forma: null }),
  };

  function unicidade(t: NomeTabela, novo: any, ignorar?: any) {
    const tab = banco[t] as any[];
    const outro = (f: (l: any) => boolean) => tab.some((l) => l !== ignorar && f(l));
    if (outro((l) => l.id === novo.id)) throw new Error(`Registro duplicado em ${t}.`);
    if (t === "alunos" && novo.matricula && outro((l) => l.matricula === novo.matricula)) throw new Error(`Matrícula ${novo.matricula} já cadastrada.`);
    if ((t === "produtos" || t === "fornecedores") && outro((l) => l.nome.trim().toLowerCase() === String(novo.nome).trim().toLowerCase())) throw new Error(`Já existe "${novo.nome}".`);
    if (t === "produto_precos" && outro((l) => l.produto_id === novo.produto_id && l.grade === novo.grade)) throw new Error("Grade repetida no produto.");
    if (t === "produto_custos" && outro((l) => l.produto_id === novo.produto_id && l.componente === novo.componente && l.grade === novo.grade)) throw new Error("Componente de custo repetido na mesma grade.");
    if (t === "produto_custos" && outro((l) => l.produto_id === novo.produto_id && l.componente === novo.componente && l.grade === novo.grade)) throw new Error("Componente de custo repetido na mesma grade.");
    if (t === "user_roles" && outro((l) => l.user_id === novo.user_id && l.role === novo.role)) throw new Error("Papel repetido.");
  }

  function inserirUm<K extends NomeTabela>(t: K, linha: Partial<Tabelas[K]>): Tabelas[K] {
    const novo: any = { ...(defaults[t]?.() ?? {}), ...linha };
    novo.id ||= uid();
    if (!podeEscrever(t, "insert", novo)) negar();
    unicidade(t, novo);
    antesGravar(t, "insert", novo, undefined);
    (banco[t] as any[]).push(novo);
    pegaEvento(t, "insert", null, novo);
    return novo;
  }
  function atualizarUm<K extends NomeTabela>(t: K, atual: Tabelas[K], patch: Partial<Tabelas[K]>): Tabelas[K] | null {
    if (!visivel(t, atual) || !podeEscrever(t, "update", atual)) return null; // RLS: some silenciosamente
    const novo: any = { ...atual, ...patch, id: (atual as any).id };
    unicidade(t, novo, atual);
    antesGravar(t, "update", novo, atual);
    const tab = banco[t] as any[];
    tab[tab.indexOf(atual)] = novo;
    pegaEvento(t, "update", atual, novo);
    return novo;
  }
  function removerUm(t: NomeTabela, alvo: any) {
    for (const { filho, fk } of PAIS[t] ?? []) {
      for (const f of (banco[filho] as any[]).filter((x) => x[fk] === alvo.id)) removerUm(filho, f);
    }
    if (t === "pedido_fornecedor_itens" && banco.entrega_fornecedor_itens.some((e) => e.pedido_item_id === alvo.id)) {
      negar("Item com peças recebidas não pode sair do pedido.");
    }
    const tab = banco[t] as any[];
    tab.splice(tab.indexOf(alvo), 1);
    pegaEvento(t, "delete", alvo, null);
  }

  /** Executa com rollback se algo falhar (transação). */
  function transacao<T>(fn: () => T): T {
    const snapshot = JSON.stringify(banco);
    try {
      const r = fn();
      salvar();
      return r;
    } catch (e) {
      banco = JSON.parse(snapshot);
      throw e;
    }
  }

  function alocar(): string[] {
    if (!staff()) negar();
    const base = montarBase(banco);
    const lista = simularAlocacao(base, calcEstoque(base));
    for (const { it } of lista) {
      const atual = banco.venda_itens.find((x) => x.id === it.id)!;
      atualizarUm("venda_itens", atual, { status: "separado" });
    }
    return lista.map((x) => x.it.id);
  }

  const proximo = (t: "vendas" | "pedidos_fornecedor") => Math.max(0, ...(banco[t] as { numero: number }[]).map((x) => x.numero)) + 1;

  /** Grava filhos: atualiza os que vieram com id existente, cria os novos e remove os ausentes. */
  function sincronizarFilhos<K extends NomeTabela>(t: K, fk: string, paiId: string, linhas: any[], campos: string[]) {
    const ids = new Set(linhas.map((l) => l.id).filter(Boolean));
    for (const velho of (banco[t] as any[]).filter((x) => x[fk] === paiId && !ids.has(x.id))) removerUm(t, velho);
    for (const l of linhas) {
      const atual = l.id ? (banco[t] as any[]).find((x) => x.id === l.id && x[fk] === paiId) : null;
      const dados = Object.fromEntries(campos.filter((c) => c in l).map((c) => [c, l[c]]));
      if (atual) atualizarUm(t, atual, dados as any);
      else inserirUm(t, { ...dados, id: l.id || uid(), [fk]: paiId } as any);
    }
  }

  const emitir = () => ouvintes.forEach((cb) => cb());

  const backend: Backend = {
    modo: "demo",

    async select(t, filtro) {
      return clonar((banco[t] as any[]).filter((l) => casa(l, filtro) && visivel(t, l)));
    },
    async insert(t, linhas) {
      return clonar(transacao(() => linhas.map((l) => inserirUm(t, l))));
    },
    async update(t, filtro, patch) {
      return clonar(transacao(() => (banco[t] as any[]).filter((l) => casa(l, filtro)).map((a) => atualizarUm(t, a, patch)).filter((x): x is Tabelas[typeof t] => !!x)));
    },
    async upsert(t, linhas, onConflict) {
      const cols = onConflict.split(",").map((s) => s.trim());
      return clonar(transacao(() => linhas.map((l: any) => {
        const atual = (banco[t] as any[]).find((x) => cols.every((c) => x[c] === l[c]));
        return atual ? atualizarUm(t, atual, l) ?? atual : inserirUm(t, l);
      })));
    },
    async remove(t, filtro) {
      transacao(() => {
        for (const a of (banco[t] as any[]).filter((l) => casa(l, filtro) && visivel(t, l) && podeEscrever(t, "delete", l))) removerUm(t, a);
      });
    },

    async salvarVenda(venda, itens, pagamentos) {
      if (!staff()) negar();
      return clonar(transacao(() => {
        let v = venda.id ? banco.vendas.find((x) => x.id === venda.id) : undefined;
        if (v) {
          const { id: _i, numero: _n, criado_por: _c, criado_em: _e, vendedor_id: _vd, ...resto } = venda;
          v = atualizarUm("vendas", v, resto) ?? v;
        } else {
          v = inserirUm("vendas", {
            numero: proximo("vendas"), data: new Date().toISOString(), vendedor_id: usuarioId, canal: "Secretaria", desconto: 0, desconto_tipo: "valor", desconto_percentual: null, obs: "",
            cancelada: false, motivo_cancelamento: null, aluno_id: null, aluno_nome: "", aluno_serie: "", aluno_turma: "", aluno_responsavel: "", aluno_telefone: "",
            ...Object.fromEntries(Object.entries(venda).filter(([, x]) => x != null)), id: venda.id || uid(),
          });
        }
        sincronizarFilhos("venda_itens", "venda_id", v.id, itens, ["produto_id", "nome", "tamanho", "qtd", "preco_unit", "custo", "tipo", "status", "separado_em", "entregue_em"]);
        sincronizarFilhos("venda_pagamentos", "venda_id", v.id, pagamentos.map((p) => ({ ...p, data: p.data || hoje(), parcelas: p.parcelas || 1 })), ["data", "forma", "parcelas", "valor"]);
        return v;
      }));
    },
    async salvarPedido(pedido, itens) {
      if (!dir()) negar("Somente a direção faz compras e registra chegada de pedidos.");
      return clonar(transacao(() => {
        let p = pedido.id ? banco.pedidos_fornecedor.find((x) => x.id === pedido.id) : undefined;
        if (p) {
          for (const it of banco.pedido_fornecedor_itens.filter((x) => x.pedido_id === p!.id)) {
            const rec = banco.entrega_fornecedor_itens.filter((e) => e.pedido_item_id === it.id).reduce((s, e) => s + e.qtd, 0);
            const n = itens.find((x) => x.id === it.id);
            if (rec > 0 && (!n || (n.qtd ?? 0) < rec)) {
              const nome = banco.produtos.find((x) => x.id === it.produto_id)?.nome ?? "Item";
              negar(`${nome} tam. ${it.tamanho} já teve ${rec} peça(s) recebida(s); a quantidade não pode ser menor.`);
            }
          }
          const { id: _i, numero: _n, criado_por: _c, criado_em: _e, ...resto } = pedido;
          p = atualizarUm("pedidos_fornecedor", p, resto) ?? p;
        } else {
          p = inserirUm("pedidos_fornecedor", {
            numero: proximo("pedidos_fornecedor"), status: "rascunho", saldo_encerrado: false, obs: "", data_envio: null, previsao_entrega: null,
            ...Object.fromEntries(Object.entries(pedido).filter(([, x]) => x != null)), id: pedido.id || uid(),
          });
        }
        sincronizarFilhos("pedido_fornecedor_itens", "pedido_id", p.id, itens, ["produto_id", "tamanho", "qtd", "custo_unit"]);
        return p;
      }));
    },
    async registrarEntrega(pedidoId, dia, notaFiscal, itens) {
      if (!dir()) negar("Somente a direção faz compras e registra chegada de pedidos.");
      return transacao(() => {
        const validos = itens.filter((i) => i.qtd > 0 && banco.pedido_fornecedor_itens.some((x) => x.id === i.pedido_item_id && x.pedido_id === pedidoId));
        if (!validos.length) negar("Informe quantas peças chegaram em pelo menos um item.");
        const e = inserirUm("entregas_fornecedor", { pedido_id: pedidoId, data: dia || hoje(), nota_fiscal: notaFiscal || "" });
        for (const i of validos) inserirUm("entrega_fornecedor_itens", { entrega_id: e.id, pedido_item_id: i.pedido_item_id, qtd: i.qtd });
        return alocar();
      });
    },
    async registrarAjuste(dia, motivo, obs, itens) {
      if (!staff()) negar();
      if (motivo === "Contagem de inventário" && !dir()) negar("Somente a direção faz a contagem de estoque.");
      return transacao(() => {
        const validos = itens.filter((i) => i.delta);
        if (!validos.length) negar("Nenhuma diferença para gravar.");
        const a = inserirUm("ajustes_estoque", { data: dia || hoje(), motivo, obs: obs || "" });
        for (const i of validos) inserirUm("ajuste_estoque_itens", { ajuste_id: a.id, produto_id: i.produto_id, tamanho: i.tamanho, delta: i.delta });
        return validos.some((i) => i.delta > 0) ? alocar() : [];
      });
    },
    async alocarEncomendas() {
      return transacao(alocar);
    },

    async usuarioAtual(): Promise<Usuario | null> {
      if (!usuarioId) return null;
      const profile = banco.profiles.find((p) => p.id === usuarioId);
      if (!profile) return null;
      return { profile: clonar(profile), papeis: papeis() };
    },
    async entrar(email) {
      const p = banco.profiles.find((x) => x.email.toLowerCase() === email.toLowerCase().trim());
      if (!p) throw new Error("Usuário não encontrado no modo demonstração.");
      if (!p.ativo) throw new Error("Usuário desativado.");
      backend.trocarUsuarioDemo!(p.id);
    },
    async cadastrar() {
      throw new Error("No modo demonstração use os usuários de exemplo.");
    },
    async recuperarSenha() {
      throw new Error("No modo demonstração não há senha.");
    },
    async definirSenha() { /* modo demo: sem senha */ },
    async sair() {
      usuarioId = null;
      try { localStorage.removeItem(CHAVE_USUARIO); } catch { /* */ }
      emitir();
    },
    aoMudarSessao(cb) {
      ouvintes.add(cb);
      return () => ouvintes.delete(cb);
    },

    async convidarUsuario(email, nome, papel) {
      if (!dir()) negar("Somente a Direção gerencia usuários.");
      if (banco.profiles.some((p) => p.email.toLowerCase() === email.toLowerCase())) throw new Error("E-mail já cadastrado.");
      return transacao(() => {
        const id = uid();
        banco.profiles.push({ id, nome, email, ativo: true, created_at: new Date().toISOString() });
        pegaEvento("profiles", "insert", null, { id, nome, email });
        inserirUm("user_roles", { user_id: id, role: papel });
        return id;
      });
    },
    async definirPapeis(userId, novos) {
      if (!dir()) negar("Somente a Direção gerencia usuários.");
      if (userId === usuarioId && !novos.includes("direcao")) negar("Você não pode remover o próprio papel de Direção.");
      transacao(() => {
        for (const r of banco.user_roles.filter((x) => x.user_id === userId && !novos.includes(x.role))) removerUm("user_roles", r);
        for (const role of novos) if (!banco.user_roles.some((x) => x.user_id === userId && x.role === role)) inserirUm("user_roles", { user_id: userId, role });
      });
    },
    async ativarUsuario(userId, ativo) {
      if (userId === usuarioId && !ativo) negar("Você não pode desativar a si mesmo.");
      await backend.update("profiles", { id: userId }, { ativo });
    },

    trocarUsuarioDemo(id) {
      usuarioId = id;
      try { localStorage.setItem(CHAVE_USUARIO, id); } catch { /* */ }
      emitir();
    },
    resetarDemo() {
      banco = gerarDemo();
      salvar();
      emitir();
    },
  };
  return backend;
}

export { DEMO_USUARIOS };
