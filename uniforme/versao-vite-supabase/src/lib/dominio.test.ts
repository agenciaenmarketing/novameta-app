import { describe, expect, it } from "vitest";
import {
  calcDRE, calcEstoque, calcFluxo, calcGiro, calcPrazos, emailPedido, montarBase, periodo, recomendacao, saldoV,
  simularAlocacao, sku, statusPO, totV, ZERO, CONFIG_PADRAO, custoFornecedor, calcDesconto,
} from "./dominio";
import type { Tabelas } from "./tipos";
import { criarLocalBackend } from "@/data/localBackend";
import { DEMO_USUARIOS, gerarDemo } from "@/data/seed";

const H = "2026-10-09";
const P = "p1", F = "f1";

function base(extra: Partial<{ [K in keyof Tabelas]: Tabelas[K][] }> = {}) {
  return montarBase({
    config: [CONFIG_PADRAO],
    fornecedores: [{ id: F, nome: "Estrela", contato: "Ana", email: "e@x", telefone: "", prazo_medio_dias: 20, obs: "", ativo: true }],
    produtos: [{ id: P, nome: "Camiseta", categoria: "Camiseta", fornecedor_id: F, estoque_minimo: null, ativo: true }],
    produto_precos: [{ id: "pp", produto_id: P, grade: "g3", preco_venda: 50 }],
    produto_custos: [{ id: "c1", produto_id: P, componente: "Confecção", fornecedor_id: null, grade: "g3", valor: 20 }, { id: "c2", produto_id: P, componente: "Bordado", fornecedor_id: "fb", grade: "g3", valor: 5 }],
    ...extra,
  });
}
const venda = (id: string, numero: number, dataIso: string, desconto = 0) => ({
  id, numero, data: dataIso, aluno_id: null, aluno_nome: id, aluno_serie: "", aluno_turma: "", aluno_responsavel: "", aluno_telefone: "",
  canal: "Secretaria" as const, vendedor_id: null, desconto, desconto_tipo: "valor" as const, desconto_percentual: null, obs: "", cancelada: false, motivo_cancelamento: null,
});
const item = (id: string, venda_id: string, status: Tabelas["venda_itens"]["status"], qtd = 1, tam = "P") => ({
  id, venda_id, produto_id: P, nome: "Camiseta", tamanho: tam, qtd, preco_unit: 50, custo: null,
  tipo: (status === "entregue" ? "pronta" : "encomenda") as "pronta" | "encomenda", status, separado_em: null, entregue_em: null,
});
const pedido = (id: string, previsao: string | null = null) => ({
  id, numero: 1, fornecedor_id: F, data_envio: "2026-09-01", previsao_entrega: previsao, status: "enviado" as const, saldo_encerrado: false, obs: "",
});

describe("estoque calculado", () => {
  it("livre = entregas + ajustes − entregues/separados; cancelada não conta", () => {
    const b = base({
      pedidos_fornecedor: [pedido("po")],
      pedido_fornecedor_itens: [{ id: "pi", pedido_id: "po", produto_id: P, tamanho: "P", qtd: 10, custo_unit: null }],
      entregas_fornecedor: [{ id: "e1", pedido_id: "po", data: "2026-09-10", nota_fiscal: "", registrado_por: null }],
      entrega_fornecedor_itens: [{ id: "ei", entrega_id: "e1", pedido_item_id: "pi", qtd: 6 }],
      ajustes_estoque: [{ id: "a1", data: "2026-09-01", motivo: "Contagem", obs: "" }],
      ajuste_estoque_itens: [{ id: "ai", ajuste_id: "a1", produto_id: P, tamanho: "P", delta: 2 }],
      vendas: [venda("v1", 1, "2026-09-11T12:00:00Z"), venda("v2", 2, "2026-09-12T12:00:00Z"), { ...venda("v3", 3, "2026-09-12T12:00:00Z"), cancelada: true }],
      venda_itens: [item("i1", "v1", "entregue", 3), item("i2", "v2", "separado", 1), item("i3", "v2", "aguardando", 2), item("i4", "v3", "entregue", 5)],
    });
    const o = calcEstoque(b).get(sku(P, "P"))!;
    expect(o.livre).toBe(6 + 2 - 3 - 1);
    expect(o.res).toBe(1);
    expect(o.agu).toBe(2);
    expect(o.cam).toBe(4); // pedido parcial: faltam 4
    expect(statusPO(b.pedidos[0])).toBe("parcial");
  });

  it("encerrar pendência tira o que falta de 'a caminho'", () => {
    const b = base({
      pedidos_fornecedor: [{ ...pedido("po"), saldo_encerrado: true }],
      pedido_fornecedor_itens: [{ id: "pi", pedido_id: "po", produto_id: P, tamanho: "P", qtd: 10, custo_unit: null }],
      entregas_fornecedor: [{ id: "e1", pedido_id: "po", data: "2026-09-10", nota_fiscal: "", registrado_por: null }],
      entrega_fornecedor_itens: [{ id: "ei", entrega_id: "e1", pedido_item_id: "pi", qtd: 6 }],
    });
    expect(statusPO(b.pedidos[0])).toBe("encerrado");
    expect(calcEstoque(b).get(sku(P, "P"))!.cam).toBe(0);
  });
});

