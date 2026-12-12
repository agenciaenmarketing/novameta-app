// Regras de negócio puras (portadas do protótipo validado). Nada aqui acessa banco ou tela.
import { GRUPOS, MESES, MESES_L, DIAS, ORDEM_GRUPOS, ORDEM_TAM } from "./constantes";
import type {
  Ajuste, AjusteItem, Aluno, Config, Entrega, EntregaItem, Fornecedor, Grade, Lancamento, Pedido, PedidoItem,
  Produto, ProdutoCusto, ProdutoPreco, Profile, StatusPedidoDerivado, Tabelas, Venda, VendaItem, VendaPagamento,
} from "./tipos";
import { addDias, data, dataLonga, dayKey, diffDias, hoje, moeda, nPedido, pad, parseDay, primeiroNome, r2, tamRotulo } from "./format";

// ============================================================
// Base em memória (tabelas agrupadas)
// ============================================================
export interface ProdutoC extends Produto {
  precos: Partial<Record<Grade, number>>;
  /** Custo total por grade (soma dos componentes). */
  custos: Partial<Record<Grade, number | null>>;
  componentes: ProdutoCusto[];
}
export interface VendaC extends Venda { itens: VendaItem[]; pagamentos: VendaPagamento[] }
export interface PedidoItemC extends PedidoItem { nome: string }
export interface EntregaC extends Entrega { itens: Record<string, number> }
export interface PedidoC extends Pedido { itens: PedidoItemC[]; entregas: EntregaC[] }
export interface AjusteC extends Ajuste { itens: AjusteItem[] }

export interface Base {
  config: Config;
  produtos: ProdutoC[];
  fornecedores: Fornecedor[];
  alunos: Aluno[];
  vendas: VendaC[];
  pedidos: PedidoC[];
  ajustes: AjusteC[];
  financeiro: Lancamento[];
  usuarios: Profile[];
}

export const CONFIG_PADRAO: Config = {
  id: 1, escola_nome: "Colégio Nova Meta", escola_cnpj: "", escola_endereco: "", escola_telefone: "", escola_email: "",
  estoque_minimo_padrao: 3, prazo_encomenda_dias: 15, alerta_retirada_dias: 7, cobertura_dias: 30, rodape_recibo: "", formato_recibo: "a4", cupom_duas_vias: false,
};

type Linhas = { [K in keyof Tabelas]?: Tabelas[K][] };

function agrupar<T>(arr: T[] | undefined, chave: (t: T) => string) {
  const m = new Map<string, T[]>();
  for (const x of arr ?? []) {
    const k = chave(x);
    const l = m.get(k);
    if (l) l.push(x);
    else m.set(k, [x]);
  }
  return m;
}

/** Converte as linhas planas das tabelas na base agrupada usada pelas regras. */
export function montarBase(t: Linhas): Base {
  const precos = agrupar(t.produto_precos, (p) => p.produto_id);
  const comps = agrupar(t.produto_custos, (p) => p.produto_id);
  const produtos: ProdutoC[] = (t.produtos ?? []).map((p) => {
    const ps = precos.get(p.id) ?? [];
    const cs = (comps.get(p.id) ?? []).map((c) => ({ ...c, valor: +c.valor }));
    const custos: Partial<Record<Grade, number | null>> = {};
    for (const c of cs) custos[c.grade] = r2((custos[c.grade] ?? 0) + c.valor);
    return { ...p, precos: Object.fromEntries(ps.map((x) => [x.grade, +x.preco_venda])), custos, componentes: cs };
  });
  const nomeProd = new Map(produtos.map((p) => [p.id, p.nome]));
  const itensV = agrupar(t.venda_itens, (i) => i.venda_id);
  const pagsV = agrupar(t.venda_pagamentos, (i) => i.venda_id);
  const vendas: VendaC[] = (t.vendas ?? []).map((v) => ({
    ...v, desconto: +v.desconto || 0,
    itens: (itensV.get(v.id) ?? []).map((i) => ({ ...i, qtd: +i.qtd, preco_unit: +i.preco_unit })),
    pagamentos: (pagsV.get(v.id) ?? []).map((p) => ({ ...p, valor: +p.valor })),
  }));
  const itensP = agrupar(t.pedido_fornecedor_itens, (i) => i.pedido_id);
  const entP = agrupar(t.entregas_fornecedor, (e) => e.pedido_id);
  const itensE = agrupar(t.entrega_fornecedor_itens, (i) => i.entrega_id);
  const pedidos: PedidoC[] = (t.pedidos_fornecedor ?? []).map((p) => ({
    ...p,
    itens: (itensP.get(p.id) ?? []).map((i) => ({ ...i, qtd: +i.qtd, custo_unit: i.custo_unit == null ? null : +i.custo_unit, nome: nomeProd.get(i.produto_id) ?? "Produto" })),
    entregas: (entP.get(p.id) ?? [])
      .map((e) => ({ ...e, itens: Object.fromEntries((itensE.get(e.id) ?? []).map((x) => [x.pedido_item_id, +x.qtd])) }))
      .sort((a, b) => (a.data + (a.criado_em ?? "")).localeCompare(b.data + (b.criado_em ?? ""))),
  }));
  const itensA = agrupar(t.ajuste_estoque_itens, (i) => i.ajuste_id);
  const ajustes: AjusteC[] = (t.ajustes_estoque ?? []).map((a) => ({ ...a, itens: itensA.get(a.id) ?? [] }));
  return {
    config: { ...CONFIG_PADRAO, ...(t.config?.[0] ?? {}) },
    produtos, vendas, pedidos, ajustes,
    fornecedores: t.fornecedores ?? [],
    alunos: t.alunos ?? [],
    financeiro: (t.lancamentos_financeiros ?? []).map((l) => ({ ...l, valor: +l.valor })),
    usuarios: t.profiles ?? [],
  };
}

