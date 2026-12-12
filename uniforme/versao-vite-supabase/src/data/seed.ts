// Catálogo inicial (produção) e dados fictícios determinísticos (modo demonstração).
import type {
  Ajuste, AjusteItem, Aluno, Canal, Entrega, EntregaItem, Forma, Fornecedor, Grade, Lancamento, Pedido, PedidoItem,
  Produto, ProdutoCusto, ProdutoPreco, Profile, Tabelas, UserRole, Venda, VendaItem, VendaPagamento,
} from "@/lib/tipos";
import { GRUPOS, ORDEM_GRUPOS } from "@/lib/constantes";
import { CONFIG_PADRAO } from "@/lib/dominio";
import { addDias, hoje, r2 } from "@/lib/format";

// ============================================================
// Catálogo (seed de produção)
// ============================================================
export const FORNECEDORES_SEED: Fornecedor[] = [
  { id: "f0000000-0000-4000-8000-000000000001", nome: "Confecções Estrela", contato: "", telefone: "(21) 99999-1111", email: "estrela@email.com", prazo_medio_dias: 20, obs: "Agasalhos, bermudas, calças, mochila, saia shorts", ativo: true },
  { id: "f0000000-0000-4000-8000-000000000002", nome: "Têxtil Brasil", contato: "", telefone: "(21) 99999-2222", email: "textil@email.com", prazo_medio_dias: 20, obs: "Blusão, calças, collants, jaquetas, meia de ballet, tiara", ativo: true },
  { id: "f0000000-0000-4000-8000-000000000003", nome: "Uniformes São Paulo", contato: "", telefone: "(11) 99999-3333", email: "unisp@email.com", prazo_medio_dias: 20, obs: "Camisetas, conjuntos e shorts de futebol, meião", ativo: true },
];
const [EST, TEX, USP] = FORNECEDORES_SEED.map((f) => f.id);

type LinhaCat = [string, string, string, number | null, number | null, number | null, number | null, number?];
const CATALOGO: LinhaCat[] = [
  ["Agasalho Helanca (Calça e Jaqueta)", "Agasalho", EST, 164.5, 200.1, 243.05, 279.7],
  ["Bermuda Ciclista (Feminino)", "Bermuda", EST, 76.65, 80.85, 92.4, 100.8],
  ["Bermuda Tactel (Masculino)", "Bermuda", EST, 88.2, 93.5, 109.2, 120.75],
  ["Blusão Moleton sem Capuz", "Agasalho", TEX, 125.7, 138.3, 169.7, 201.05],
  ["Calça Bailarina Helanca", "Calça", EST, 78.7, 94.45, 110.15, 125.9],
  ["Calça Flanelada", "Calça", TEX, 91.45, 111.45, 128.2, 147.05],
  ["Calça Helanca", "Calça", EST, 79.75, 97.05, 117.55, 134.84],
  ["Calça Suplex", "Calça", TEX, 72.65, 78.95, 101.05, 105.26],
  ["Calça Tactel Forrada", "Calça", TEX, 99.6, 110.1, 129.0, 146.85],
  ["Camiseta Curta / Baby Look", "Camiseta", USP, 63.95, 74.45, 83.85, 96.3],
  ["Camiseta Futebol", "Esporte", USP, 44.5, 52.35, 62.9, null],
  ["Camiseta Manga Longa", "Camiseta", USP, 78.65, 89.1, 103.8, 110.1],
  ["Camiseta Regata / Nadador", "Camiseta", USP, 55.6, 61.85, 72.3, 81.8],
  ["Collant Ballet", "Ballet", TEX, 117.65, 117.65, 123.76, null],
  ["Collant Ginástica", "Esporte", TEX, 86.85, 94.5, 102.8, null],
  ["Conjunto de Futebol", "Esporte", USP, 87.0, 102.7, 124.8, null],
  ["Jaqueta Flanelada com Capuz", "Agasalho", TEX, 128.9, 143.6, 164.5, 183.3],
  ["Jaqueta Tactel com Capuz", "Agasalho", TEX, 137.21, 152.9, 173.85, 227.2],
  ["Meia de Ballet", "Ballet", TEX, 26.35, 26.35, 26.35, 26.35],
  ["Meião de Futebol", "Esporte", USP, 31.6, 31.6, 31.6, 31.6],
  ["Mochila Berçário", "Acessório", EST, null, null, null, null, 148.0],
  ["Saia Shorts Helanca", "Bermuda", EST, 81.85, 98.65, 112.3, null],
  ["Shorts Futebol", "Esporte", USP, 42.5, 50.35, 61.9, null],
  ["Tiara Ballet", "Ballet", TEX, 12.65, 12.65, 12.65, null],
];