describe("alocação FIFO", () => {
  it("separa pela ordem da venda e não estoura o livre", () => {
    const b = base({
      ajustes_estoque: [{ id: "a1", data: "2026-09-01", motivo: "x", obs: "" }],
      ajuste_estoque_itens: [{ id: "ai", ajuste_id: "a1", produto_id: P, tamanho: "P", delta: 3 }],
      vendas: [venda("nova", 2, "2026-09-05T12:00:00Z"), venda("antiga", 1, "2026-09-02T12:00:00Z"), venda("meio", 3, "2026-09-03T12:00:00Z")],
      venda_itens: [item("i-nova", "nova", "aguardando", 1), item("i-antiga", "antiga", "aguardando", 2), item("i-meio", "meio", "aguardando", 2)],
    });
    const ok = simularAlocacao(b, calcEstoque(b)).map((x) => x.it.id);
    // antiga (2) cabe; meio (2) não cabe no 1 que sobra; nova (1) cabe
    expect(ok).toEqual(["i-antiga", "i-nova"]);
  });
});

describe("sugestão de compra", () => {
  it("sugerido = encomendas + alvo − livre − a caminho", () => {
    const b = base({
      vendas: [venda("v1", 1, "2026-10-01T12:00:00Z")],
      venda_itens: [item("i1", "v1", "aguardando", 2, "M")],
    });
    const est = calcEstoque(b);
    const g = recomendacao(b, est, calcGiro(b, 30, H));
    const m = g[0].rows.find((r) => r.tam === "M")!;
    // mínimo padrão 3; giro 2 → alvo 3; livre 0; encomendas 2 → 5
    expect(m.sug).toBe(5);
    expect(g[0].rows.find((r) => r.tam === "P")!.sug).toBe(3);
  });
});

describe("prazos", () => {
  it("encomenda atrasada após o prazo configurado", () => {
    const b = base({ vendas: [venda("v1", 1, "2026-09-01T12:00:00Z")], venda_itens: [item("i1", "v1", "aguardando")] });
    const p = calcPrazos(b, null, H);
    expect(p.atrasadas).toHaveLength(1);
    expect(p.atrasadas[0].dias).toBe(38);
  });
  it("pedido atrasado depois da previsão", () => {
    const b = base({ pedidos_fornecedor: [pedido("po", "2026-10-01")], pedido_fornecedor_itens: [{ id: "pi", pedido_id: "po", produto_id: P, tamanho: "P", qtd: 1, custo_unit: null }] });
    expect(calcPrazos(b, null, H).poAtrasados).toHaveLength(1);
  });
});