// ============================================================
// Produtos e tamanhos
// ============================================================
export const sku = (produtoId: string, tam: string) => produtoId + "|" + tam;
export interface Tamanho { tam: string; grade: Grade; preco: number; custo: number | null }

export function tamanhosDe(p: ProdutoC | undefined | null): Tamanho[] {
  const out: Tamanho[] = [];
  if (!p) return out;
  for (const g of ORDEM_GRUPOS) {
    const pr = p.precos?.[g];
    if (pr != null && +pr > 0) {
      const cu = p.custos?.[g];
      GRUPOS[g].tam.forEach((t) => out.push({ tam: t, grade: g, preco: +pr, custo: cu == null ? null : +cu }));
    }
  }
  return out;
}
export function gradeDe(t: string): Grade | null {
  for (const g of ORDEM_GRUPOS) if (GRUPOS[g].tam.includes(t)) return g;
  return null;
}
export function precoDe(p: ProdutoC | undefined, t: string) {
  const g = gradeDe(t);
  const v = g ? p?.precos?.[g] : null;
  return v == null ? null : +v;
}
export function custoDe(p: ProdutoC | undefined, t: string) {
  const g = gradeDe(t);
  const v = g ? p?.custos?.[g] : null;
  return v == null ? null : +v;
}
/** Custo que entra no pedido a um fornecedor: componentes dele (sem fornecedor = fornecedor do produto). */
export function custoFornecedor(p: ProdutoC | undefined, t: string, fornecedorId: string | null | undefined): number | null {
  const g = gradeDe(t);
  if (!p || !g) return null;
  const cs = p.componentes.filter((c) => c.grade === g && (c.fornecedor_id ?? p.fornecedor_id) === fornecedorId);
  return cs.length ? r2(soma(cs, (c) => c.valor)) : null;
}
/** Nomes dos componentes de custo do produto, na ordem em que aparecem. */
export const componentesDe = (p: ProdutoC) => [...new Set(p.componentes.map((c) => c.componente))];

/** Desconto em R$ a partir do que foi digitado (valor ou %), limitado ao subtotal. */
export function calcDesconto(subtotal: number, tipo: "valor" | "percentual", entrada: number) {
  const e = Math.max(0, +entrada || 0);
  return r2(Math.min(subtotal, tipo === "percentual" ? (subtotal * Math.min(100, e)) / 100 : e));
}
export const rotuloDesconto = (v: Pick<Venda, "desconto_tipo" | "desconto_percentual">) =>
  v.desconto_tipo === "percentual" && v.desconto_percentual ? `Desconto (${String(+v.desconto_percentual).replace(".", ",")}%)` : "Desconto";

export function faixaPreco(p: ProdutoC) {
  const ps = ORDEM_GRUPOS.map((g) => p.precos?.[g]).filter((v): v is number => v != null && +v > 0).map(Number);
  if (!ps.length) return "sem preço";
  const a = Math.min(...ps), b = Math.max(...ps);
  return a === b ? moeda(a) : `${moeda(a)} a ${moeda(b)}`;
}
export const tamIdx = (t: string) => {
  const i = ORDEM_TAM.indexOf(t);
  return i < 0 ? 99 : i;
};
export const porNome = <T extends { nome: string }>(a: T, b: T) => (a.nome || "").localeCompare(b.nome || "", "pt-BR");

// ============================================================
// Vendas
// ============================================================
/** Item que tira peça do estoque livre. */
export const consome = (it: Pick<VendaItem, "status">) => it.status === "entregue" || it.status === "separado";
export const ativos = (v: Pick<VendaC, "itens">) => (v.itens || []).filter((i) => i.status !== "cancelado");
export const subV = (v: Pick<VendaC, "itens">) => r2(soma(ativos(v), (i) => i.qtd * i.preco_unit));
export const totV = (v: Pick<VendaC, "itens" | "desconto">) => r2(Math.max(0, subV(v) - (+v.desconto || 0)));
export const pagoV = (v: Pick<VendaC, "pagamentos">) => r2(soma(v.pagamentos || [], (p) => p.valor));
export const saldoV = (v: Pick<VendaC, "itens" | "desconto" | "pagamentos" | "cancelada">) =>
  v.cancelada ? 0 : r2(Math.max(0, totV(v) - pagoV(v)));