export function catalogoSeed(): { produtos: Produto[]; produto_precos: ProdutoPreco[] } {
  const produtos: Produto[] = [];
  const produto_precos: ProdutoPreco[] = [];
  CATALOGO.forEach(([nome, categoria, fornecedor_id, g1, g2, g3, g4, un], i) => {
    const id = `f0000000-0000-4000-9000-${String(i + 1).padStart(12, "0")}`;
    produtos.push({ id, nome, categoria, fornecedor_id, estoque_minimo: null, ativo: true });
    const precos: Partial<Record<Grade, number | null | undefined>> = { g1, g2, g3, g4, un };
    for (const g of ORDEM_GRUPOS) {
      const v = precos[g];
      if (v) produto_precos.push({ id: `f0000000-0000-4000-a000-${String(produto_precos.length + 1).padStart(12, "0")}`, produto_id: id, grade: g, preco_venda: v });
    }
  });
  return { produtos, produto_precos };
}

// ============================================================
// Demonstração
// ============================================================
export const DEMO_USUARIOS: { profile: Profile; papel: UserRole["role"] }[] = [
  { profile: { id: "00000000-0000-4000-8000-000000000001", nome: "Helena Direção", email: "direcao@colegionovameta.com.br", ativo: true }, papel: "direcao" },
  { profile: { id: "00000000-0000-4000-8000-000000000002", nome: "Paula Secretaria", email: "secretaria@colegionovameta.com.br", ativo: true }, papel: "vendedor" },
  { profile: { id: "00000000-0000-4000-8000-000000000003", nome: "Rafael Secretaria", email: "rafael@colegionovameta.com.br", ativo: true }, papel: "vendedor" },
];

function prng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ALUNOS: [string, string, string, string][] = [
  ["Ana Clara Ribeiro", "3º ano", "A", "Juliana Ribeiro"], ["Pedro Henrique Lima", "5º ano", "B", "Marcos Lima"],
  ["Laura Mendes", "Pré II", "A", "Fernanda Mendes"], ["Gabriel Souza", "7º ano", "A", "Patrícia Souza"],
  ["Maria Eduarda Costa", "1º ano", "B", "Renata Costa"], ["Lucas Almeida", "9º ano", "A", "Carlos Almeida"],
  ["Sofia Martins", "Maternal II", "A", "Aline Martins"], ["Davi Oliveira", "4º ano", "A", "Tatiana Oliveira"],
  ["Helena Rocha", "2º ano", "B", "Bruno Rocha"], ["Miguel Ferreira", "6º ano", "B", "Simone Ferreira"],
  ["Valentina Barros", "Pré I", "A", "Camila Barros"], ["Arthur Nogueira", "8º ano", "A", "Rodrigo Nogueira"],
  ["Beatriz Carvalho", "1ª série EM", "A", "Luciana Carvalho"], ["Enzo Gomes", "Maternal I", "A", "Diego Gomes"],
  ["Isabela Araújo", "3º ano", "B", "Marina Araújo"], ["Theo Cardoso", "2ª série EM", "A", "Eduardo Cardoso"],
];

export type Banco = { [K in keyof Tabelas]: Tabelas[K][] };