describe("DRE e fluxo de caixa", () => {
  const b = base({
    vendas: [venda("v1", 1, "2026-10-02T12:00:00Z", 10), venda("v2", 2, "2026-09-30T12:00:00Z")],
    venda_itens: [item("i1", "v1", "entregue", 2), item("i2", "v2", "entregue", 1)],
    venda_pagamentos: [
      { id: "pg1", venda_id: "v1", data: "2026-10-02", forma: "PIX", parcelas: 1, valor: 40 },
      { id: "pg2", venda_id: "v2", data: "2026-10-03", forma: "Dinheiro", parcelas: 1, valor: 50 },
    ],
    lancamentos_financeiros: [
      { id: "l1", tipo: "fornecedor", fornecedor_id: F, pedido_fornecedor_id: null, descricao: "", categoria: "", valor: 30, competencia: "2026-10-05", vencimento: null, pago: true, data_pagamento: "2026-10-06", forma: "PIX" },
      { id: "l2", tipo: "despesa", fornecedor_id: null, pedido_fornecedor_id: null, descricao: "", categoria: "Frete", valor: 5, competencia: "2026-10-05", vencimento: "2026-11-01", pago: false, data_pagamento: null, forma: null },
    ],
  });
  const per = periodo({ gran: "mes", ref: "2026-10" });
  it("DRE por competência", () => {
    const d = calcDRE(b, per);
    expect(d.bruto).toBe(100);
    expect(d.desc).toBe(10);
    expect(d.liquida).toBe(90);
    expect(d.compras).toBe(30);
    expect(d.despesas).toBe(5);
    expect(d.resultado).toBe(55);
  });
  it("fluxo por data de pagamento, só pagos", () => {
    const f = calcFluxo(b, per);
    expect(f.ent).toBe(90);
    expect(f.sai).toBe(30);
    expect(f.rows.at(-1)!.acc).toBe(60);
  });
  it("saldo da venda", () => {
    expect(totV(b.vendas[0])).toBe(90);
    expect(saldoV(b.vendas[0])).toBe(50);
  });
});

describe("custos e desconto", () => {
  it("custo total soma componentes; pedido usa só o do fornecedor", () => {
    const b = base();
    const p = b.produtos[0];
    expect(p.custos.g3).toBe(25);
    expect(custoFornecedor(p, "M", F)).toBe(20);
    expect(custoFornecedor(p, "M", "fb")).toBe(5);
    expect(custoFornecedor(p, "2", F)).toBeNull();
  });
  it("desconto em R$ ou %", () => {
    expect(calcDesconto(200, "percentual", 10)).toBe(20);
    expect(calcDesconto(200, "valor", 15.5)).toBe(15.5);
    expect(calcDesconto(50, "valor", 80)).toBe(50);
    expect(calcDesconto(50, "percentual", 150)).toBe(50);
  });
});

describe("e-mail ao fornecedor", () => {
  it("agrupa por produto e soma peças e valor", () => {
    const b = base();
    const e = emailPedido({
      numero: 7, fornecedor_id: F, data_envio: H, previsao_entrega: "2026-10-29", obs: "Bordado no peito",
      itens: [
        { produto_id: P, nome: "Camiseta", tamanho: "M", qtd: 2, custo_unit: 20 },
        { produto_id: P, nome: "Camiseta", tamanho: "P", qtd: 3, custo_unit: 20 },
      ],
    }, b.fornecedores[0], b.config);
    expect(e.para).toBe("e@x");
    expect(e.assunto).toContain("PF-0007");
    expect(e.corpo).toContain("- Camiseta: tam. P = 3 un. | tam. M = 2 un.  (5 un.)");
    expect(e.pecas).toBe(5);
    expect(e.valor).toBe(100);
  });
});