export type Tom = "verde" | "amarelo" | "vermelho" | "azul" | "cinza";
export type Etiqueta = [string, Tom];

export function pagInfo(v: VendaC): Etiqueta {
  if (v.cancelada) return ["Cancelada", "cinza"];
  const t = totV(v), p = pagoV(v);
  if (p >= t - 0.005) return ["Pago", "verde"];
  if (p > 0) return ["Falta " + moeda(t - p), "amarelo"];
  return ["A pagar " + moeda(t), "vermelho"];
}
export function itemInfo(it: VendaItem): Etiqueta {
  if (it.status === "cancelado") return ["Cancelado", "cinza"];
  if (it.status === "aguardando") return ["Aguardando fornecedor", "amarelo"];
  if (it.status === "separado") return ["Pronto p/ retirada", "azul"];
  return [it.tipo === "encomenda" ? "Entregue (encomenda)" : "Entregue", "verde"];
}
export function situacaoVenda(v: VendaC): Etiqueta {
  if (v.cancelada) return ["Cancelada", "cinza"];
  const its = ativos(v);
  if (its.some((i) => i.status === "aguardando")) return ["Encomenda pendente", "amarelo"];
  if (its.some((i) => i.status === "separado")) return ["Pronto p/ retirada", "azul"];
  return ["Concluída", "verde"];
}
export const situacaoItemRecibo = (s: VendaItem["status"]) =>
  s === "aguardando" ? "Encomenda" : s === "separado" ? "Separado" : s === "cancelado" ? "Cancelado" : "Entregue";
export function resumoItens(v: VendaC, max = 3) {
  const its = ativos(v);
  const s = its.slice(0, max).map((i) => `${i.nome} ${tamRotulo(i.tamanho)}${i.qtd > 1 ? " ×" + i.qtd : ""}`).join(", ");
  return its.length > max ? `${s} e mais ${its.length - max}` : s;
}
export const serieTurma = (v: { aluno_serie?: string; aluno_turma?: string }) => [v.aluno_serie, v.aluno_turma].filter(Boolean).join(" · ");

// ============================================================
// Pedidos ao fornecedor
// ============================================================
export const recebidoItem = (po: PedidoC, iid: string) => soma(po.entregas || [], (e) => e.itens?.[iid] || 0);
export function statusPO(po: PedidoC): StatusPedidoDerivado {
  if (po.status === "cancelado") return "cancelado";
  if (po.status === "rascunho") return "rascunho";
  const tot = soma(po.itens || [], (i) => i.qtd);
  const rec = soma(po.itens || [], (i) => Math.min(i.qtd, recebidoItem(po, i.id)));
  if (rec >= tot && tot > 0) return "recebido";
  if (po.saldo_encerrado) return "encerrado";
  if (rec > 0) return "parcial";
  return "enviado";
}
export const poAberto = (po: PedidoC) => ["enviado", "parcial"].includes(statusPO(po));
export const faltaPO = (po: PedidoC) => soma(po.itens || [], (i) => Math.max(0, i.qtd - recebidoItem(po, i.id)));
export const PO_INFO: Record<StatusPedidoDerivado, Etiqueta> = {
  rascunho: ["Rascunho", "cinza"], enviado: ["Enviado", "azul"], parcial: ["Entrega parcial", "amarelo"],
  recebido: ["Recebido", "verde"], encerrado: ["Encerrado com falta", "cinza"], cancelado: ["Cancelado", "cinza"],
};
export const poAtrasado = (po: PedidoC, H = hoje()) => poAberto(po) && !!po.previsao_entrega && H > po.previsao_entrega;

// ============================================================
// Estoque calculado
// ============================================================
export interface Saldo { ent: number; aj: number; sai: number; res: number; agu: number; cam: number; livre: number }
export const ZERO: Saldo = { ent: 0, aj: 0, sai: 0, res: 0, agu: 0, cam: 0, livre: 0 };
export type Estoque = Map<string, Saldo>;

/** livre = entregas + ajustes − itens entregues/separados de vendas não canceladas. */
export function calcEstoque(d: Pick<Base, "pedidos" | "ajustes" | "vendas">): Estoque {
  const m: Estoque = new Map();
  const g = (k: string) => {
    let o = m.get(k);
    if (!o) m.set(k, (o = { ...ZERO }));
    return o;
  };
  for (const po of d.pedidos) {
    const porId = new Map(po.itens.map((i) => [i.id, i]));
    for (const e of po.entregas) for (const [iid, q] of Object.entries(e.itens)) {
      const it = porId.get(iid);
      if (it) g(sku(it.produto_id, it.tamanho)).ent += +q || 0;
    }
    if (poAberto(po)) for (const it of po.itens) {
      const pend = it.qtd - recebidoItem(po, it.id);
      if (pend > 0) g(sku(it.produto_id, it.tamanho)).cam += pend;
    }
  }
  for (const a of d.ajustes) for (const it of a.itens) g(sku(it.produto_id, it.tamanho)).aj += +it.delta || 0;
  for (const v of d.vendas) {
    if (v.cancelada) continue;
    for (const it of v.itens) {
      const o = g(sku(it.produto_id, it.tamanho));
      const q = +it.qtd || 0;
      if (consome(it)) o.sai += q;
      if (it.status === "separado") o.res += q;
      if (it.status === "aguardando") o.agu += q;
    }
  }
  for (const o of m.values()) o.livre = o.ent + o.aj - o.sai;
  return m;
}