/** Gera ~80 dias de operação: estoque inicial, vendas, encomendas, 3 pedidos (um parcial, um a caminho), financeiro. */
export function gerarDemo(H = hoje()): Banco {
  const rnd = prng(20261009);
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  let n = 0;
  const id = (_p: string) => `d0000000-0000-4000-8000-${(++n).toString(16).padStart(12, "0")}`;
  const usuarios = DEMO_USUARIOS.map((u) => u.profile.id);
  const vendedor = () => pick([usuarios[1], usuarios[1], usuarios[2], usuarios[0]]);
  const ts = (dia: string, h: number, m = 0) => {
    const [y, mo, d] = dia.split("-").map(Number);
    return new Date(y, mo - 1, d, h, m).toISOString();
  };

  const { produtos, produto_precos } = catalogoSeed();
  // Custos de exemplo: confecção (fornecedor do produto) + bordado do brasão (outro fornecedor) nas peças bordadas.
  const BORDADO: Fornecedor = { id: "f0000000-0000-4000-8000-000000000004", nome: "Bordados Arte Fina", contato: "Márcia", telefone: "(21) 99999-4444", email: "artefina@email.com", prazo_medio_dias: 7, obs: "Bordado do brasão", ativo: true };
  const bordadas = new Set(["Agasalho", "Camiseta", "Esporte", "Ballet"]);
  const produto_custos: ProdutoCusto[] = [];
  for (const pp of produto_precos) {
    const prod = produtos.find((x) => x.id === pp.produto_id)!;
    produto_custos.push({ id: id("c"), produto_id: pp.produto_id, componente: "Confecção", fornecedor_id: null, grade: pp.grade, valor: r2(pp.preco_venda * 0.5) });
    if (bordadas.has(prod.categoria) && !/Meia|Meião|Tiara/.test(prod.nome)) {
      produto_custos.push({ id: id("c"), produto_id: pp.produto_id, componente: "Bordado", fornecedor_id: BORDADO.id, grade: pp.grade, valor: ["g1", "g2"].includes(pp.grade) ? 6.5 : 7.5 });
    }
  }
  const custoTotal = (pid: string, tam: string) => {
    const g = (Object.keys(GRUPOS) as (keyof typeof GRUPOS)[]).find((k) => GRUPOS[k].tam.includes(tam));
    return r2(produto_custos.filter((c) => c.produto_id === pid && c.grade === g).reduce((s, c) => s + c.valor, 0));
  };
  const preco = new Map<string, { tam: string; preco: number }[]>();
  for (const p of produtos) {
    const ps = produto_precos.filter((x) => x.produto_id === p.id);
    preco.set(p.id, ps.flatMap((x) => GRUPOS[x.grade].tam.map((tam) => ({ tam, preco: x.preco_venda }))));
  }
  const fornDe = new Map(produtos.map((p) => [p.id, p.fornecedor_id!]));
  const nomeDe = new Map(produtos.map((p) => [p.id, p.nome]));

  const alunos: Aluno[] = ALUNOS.map((a, i) => ({
    id: id("a"), nome: a[0], serie: a[1], turma: a[2], responsavel: a[3],
    telefone: "(21) 98765-" + String(4000 + i * 37).padStart(4, "0"), email: "", matricula: String(2026100 + i), ativo: true,
  }));

  const livre = new Map<string, number>();
  const addL = (k: string, q: number) => livre.set(k, (livre.get(k) || 0) + q);
  const ini = addDias(H, -80);
  const ajustes: Ajuste[] = [];
  const ajuste_itens: AjusteItem[] = [];
  const aj0 = id("b");
  ajustes.push({ id: aj0, data: ini, motivo: "Contagem de inventário", obs: "Estoque inicial (exemplo)", criado_por: usuarios[0], criado_em: ts(ini, 9) });
  for (const p of produtos) for (const t of preco.get(p.id)!) {
    const q = Math.floor(rnd() * 7);
    if (q) {
      ajuste_itens.push({ id: id("b"), ajuste_id: aj0, produto_id: p.id, tamanho: t.tam, delta: q });
      addL(p.id + "|" + t.tam, q);
    }
  }

  const vendas: Venda[] = [], venda_itens: VendaItem[] = [], venda_pagamentos: VendaPagamento[] = [];
  const pedidos: Pedido[] = [], pedido_itens: PedidoItem[] = [], entregas: Entrega[] = [], entrega_itens: EntregaItem[] = [];
  const espera: { v: Venda; it: VendaItem; retirar?: string }[] = [];
  const pagos = new Map<string, number>();
  const totais = new Map<string, number>();
  const pagar = (v: Venda, valor: number, forma: Forma, dia: string, h: number, parcelas = 1) => {
    if (valor <= 0) return;
    venda_pagamentos.push({ id: id("d"), venda_id: v.id, data: dia, forma, parcelas, valor: r2(valor), criado_por: v.vendedor_id, criado_em: ts(dia, h) });
    pagos.set(v.id, (pagos.get(v.id) || 0) + valor);
  };
  const planos = [{ dia: -52, prev: -32, ent: [[-34, 1]] }, { dia: -24, prev: -6, ent: [[-9, 0.6]] }, { dia: -12, prev: 8, ent: [[-3, 0.5]] }];
  const fornIds = FORNECEDORES_SEED.map((f) => f.id);
  const pedidoDoPlano: (Pedido | null)[] = planos.map(() => null);
  let numVenda = 0, numPedido = 0;

  for (let dd = -75; dd <= 0; dd++) {
    const dia = addDias(H, dd);
    planos.forEach((pc, pi) => {
      if (pc.dia === dd) {
        const f = fornIds[numPedido % 3];
        numPedido++;
        const qtds = new Map<string, number>();
        for (const w of espera) if (fornDe.get(w.it.produto_id) === f && w.it.status === "aguardando") {
          const k = w.it.produto_id + "|" + w.it.tamanho;
          qtds.set(k, (qtds.get(k) || 0) + w.it.qtd);
        }
        for (const p of produtos.filter((x) => x.fornecedor_id === f)) for (const t of preco.get(p.id)!) {
          const k = p.id + "|" + t.tam;
          if ((livre.get(k) || 0) < 2 && rnd() < 0.35) qtds.set(k, (qtds.get(k) || 0) + 3);
        }
        const po: Pedido = { id: id("e"), numero: numPedido, fornecedor_id: f, data_envio: dia, previsao_entrega: addDias(H, pc.prev), status: "enviado", saldo_encerrado: false, obs: "", criado_por: usuarios[0], criado_em: ts(dia, 10) };
        pedidos.push(po);
        pedidoDoPlano[pi] = po;
        for (const [k, q] of qtds) {
          const [pid, tam] = k.split("|");
          pedido_itens.push({ id: id("e"), pedido_id: po.id, produto_id: pid, tamanho: tam, qtd: q, custo_unit: r2(custoTotal(pid, tam) - (produto_custos.some((c) => c.produto_id === pid && c.fornecedor_id) ? (["P", "M", "G", "GG", "EG"].includes(tam) ? 7.5 : 6.5) : 0)) });
        }
      }
      for (const [ed, frac] of pc.ent) {
        const po = pedidoDoPlano[pi];
        if (ed !== dd || !po) continue;
        const e: Entrega = { id: id("g"), pedido_id: po.id, data: dia, nota_fiscal: String(4400 + po.numero), registrado_por: usuarios[1], criado_por: usuarios[1], criado_em: ts(dia, 14) };
        entregas.push(e);
        for (const it of pedido_itens.filter((x) => x.pedido_id === po.id)) {
          const q = Math.max(frac < 1 ? 0 : it.qtd, Math.ceil(it.qtd * frac));
          if (q > 0) {
            entrega_itens.push({ id: id("g"), entrega_id: e.id, pedido_item_id: it.id, qtd: q });
            addL(it.produto_id + "|" + it.tamanho, q);
          }
        }
        for (const w of espera) {
          if (w.it.status !== "aguardando") continue;
          const k = w.it.produto_id + "|" + w.it.tamanho;
          if ((livre.get(k) || 0) >= w.it.qtd) {
            addL(k, -w.it.qtd);
            w.it.status = "separado";
            w.it.separado_em = ts(dia, 15);
            w.retirar = addDias(dia, 1 + Math.floor(rnd() * 14));
          }
        }
      }
    });
    for (const w of espera) {
      if (w.it.status === "separado" && w.retirar === dia && w.retirar <= H) {
        w.it.status = "entregue";
        w.it.entregue_em = ts(dia, 16);
        const s = (totais.get(w.v.id) || 0) - (pagos.get(w.v.id) || 0);
        if (s > 0.005) pagar(w.v, s, pick<Forma>(["PIX", "PIX", "Dinheiro", "Cartão de débito"]), dia, 16);
      }
    }
    if (new Date(ts(dia, 12)).getDay() === 0) continue;
    const nv = rnd() < 0.25 ? 0 : 1 + Math.floor(rnd() * 2.4);
    for (let s = 0; s < nv; s++) {
      const a = pick(alunos);
      numVenda++;
      const v: Venda = {
        id: id("v"), numero: numVenda, data: ts(dia, 8 + Math.floor(rnd() * 10), Math.floor(rnd() * 59)),
        aluno_id: a.id, aluno_nome: a.nome, aluno_serie: a.serie, aluno_turma: a.turma, aluno_responsavel: a.responsavel, aluno_telefone: a.telefone,
        canal: pick<Canal>(["Secretaria", "Secretaria", "Secretaria", "WhatsApp", "Layers", "Ligação"]), vendedor_id: vendedor(),
        desconto: 0, desconto_tipo: "valor", desconto_percentual: null, obs: "", cancelada: false, motivo_cancelamento: null,
      };
      v.criado_por = v.vendedor_id;
      v.criado_em = v.data;
      vendas.push(v);
      const ni = 1 + Math.floor(rnd() * 2.6);
      let subP = 0, subE = 0;
      for (let j = 0; j < ni; j++) {
        const p = pick(produtos);
        const t = pick(preco.get(p.id)!);
        const k = p.id + "|" + t.tam;
        const tem = (livre.get(k) || 0) >= 1;
        if (tem) addL(k, -1);
        const it: VendaItem = {
          id: id("i"), venda_id: v.id, produto_id: p.id, nome: nomeDe.get(p.id)!, tamanho: t.tam, qtd: 1, preco_unit: t.preco, custo: custoTotal(p.id, t.tam),
          tipo: tem ? "pronta" : "encomenda", status: tem ? "entregue" : "aguardando", separado_em: null, entregue_em: tem ? v.data : null,
        };
        venda_itens.push(it);
        if (tem) subP += t.preco;
        else {
          subE += t.preco;
          espera.push({ v, it });
        }
      }
      totais.set(v.id, subP + subE);
      const forma = pick<Forma>(["PIX", "PIX", "PIX", "Cartão de crédito", "Cartão de débito", "Dinheiro", "Agenda digital"]);
      let pago = subP;
      if (subE > 0 && rnd() < 0.55) pago += subE;
      pagar(v, pago, forma, dia, new Date(v.data).getHours(), forma === "Cartão de crédito" && rnd() < 0.4 ? 2 : 1);
    }
  }

  const fin: Lancamento[] = [];
  const po1 = pedidoDoPlano[0]!, po2 = pedidoDoPlano[1]!;
  fin.push({ id: id("h"), tipo: "fornecedor", fornecedor_id: po1.fornecedor_id, pedido_fornecedor_id: po1.id, descricao: "Pagamento PF-0001", categoria: "Compras de uniformes", valor: 2860, competencia: addDias(H, -34), vencimento: addDias(H, -20), pago: true, data_pagamento: addDias(H, -20), forma: "Boleto" });
  fin.push({ id: id("h"), tipo: "fornecedor", fornecedor_id: po2.fornecedor_id, pedido_fornecedor_id: po2.id, descricao: "1ª parcela PF-0002", categoria: "Compras de uniformes", valor: 1450, competencia: addDias(H, -9), vencimento: addDias(H, -2), pago: false, data_pagamento: null, forma: "Boleto" });
  fin.push({ id: id("h"), tipo: "despesa", fornecedor_id: null, pedido_fornecedor_id: null, descricao: "Sacolas personalizadas", categoria: "Embalagens e sacolas", valor: 320, competencia: addDias(H, -15), vencimento: addDias(H, -15), pago: true, data_pagamento: addDias(H, -15), forma: "PIX" });

  return {
    profiles: DEMO_USUARIOS.map((u) => ({ ...u.profile })),
    user_roles: DEMO_USUARIOS.map((u, i) => ({ id: `00000000-0000-4000-9000-00000000000${i + 1}`, user_id: u.profile.id, role: u.papel })),
    config: [{ ...CONFIG_PADRAO, escola_telefone: "(21) 3333-0000", escola_email: "secretaria@colegionovameta.com.br", rodape_recibo: "Trocas em até 30 dias com a etiqueta e o recibo." }],
    alunos, fornecedores: [...FORNECEDORES_SEED.map((f) => ({ ...f })), BORDADO], produtos, produto_precos, produto_custos,
    vendas, venda_itens, venda_pagamentos,
    pedidos_fornecedor: pedidos, pedido_fornecedor_itens: pedido_itens, entregas_fornecedor: entregas, entrega_fornecedor_itens: entrega_itens,
    ajustes_estoque: ajustes, ajuste_estoque_itens: ajuste_itens, lancamentos_financeiros: fin, eventos: [],
  };
}