describe("banco de demonstração (fluxo da secretaria)", () => {
  it("gera dados coerentes: nenhum estoque livre negativo", () => {
    const b = montarBase(gerarDemo(H));
    const neg = [...calcEstoque(b).values()].filter((o) => o.livre < 0 && o !== ZERO);
    expect(neg).toHaveLength(0);
    expect(b.vendas.length).toBeGreaterThan(50);
  });

  it("venda com encomenda → chegada parcial separa por ordem → entrega com pagamento", async () => {
    const db = criarLocalBackend();
    db.resetarDemo!();
    db.trocarUsuarioDemo!(DEMO_USUARIOS[1].profile.id); // vendedor
    expect(await db.select("lancamentos_financeiros")).toHaveLength(0);
    await expect(db.update("produtos", {}, { ativo: false })).resolves.toHaveLength(0);

    const [prod] = await db.select("produtos");
    const tam = "EG";
    const forn = prod.fornecedor_id!;
    const livreAntes = calcEstoque(montarBase(await todas(db))).get(sku(prod.id, tam))?.livre ?? 0;
    const v1 = await db.salvarVenda({ aluno_nome: "Primeira", canal: "Layers" }, [{ produto_id: prod.id, nome: prod.nome, tamanho: tam, qtd: livreAntes + 2, preco_unit: 100, tipo: "encomenda", status: "aguardando" }], []);
    const v2 = await db.salvarVenda({ aluno_nome: "Segunda", canal: "Ligação" }, [{ produto_id: prod.id, nome: prod.nome, tamanho: tam, qtd: 1, preco_unit: 100, tipo: "encomenda", status: "aguardando" }], [{ forma: "PIX", valor: 30 }]);
    expect(v2.numero).toBe(v1.numero + 1);
    expect(v2.vendedor_id).toBe(DEMO_USUARIOS[1].profile.id);

    // vendedor não faz compras, chegada nem contagem
    await expect(db.salvarPedido({ fornecedor_id: forn, status: "enviado" }, [{ produto_id: prod.id, tamanho: tam, qtd: 1 }])).rejects.toThrow(/direção/);
    await expect(db.registrarAjuste(H, "Contagem de inventário", "", [{ produto_id: prod.id, tamanho: tam, delta: 1 }])).rejects.toThrow(/direção/);
    db.trocarUsuarioDemo!(DEMO_USUARIOS[0].profile.id); // direção
    const po = await db.salvarPedido({ fornecedor_id: forn, status: "enviado", data_envio: H }, [{ produto_id: prod.id, tamanho: tam, qtd: 5 }]);
    const [pi] = await db.select("pedido_fornecedor_itens", { pedido_id: po.id });
    const separados = await db.registrarEntrega(po.id, H, "NF 9", [{ pedido_item_id: pi.id, qtd: 2 }]);
    const b = montarBase(await todas(db));
    const it1 = b.vendas.find((v) => v.id === v1.id)!.itens[0];
    const it2 = b.vendas.find((v) => v.id === v2.id)!.itens[0];
    expect(separados).toContain(it1.id);
    expect(it1.status).toBe("separado");
    expect(it2.status).toBe("aguardando");
    expect(statusPO(b.pedidos.find((p) => p.id === po.id)!)).toBe("parcial");

    await expect(db.salvarPedido({ id: po.id }, [{ id: pi.id, produto_id: prod.id, tamanho: tam, qtd: 1 }])).rejects.toThrow(/não pode ser menor/);

    const v2c = b.vendas.find((v) => v.id === v2.id)!;
    await db.registrarEntrega(po.id, H, "", [{ pedido_item_id: pi.id, qtd: 3 }]);
    await db.salvarVenda({ id: v2.id }, v2c.itens.map((i) => ({ ...i, status: "entregue" as const })), [...v2c.pagamentos, { forma: "Dinheiro", valor: 70 }]);
    const b2 = montarBase(await todas(db));
    const v2f = b2.vendas.find((v) => v.id === v2.id)!;
    expect(v2f.itens[0].status).toBe("entregue");
    expect(v2f.itens[0].entregue_em).toBeTruthy();
    expect(saldoV(v2f)).toBe(0);
    expect(statusPO(b2.pedidos.find((p) => p.id === po.id)!)).toBe("recebido");
    const ev = await db.select("eventos", { ref_id: v2.id });
    expect(ev.length).toBeGreaterThan(2);
  });
});

async function todas(db: ReturnType<typeof criarLocalBackend>) {
  const nomes = ["config", "produtos", "produto_precos", "vendas", "venda_itens", "venda_pagamentos", "pedidos_fornecedor", "pedido_fornecedor_itens",
    "entregas_fornecedor", "entrega_fornecedor_itens", "ajustes_estoque", "ajuste_estoque_itens"] as const;
  const r = await Promise.all(nomes.map((n) => db.select(n)));
  return Object.fromEntries(nomes.map((n, i) => [n, r[i]]));
}