export function calcGiro(d: Pick<Base, "vendas">, dias = 30, H = hoje()) {
  const desde = addDias(H, -dias);
  const m = new Map<string, number>();
  for (const v of d.vendas) {
    if (v.cancelada || dayKey(v.data) < desde) continue;
    for (const it of ativos(v)) {
      const k = sku(it.produto_id, it.tamanho);
      m.set(k, (m.get(k) || 0) + (+it.qtd || 0));
    }
  }
  return m;
}
export const minDe = (p: Produto, cfg: Config) => (p.estoque_minimo == null ? +cfg.estoque_minimo_padrao || 0 : +p.estoque_minimo);

export interface LinhaSugestao {
  p: ProdutoC; tam: string; custo: number | null; k: string; livre: number; min: number; agu: number; cam: number; giro: number; alvo: number; sug: number;
}
/** sugerido = encomendas aguardando + estoque-alvo − livre − a caminho; alvo = max(mínimo, giro na cobertura). */
export function recomendacao(d: Pick<Base, "produtos" | "config">, est: Estoque, giro: Map<string, number>) {
  const cfg = d.config;
  const grupos = new Map<string, LinhaSugestao[]>();
  for (const p of d.produtos) {
    if (p.ativo === false) continue;
    for (const t of tamanhosDe(p)) {
      const k = sku(p.id, t.tam);
      const o = est.get(k) || ZERO;
      const min = minDe(p, cfg);
      const gi = giro.get(k) || 0;
      const alvo = Math.max(min, Math.ceil((gi * (+cfg.cobertura_dias || 30)) / 30));
      const sug = Math.max(0, o.agu + alvo - o.livre - o.cam);
      if (sug > 0) {
        const fk = p.fornecedor_id || "_";
        if (!grupos.has(fk)) grupos.set(fk, []);
        grupos.get(fk)!.push({ p, tam: t.tam, custo: t.custo, k, livre: o.livre, min, agu: o.agu, cam: o.cam, giro: gi, alvo, sug });
      }
    }
  }
  const out = [...grupos.entries()].map(([fid, rows]) => ({
    fid, rows: rows.sort((a, b) => a.p.nome.localeCompare(b.p.nome, "pt-BR") || tamIdx(a.tam) - tamIdx(b.tam)),
  }));
  out.sort((a, b) => b.rows.length - a.rows.length);
  return out;
}

/** Encomendas aguardando que o estoque livre cobre, por ordem de compra (FIFO). */
export function simularAlocacao(d: Pick<Base, "vendas">, est: Estoque) {
  const livre = new Map([...est].map(([k, o]) => [k, o.livre]));
  const pend: { v: VendaC; it: VendaItem }[] = [];
  for (const v of d.vendas) {
    if (v.cancelada) continue;
    for (const it of v.itens) if (it.tipo === "encomenda" && it.status === "aguardando") pend.push({ v, it });
  }
  pend.sort((a, b) => (a.v.data || "").localeCompare(b.v.data || "") || a.v.numero - b.v.numero);
  const ok: { v: VendaC; it: VendaItem }[] = [];
  for (const r of pend) {
    const k = sku(r.it.produto_id, r.it.tamanho);
    const l = livre.get(k) || 0;
    if (l >= r.it.qtd) {
      livre.set(k, l - r.it.qtd);
      ok.push(r);
    }
  }
  return ok;
}

// ============================================================
// Prazos
// ============================================================
export interface EncRow { v: VendaC; it: VendaItem; dia: string; dias?: number }
export function calcPrazos(d: Pick<Base, "vendas" | "pedidos" | "config">, desde: string | null = null, H = hoje()) {
  const cfg = d.config;
  const prazo = +cfg.prazo_encomenda_dias || 15, prazoRet = +cfg.alerta_retirada_dias || 7;
  const enc: EncRow[] = [];
  for (const v of d.vendas) {
    if (v.cancelada) continue;
    for (const it of v.itens) if (it.tipo === "encomenda" && it.status !== "cancelado") enc.push({ v, it, dia: dayKey(v.data) });
  }
  const encP = desde ? enc.filter((e) => e.dia >= desde) : enc;
  const chegaram = encP.filter((e) => e.it.separado_em).map((e) => diffDias(e.v.data, e.it.separado_em));
  const entregues = encP.filter((e) => e.it.status === "entregue" && e.it.entregue_em).map((e) => diffDias(e.v.data, e.it.entregue_em));
  const abertas = enc.filter((e) => e.it.status === "aguardando" || e.it.status === "separado").map((e) => ({ ...e, dias: diffDias(e.v.data, H) }));
  const atrasadas = abertas.filter((e) => e.it.status === "aguardando" && e.dias > prazo).sort((a, b) => b.dias - a.dias);
  const paradas = abertas
    .filter((e) => e.it.status === "separado" && diffDias(e.it.separado_em, H) > prazoRet)
    .sort((a, b) => (a.it.separado_em || "").localeCompare(b.it.separado_em || ""));
  const faixas = [
    { l: "até 7 dias", a: 0, b: 7 }, { l: "8 a 15 dias", a: 8, b: 15 }, { l: "16 a 30 dias", a: 16, b: 30 }, { l: "mais de 30", a: 31, b: 1e9 },
  ].map((f) => ({ ...f, n: entregues.filter((x) => x >= f.a && x <= f.b).length }));

  const pos = d.pedidos
    .filter((po) => !["rascunho", "cancelado"].includes(statusPO(po)))
    .filter((po) => !desde || (po.data_envio || dayKey(po.criado_em)) >= desde);
  const poInfo = pos.map((po) => {
    const env = po.data_envio || dayKey(po.criado_em);
    const ents = [...po.entregas].sort((a, b) => (a.data || "").localeCompare(b.data || ""));
    const st = statusPO(po);
    const primeira = ents[0]?.data || null;
    const ultima = ents.length ? ents[ents.length - 1].data : null;
    const completo = st === "recebido" ? ultima : null;
    const noPrazo: boolean | null = completo && po.previsao_entrega
      ? completo <= po.previsao_entrega
      : st === "recebido" && !po.previsao_entrega ? null : po.previsao_entrega && H > po.previsao_entrega ? false : null;
    return {
      po, st, env, noPrazo,
      lead1: primeira ? diffDias(env, primeira) : null,
      leadT: completo ? diffDias(env, completo) : null,
      parcial: ents.length > 1 || st === "parcial" || st === "encerrado",
      atrasado: poAtrasado(po, H),
      diasAtraso: po.previsao_entrega ? diffDias(po.previsao_entrega, H) : 0,
    };
  });
  const porForn = new Map<string, typeof poInfo>();
  for (const x of poInfo) {
    const k = x.po.fornecedor_id || "_";
    if (!porForn.has(k)) porForn.set(k, []);
    porForn.get(k)!.push(x);
  }
  const fornRows = [...porForn.entries()].map(([fid, xs]) => ({
    fid, n: xs.length,
    pecas: soma(xs, (x) => soma(x.po.itens, (i) => i.qtd)),
    lead1: media(xs.filter((x) => x.lead1 !== null).map((x) => x.lead1!)),
    leadT: media(xs.filter((x) => x.leadT !== null).map((x) => x.leadT!)),
    noPrazo: xs.filter((x) => x.noPrazo === true).length,
    avaliados: xs.filter((x) => x.noPrazo !== null).length,
    parciais: xs.filter((x) => x.parcial).length,
    abertos: xs.filter((x) => poAberto(x.po)).length,
    atrasados: xs.filter((x) => x.atrasado).length,
  }));
  return {
    prazo, prazoRet, enc: encP, abertas, atrasadas, paradas, faixas,
    mediaChegar: media(chegaram), mediaEntregar: media(entregues),
    noPrazo: entregues.filter((x) => x <= prazo).length, nEntregues: entregues.length,
    aguardando: abertas.filter((e) => e.it.status === "aguardando"),
    prontas: abertas.filter((e) => e.it.status === "separado"),
    poInfo, fornRows,
    poAtrasados: poInfo.filter((x) => x.atrasado).sort((a, b) => b.diasAtraso - a.diasAtraso),
    leadMedio: media(poInfo.filter((x) => x.leadT !== null).map((x) => x.leadT!)),
    lead1Medio: media(poInfo.filter((x) => x.lead1 !== null).map((x) => x.lead1!)),
    poNoPrazo: poInfo.filter((x) => x.noPrazo === true).length,
    poAvaliados: poInfo.filter((x) => x.noPrazo !== null).length,
  };
}
export type Prazos = ReturnType<typeof calcPrazos>;

/** Tudo que as telas usam, calculado de uma vez. */
export function calcularTudo(d: Base, H = hoje()) {
  const est = calcEstoque(d);
  const giro = calcGiro(d, 30, H);
  const sug = recomendacao(d, est, giro);
  const prz = calcPrazos(d, null, H);
  const prodMap = new Map(d.produtos.map((p) => [p.id, p]));
  const fornMap = new Map(d.fornecedores.map((f) => [f.id, f]));
  const alunoMap = new Map(d.alunos.map((a) => [a.id, a]));
  const userMap = new Map(d.usuarios.map((u) => [u.id, u.nome]));
  let abaixoMin = 0;
  for (const p of d.produtos) {
    if (p.ativo === false) continue;
    const min = minDe(p, d.config);
    for (const t of tamanhosDe(p)) if ((est.get(sku(p.id, t.tam)) || ZERO).livre < min) abaixoMin++;
  }
  const aReceber = r2(soma(d.vendas, (v) => saldoV(v)));
  const contasVencidas = d.financeiro.filter((l) => !l.pago && l.vencimento && l.vencimento < H);
  const podeLiberar = simularAlocacao(d, est);
  const abertosPO = d.pedidos.filter(poAberto);
  return {
    est, giro, sug, prz, prodMap, fornMap, alunoMap, userMap, abaixoMin, aReceber, contasVencidas, podeLiberar, abertosPO,
    sugPecas: soma(sug, (g) => soma(g.rows, (r) => r.sug)),
    sugSkus: soma(sug, (g) => g.rows.length),
  };
}
export type Calc = ReturnType<typeof calcularTudo>;

// ============================================================
// Períodos e agregações (painel, DRE, fluxo)
// ============================================================
export type Gran = "dia" | "mes" | "ano";
export interface Bucket { key: string; label: string; full: string }
export interface Periodo {
  gran: Gran; ini: string; fim: string; label: string; buckets: Bucket[];
  bk: (iso: string) => string; fluxo: { key: string; label: string }[]; fk: (k: string) => string;
}
export function periodo({ gran, ref }: { gran: Gran; ref: string }): Periodo {
  if (gran === "dia") {
    const bs: Bucket[] = [];
    for (let h = 7; h <= 19; h++) bs.push({ key: pad(h), label: h + "h", full: `${data(ref)}, das ${h}h às ${h + 1}h` });
    return {
      gran, ini: ref, fim: ref, label: dataLonga(ref), buckets: bs,
      bk: (iso) => pad(Math.min(19, Math.max(7, new Date(iso).getHours()))),
      fluxo: [{ key: ref, label: data(ref) }], fk: (k) => k,
    };
  }
  if (gran === "mes") {
    const [y, m] = ref.split("-").map(Number);
    const last = new Date(y, m, 0).getDate();
    const bs: Bucket[] = [];
    for (let dd = 1; dd <= last; dd++) {
      const k = `${ref}-${pad(dd)}`;
      bs.push({ key: k, label: String(dd), full: `${DIAS[parseDay(k).getDay()]}, ${data(k)}` });
    }
    return {
      gran, ini: `${ref}-01`, fim: `${ref}-${pad(last)}`, label: `${MESES_L[m - 1]} de ${y}`, buckets: bs,
      bk: (iso) => dayKey(iso), fluxo: bs.map((b) => ({ key: b.key, label: data(b.key) })), fk: (k) => k,
    };
  }
  const bs = MESES.map((mm, i) => ({ key: `${ref}-${pad(i + 1)}`, label: mm, full: `${MESES_L[i]} de ${ref}` }));
  return {
    gran, ini: `${ref}-01-01`, fim: `${ref}-12-31`, label: `ano de ${ref}`, buckets: bs,
    bk: (iso) => dayKey(iso).slice(0, 7), fluxo: bs.map((b) => ({ key: b.key, label: b.full })), fk: (k) => k.slice(0, 7),
  };
}
export function deslocarRef({ gran, ref }: { gran: Gran; ref: string }, n: number) {
  if (gran === "dia") return addDias(ref, n);
  if (gran === "mes") {
    const [y, m] = ref.split("-").map(Number);
    const d = new Date(y, m - 1 + n, 1);
    return d.getFullYear() + "-" + pad(d.getMonth() + 1);
  }
  return String(+ref + n);
}
export const refPadrao = (g: Gran, H = hoje()) => (g === "dia" ? H : g === "mes" ? H.slice(0, 7) : H.slice(0, 4));
export const ROTULO_ANTERIOR: Record<Gran, string> = { dia: "dia anterior", mes: "mês anterior", ano: "ano anterior" };
export const noPeriodo = (k: string | null | undefined, per: Pick<Periodo, "ini" | "fim">) => !!k && k >= per.ini && k <= per.fim;

export interface AgProduto { id: string; nome: string; cat: string; pecas: number; receita: number; tams: Record<string, number> }
export function agVendas(d: Pick<Base, "vendas" | "produtos">, per: Periodo) {
  const cat = new Map(d.produtos.map((p) => [p.id, p.categoria]));
  const o = {
    n: 0, total: 0, bruto: 0, desc: 0, pecas: 0, pronta: 0, enc: 0, pP: 0, pE: 0, ticket: 0,
    buckets: new Map<string, { p: number; e: number; n: number }>(),
    prod: new Map<string, AgProduto>(), vs: [] as VendaC[], cats: new Map<string, number>(),
  };
  for (const v of d.vendas) {
    if (v.cancelada || !noPeriodo(dayKey(v.data), per)) continue;
    const its = ativos(v);
    const sub = soma(its, (i) => i.qtd * i.preco_unit);
    const tot = Math.max(0, sub - (+v.desconto || 0));
    const f = sub > 0 ? tot / sub : 1;
    o.n++; o.total += tot; o.bruto += sub; o.desc += Math.min(sub, +v.desconto || 0); o.vs.push(v);
    const bk = per.bk(v.data);
    let b = o.buckets.get(bk);
    if (!b) o.buckets.set(bk, (b = { p: 0, e: 0, n: 0 }));
    b.n++;
    for (const i of its) {
      const val = i.qtd * i.preco_unit * f;
      o.pecas += i.qtd;
      if (i.tipo === "pronta") { o.pronta += val; o.pP += i.qtd; b.p += val; } else { o.enc += val; o.pE += i.qtd; b.e += val; }
      let pr = o.prod.get(i.produto_id);
      if (!pr) o.prod.set(i.produto_id, (pr = { id: i.produto_id, nome: i.nome, cat: cat.get(i.produto_id) || "", pecas: 0, receita: 0, tams: {} }));
      pr.pecas += i.qtd; pr.receita += val; pr.tams[i.tamanho] = (pr.tams[i.tamanho] || 0) + i.qtd;
      const c = cat.get(i.produto_id) || "Outros";
      o.cats.set(c, (o.cats.get(c) || 0) + val);
    }
  }
  o.ticket = o.n ? o.total / o.n : 0;
  return o;
}
export function agReceb(d: Pick<Base, "vendas">, per: Periodo) {
  const o = { total: 0, formas: new Map<string, number>(), lista: [] as { v: VendaC; p: VendaPagamento }[] };
  for (const v of d.vendas) {
    if (v.cancelada) continue;
    for (const p of v.pagamentos) {
      if (!noPeriodo(dayKey(p.data), per)) continue;
      o.total += +p.valor || 0;
      o.formas.set(p.forma || "Não informado", (o.formas.get(p.forma || "Não informado") || 0) + (+p.valor || 0));
      o.lista.push({ v, p });
    }
  }
  return o;
}
export const competencia = (l: Lancamento) => l.competencia || l.vencimento || l.data_pagamento || dayKey(l.criado_em);
export function calcDRE(d: Pick<Base, "vendas" | "produtos" | "financeiro">, per: Periodo) {
  const A = agVendas(d, per);
  const fin = d.financeiro.filter((l) => noPeriodo(competencia(l), per));
  const compras = soma(fin.filter((l) => l.tipo === "fornecedor"), (l) => l.valor);
  const despesas = soma(fin.filter((l) => l.tipo !== "fornecedor"), (l) => l.valor);
  const liquida = A.bruto - A.desc;
  const resultado = liquida - compras - despesas;
  return { bruto: A.bruto, desc: A.desc, liquida, compras, despesas, resultado, margem: liquida > 0 ? resultado / liquida : null };
}
export function calcFluxo(d: Pick<Base, "vendas" | "financeiro">, per: Periodo) {
  const rows = new Map(per.fluxo.map((b) => [b.key, { key: b.key, label: b.label, ent: 0, sai: 0 }]));
  for (const v of d.vendas) {
    if (v.cancelada) continue;
    for (const p of v.pagamentos) {
      const k = dayKey(p.data);
      if (!noPeriodo(k, per)) continue;
      const r = rows.get(per.fk(k));
      if (r) r.ent += +p.valor || 0;
    }
  }
  for (const l of d.financeiro) {
    if (!l.pago) continue;
    const k = l.data_pagamento;
    if (!noPeriodo(k, per)) continue;
    const r = rows.get(per.fk(k!));
    if (r) r.sai += +l.valor || 0;
  }
  let acc = 0;
  const out = [...rows.values()].map((r) => {
    acc += r.ent - r.sai;
    return { ...r, saldo: r.ent - r.sai, acc };
  });
  return { rows: out, ent: soma(out, (r) => r.ent), sai: soma(out, (r) => r.sai) };
}

// ============================================================
// Textos prontos: WhatsApp e e-mail ao fornecedor
// ============================================================
export function linkWhats(tel: string | null | undefined, msg: string) {
  let d = (tel || "").replace(/\D/g, "");
  if (d.length < 10) return null;
  if (d.length <= 11) d = "55" + d;
  return `https://wa.me/${d}?text=${encodeURIComponent(msg)}`;
}
export function msgChegada(v: VendaC, escola: string, ids?: string[]) {
  const its = v.itens.filter((i) => (ids ? ids.includes(i.id) : i.status === "separado"));
  const saldo = saldoV(v);
  return `Olá${v.aluno_responsavel ? ", " + primeiroNome(v.aluno_responsavel) : ""}! Aqui é da secretaria do ${escola || "colégio"}. ` +
    `A encomenda de uniforme de ${primeiroNome(v.aluno_nome)} chegou: ${its.map((i) => `${i.nome} tam. ${tamRotulo(i.tamanho)}${i.qtd > 1 ? " (" + i.qtd + " un.)" : ""}`).join("; ")}. ` +
    `${saldo > 0 ? "Valor a pagar na retirada: " + moeda(saldo) + "." : "O pedido já está pago."} Pode retirar na secretaria.`;
}

/** Encomenda que chegou ao estoque mas ainda não foi separada: aviso de disponibilidade e cobrança. */
export function msgDisponivel(v: VendaC, escola: string, ids: string[]) {
  const its = v.itens.filter((i) => ids.includes(i.id));
  const saldo = saldoV(v);
  return `Olá${v.aluno_responsavel ? ", " + primeiroNome(v.aluno_responsavel) : ""}! Aqui é da secretaria do ${escola || "colégio"}. ` +
    `O uniforme encomendado para ${primeiroNome(v.aluno_nome)} já está disponível: ${its.map((i) => `${i.nome} tam. ${tamRotulo(i.tamanho)}${i.qtd > 1 ? " (" + i.qtd + " un.)" : ""}`).join("; ")}. ` +
    `${saldo > 0 ? `Valor a pagar: ${moeda(saldo)} (pedido nº ${String(v.numero).padStart(5, "0")}). Pode pagar na retirada ou nos avisar por aqui.` : "O pedido já está pago."} Pode retirar na secretaria.`;
}

export interface PedidoRascunho {
  numero?: number | null; fornecedor_id: string; data_envio: string | null; previsao_entrega: string | null; obs: string;
  itens: { produto_id: string; nome: string; tamanho: string; qtd: number; custo_unit: number | null }[];
}
export function emailPedido(po: PedidoRascunho, forn: Fornecedor | undefined, cfg: Config) {
  const grupos = new Map<string, { nome: string; itens: PedidoRascunho["itens"] }>();
  for (const it of po.itens) {
    if (!(+it.qtd > 0)) continue;
    if (!grupos.has(it.produto_id)) grupos.set(it.produto_id, { nome: it.nome || "Produto", itens: [] });
    grupos.get(it.produto_id)!.itens.push(it);
  }
  const linhas: string[] = [];
  let pecas = 0, valor = 0, temCusto = true;
  for (const g of grupos.values()) {
    g.itens.sort((a, b) => tamIdx(a.tamanho) - tamIdx(b.tamanho));
    const q = soma(g.itens, (i) => i.qtd);
    pecas += q;
    for (const i of g.itens) {
      if (i.custo_unit == null) temCusto = false;
      else valor += i.qtd * i.custo_unit;
    }
    linhas.push(`- ${g.nome}: ${g.itens.map((i) => `tam. ${tamRotulo(i.tamanho)} = ${i.qtd} un.`).join(" | ")}  (${q} un.)`);
  }
  const num = po.numero ? nPedido(po.numero) : "";
  const assunto = `Pedido de uniformes ${num} - ${cfg.escola_nome}`.replace(/\s+/g, " ");
  const corpo = [
    `Olá${forn?.contato ? ", " + forn.contato : ""},`, "",
    `Segue o pedido de uniformes do ${cfg.escola_nome}${num ? " (nº " + num + ")" : ""}.`, "",
    `Data do pedido: ${data(po.data_envio || hoje())}`,
    po.previsao_entrega ? `Entrega desejada até: ${data(po.previsao_entrega)}` : null, "",
    "ITENS", ...linhas, "",
    `Total: ${pecas} peças`,
    temCusto && valor > 0 ? `Valor estimado: ${moeda(valor)}` : null,
    po.obs ? `\nObservações: ${po.obs}` : null, "",
    "Por favor, confirme o recebimento deste pedido e o prazo de entrega. Se alguma peça não estiver disponível agora, pode enviar o restante e nos avisar o que ficou pendente.", "",
    "Obrigado,", cfg.escola_nome, [cfg.escola_telefone, cfg.escola_email].filter(Boolean).join(" · ") || null,
  ].filter((x) => x !== null).join("\n");
  return { para: forn?.email || "", assunto, corpo, pecas, valor: temCusto ? valor : null };
}

// ============================================================
// Utilidades
// ============================================================
export function soma<T>(arr: Iterable<T>, f: (x: T) => number) {
  let s = 0;
  for (const x of arr) s += +f(x) || 0;
  return s;
}
export function media(arr: number[]) {
  return arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : null;
}
export function variacao(cur: number, prev: number, rotulo: string, sobeBom = true): { d: string; tom: "" | "up" | "down" } {
  if (!(prev > 0)) return { d: cur > 0 ? "sem base no " + rotulo : "—", tom: "" };
  const p = ((cur - prev) / prev) * 100;
  return { d: (p >= 0 ? "+" : "") + Math.round(p) + "% vs " + rotulo, tom: Math.abs(p) < 0.5 ? "" : p > 0 === sobeBom ? "up" : "down" };
}
export { nPedido };
