import { describe, expect, it } from "vitest";
import { cenario, precoParaMargem, resultado, pontoEquilibrio, sensibilidade, sugestoes, arredondarPara, PARAMETROS_PADRAO, TAXAS_PADRAO, mixDasFormas, taxaDaCobranca, precificarPlanos, resultadoPlanos, cenariosComparados } from "./precificacao";
import { statusCobrancaEfetivo, totaisFinanceiros } from "./cobranca";
import { semaforo, metricasPorSala, projecaoAdesao, priorizarCobranca } from "./metricas";
import { reguaPadrao, destinatarios, comunicadoOficialPadrao } from "./comunicados";
import { aplicarMapeamento, planejarImportacao, sugerirMapeamento } from "./importacao";
import { podeTransicionar } from "./passeio";
import { interpretarResposta } from "./layers";
import { dreEvento, somarDre } from "./dre";
import { termos } from "./termos";
import { data, moeda, somarDias, diffDias } from "./format";
import type { Cobranca, CustoPasseio, ParametrosPrecificacao, Participacao, Passeio } from "./types";

const P: ParametrosPrecificacao = { passeio_id: "p", ...PARAMETROS_PADRAO, mix_pagamento: [{ forma: "pix", pct: 100, taxa_fixa: 0, taxa_pct: 0 }], impostos_pct: 0, inadimplencia_pct: 0, arredondamento: 0 };
const custo = (tipo: CustoPasseio["tipo"], valor: number, capacidade: number | null = null): CustoPasseio => ({
  id: `${tipo}-${valor}`, passeio_id: "p", categoria: tipo, descricao: null, tipo, valor_previsto: valor, capacidade,
  quantidade_realizada: null, valor_realizado: null, comprovante_url: null,
});
const CUSTOS = [custo("fixo", 300), custo("por_aluno", 40), custo("por_veiculo", 1200, 46), custo("por_acompanhante", 40)];

describe("formatação", () => {
  it("moeda e data em pt-BR", () => {
    expect(moeda(1234.56).replace(/\s/g, " ")).toBe("R$ 1.234,56");
    expect(data("2026-10-08")).toBe("08/10/2026");
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(diffDias("2026-10-01", "2026-10-08")).toBe(7);
  });
});

describe("precificação", () => {
  it("calcula acompanhantes, veículos e custo total", () => {
    const c = cenario(CUSTOS, P, 48);
    expect(c.acompanhantes).toBe(5); // teto(48/10)
    expect(c.veiculos).toBe(2); // teto(53/46)
    expect(c.custoTotal).toBe(300 + 40 * 48 + 1200 * 2 + 40 * 5);
  });
  it("respeita mínimo de 2 acompanhantes", () => {
    expect(cenario(CUSTOS, P, 5).acompanhantes).toBe(2);
  });
  it("preço com margem zero empata", () => {
    const c = cenario(CUSTOS, P, 40);
    const preco = precoParaMargem(c, P, 0, false)!;
    expect(resultado(c, P, preco).lucro).toBeCloseTo(0, 6);
  });
  it("preço com deduções percentuais respeita a margem", () => {
    const p2 = { ...P, impostos_pct: 6, inadimplencia_pct: 3, mix_pagamento: [{ forma: "boleto" as const, pct: 100, taxa_fixa: 3.5, taxa_pct: 2 }] };
    const c = cenario(CUSTOS, p2, 40);
    const preco = precoParaMargem(c, p2, 15, false)!;
    expect(resultado(c, p2, preco).margem).toBeCloseTo(0.15, 6);
  });
  it("gratuidades reduzem pagantes", () => {
    expect(cenario(CUSTOS, { ...P, gratuidades: 3 }, 40).pagantes).toBe(37);
  });
  it("inviável quando deduções ≥ 100%", () => {
    expect(precoParaMargem(cenario(CUSTOS, P, 40), { ...P, impostos_pct: 100 }, 0)).toBeNull();
  });
  it("arredonda para cima no múltiplo", () => {
    expect(arredondarPara(101, 5)).toBe(105);
    expect(arredondarPara(105, 5)).toBe(105);
  });
  it("sugestões crescem com a margem e ponto de equilíbrio é coerente", () => {
    const s = sugestoes(CUSTOS, { ...P, arredondamento: 5 }, 60);
    expect(s[0].preco!).toBeLessThanOrEqual(s[1].preco!);
    expect(s[1].preco!).toBeLessThanOrEqual(s[2].preco!);
    const pe = pontoEquilibrio(CUSTOS, P, s[1].preco!)!;
    expect(pe).toBeGreaterThan(0);
    expect(resultado(cenario(CUSTOS, P, pe), P, s[1].preco!).lucro).toBeGreaterThanOrEqual(0);
    expect(resultado(cenario(CUSTOS, P, pe - 1), P, s[1].preco!).lucro).toBeLessThan(0);
  });
  it("sensibilidade de 50 a 100%", () => {
    const l = sensibilidade(CUSTOS, P, 60, 150);
    expect(l.map((x) => x.adesao)).toEqual([50, 60, 70, 80, 90, 100]);
  });
});

const part = (id: string, resposta: Participacao["resposta"], extra: Partial<Participacao> = {}): Participacao => ({
  id, passeio_id: "p", aluno_id: id, turma_id: "t1", resposta, motivo_nao: null, motivo_obs: null, respondido_em: "2026-10-01T10:00:00Z",
  autorizacao: false, observacoes: null, presenca_ida: false, presenca_volta: false, checkin_em: null, avulso: false, canal_resposta: null, respondido_por: null, registrado_por: null, origem_resposta: null, plano_id: null, ...extra,
});
const cob = (pid: string, status: Cobranca["status"], vencimento: string | null = "2026-10-05", valor = 100): Cobranca => ({
  id: `c-${pid}`, participacao_id: pid, passeio_id: "p", forma: "pix", valor, parcelas: 1, emitido_em: "2026-10-01",
  vencimento, status, pago_em: status === "pago" ? "2026-10-02" : null, valor_pago: status === "pago" ? valor : null, taxa_real: null, observacoes: null,
  canal_informacao: null, registrado_por: null, origem: null,
});

describe("cobrança", () => {
  it("vencido é automático", () => {
    expect(statusCobrancaEfetivo(cob("a", "emitido", "2026-10-05"), "2026-10-06")).toBe("vencido");
    expect(statusCobrancaEfetivo(cob("a", "emitido", "2026-10-05"), "2026-10-05")).toBe("emitido");
    expect(statusCobrancaEfetivo(cob("a", "pago", "2026-10-01"), "2026-10-06")).toBe("pago");
    expect(statusCobrancaEfetivo(undefined)).toBe("nao_emitido");
  });
  it("totais: previsto, recebido, aberto, vencido", () => {
    const parts = [part("a", "sim"), part("b", "sim"), part("c", "sim"), part("d", "nao"), part("e", "sim")];
    const cobs = [cob("a", "pago"), cob("b", "emitido", "2026-10-01"), cob("e", "isento")];
    const t = totaisFinanceiros(parts, cobs, 100, "2026-10-06");
    expect(t).toMatchObject({ previsto: 300, recebido: 100, emAberto: 200, vencido: 100, qtdNaoEmitido: 1, qtdIsento: 1 });
  });
  it("prioriza vencidos mais antigos", () => {
    const parts = [part("a", "sim"), part("b", "sim")];
    const cobs = [cob("a", "emitido", "2026-10-04"), cob("b", "emitido", "2026-09-20")];
    expect(priorizarCobranca(parts, cobs, 100, "2026-10-06")[0].participacaoId).toBe("b");
  });
});

describe("avaliação por sala", () => {
  it("semáforo", () => {
    expect(semaforo(80, 80)).toBe("verde");
    expect(semaforo(66, 80)).toBe("amarelo");
    expect(semaforo(64, 80)).toBe("vermelho");
  });
  it("métricas e projeção", () => {
    const parts = [part("a", "sim"), part("b", "nao", { motivo_nao: "valor" }), part("c", "pendente", { respondido_em: null }), part("d", "sim")];
    const { geral } = metricasPorSala(parts, [cob("a", "pago")], [], 100, "2026-10-06");
    expect(geral).toMatchObject({ total: 4, sim: 2, nao: 1, pendentes: 1, adesao: 50, taxaPagamento: 50 });
    expect(geral.motivos.valor).toBe(1);
    const pr = projecaoAdesao(parts, "2026-10-01", "2026-10-11", "2026-10-06");
    expect(pr.adesaoProjetada).toBeGreaterThanOrEqual(pr.adesaoAtual);
    expect(pr.adesaoProjetada).toBeLessThanOrEqual(75);
  });
});

const PASSEIO: Passeio = {
  id: "p", tipo: "passeio", chamada: "Um dia de diversão!", nao_permitido: "Isopor\nCaixas de som", avisos: null, nome: "Museu", destino: "Museu", objetivo: null, data: "2026-11-10", hora_saida: "07:30", hora_retorno: "17:00",
  local_embarque: "Portão 1", programacao: null, valor_inclui: null, politica_cancelamento: null, prazo_confirmacao: "2026-10-20", vencimento_pagamento: "2026-10-30", formas_pagamento: ["pix"],
  parcelas_max: 1, o_que_levar: null, uniforme: null, lanche_incluso: true, lanche_obs: null, contato_responsavel: null,
  meta_adesao: 80, minimo_alunos: 30, valor_final: 120, status: "aberto", aprendizados: null, fechado_em: null, tags: [],
};

describe("régua", () => {
  it("gera datas a partir do passeio", () => {
    const r = reguaPadrao(PASSEIO, "2026-10-08");
    const d = Object.fromEntries(r.map((i) => [i.chave, i.data_prevista]));
    expect(d).toEqual({
      oficial: "2026-10-08", "resposta+7": "2026-10-15", "prazo-3": "2026-10-17", "prazo-1": "2026-10-19", "prazo-0": "2026-10-20", "venc-3": "2026-10-27",
      "venc-0": "2026-10-30", "venc+1": "2026-10-31", orientacoes: "2026-11-08", dia: "2026-11-10",
    });
  });
  it("evento gratuito: sem lembretes de pagamento e comunicado sem valor", () => {
    const g = { ...PASSEIO, gratuito: true, valor_final: 0 };
    expect(reguaPadrao(g, "2026-10-08").map((i) => i.chave)).not.toContain("venc-0");
    const of = comunicadoOficialPadrao(g).texto;
    expect(of).toContain("PARTICIPAÇÃO GRATUITA");
    expect(of).not.toContain("INVESTIMENTO");
  });
  it("destinatários por público", () => {
    const parts = [part("a", "sim"), part("b", "pendente"), part("c", "sim", { presenca_ida: true })];
    const st = (id: string) => (id === "a" ? "vencido" : "pago") as any;
    expect(destinatarios("pendentes", parts, st).map((p) => p.id)).toEqual(["b"]);
    expect(destinatarios("vencidos", parts, st).map((p) => p.id)).toEqual(["a"]);
    expect(destinatarios("pagos", parts, st).map((p) => p.id)).toEqual(["c"]);
    expect(destinatarios("presentes", parts, st).map((p) => p.id)).toEqual(["a", "c"]);
    expect(destinatarios("sem_autorizacao", parts, st).map((p) => p.id)).toEqual(["a", "c"]);
  });
});

describe("comunicado oficial", () => {
  it("traz seções completas; responder Sim vale como autorização", () => {
    const { texto } = comunicadoOficialPadrao({ ...PASSEIO, valor_inclui: "transporte\ningresso e lanche" });
    for (const trecho of ["PASSEIO AO MUSEU", "Um dia de diversão!", "📅 DATA: 10/11/2026 — terça-feira", "🚌 SAÍDA DO COLÉGIO: 07h30", "💰 INVESTIMENTO", "✅ transporte", "🚫 O QUE NÃO É PERMITIDO?", "• Isopor", "Responda à pendência com SIM ou NÃO até 20/10/2026", "Museu, aí vamos nós!"]) {
      expect(texto).toContain(trecho);
    }
    expect(texto.toLowerCase()).not.toContain("whatsapp");
  });
});

describe("importação", () => {
  it("mapeia colunas, deduplica e planeja", () => {
    const cab = ["Matrícula", "Nome do Aluno", "Turma", "Responsável", "Celular"];
    const m = sugerirMapeamento(cab);
    expect(m).toMatchObject({ matricula: 0, nome: 1, turma: 2, responsavel: 3, telefone: 4 });
    const { linhas, erros } = aplicarMapeamento({ cabecalho: cab, linhas: [["1", "Ana", "5º A", "", ""], ["1", "Ana", "5º A", "", ""], ["2", "Bia", "6º A", "", ""]] }, m);
    expect(linhas).toHaveLength(2);
    expect(erros).toHaveLength(1);
    const plano = planejarImportacao(linhas,
      [{ id: "x", matricula: "1", nome: "Ana", turma_id: "t5", responsavel: null, telefone: null, email: null, ativo: true },
       { id: "y", matricula: "9", nome: "Zé", turma_id: "t5", responsavel: null, telefone: null, email: null, ativo: true }],
      [{ id: "t5", nome: "4º A", segmento: "fund1", ano_letivo: 2026, professor: null, ativo: true }]);
    expect(plano.novos.map((n) => n.matricula)).toEqual(["2"]);
    expect(plano.atualizados[0].mudouTurma).toBe(true);
    expect(plano.inativar.map((a) => a.matricula)).toEqual(["9"]);
    expect(plano.turmasNovas.map((t) => t.nome)).toEqual(["5º A", "6º A"]);
  });
});

describe("status do passeio", () => {
  it("só Direção reabre/fecha e libera adesão com valor", () => {
    expect(podeTransicionar({ ...PASSEIO, status: "fechado" }, "realizado", ["coordenacao"]).ok).toBe(false);
    expect(podeTransicionar({ ...PASSEIO, status: "fechado" }, "realizado", ["direcao"]).ok).toBe(true);
    expect(podeTransicionar({ ...PASSEIO, status: "precificacao", valor_final: null }, "aberto", ["direcao"]).ok).toBe(false);
  });
});

import { lerRecebidos, agruparPorAluno, planejarBaixas, parseDataBR } from "./baixas";
import { inferirSegmento } from "./importacao";

describe("planilha de recebidos (formato SophiA)", () => {
  const vazio = ["", "", "", "", "", "", "", "", "", "", ""];
  const cab = ["", "Data", "Sacado", "", "Nº Cobr.", "Descr.", "Vcto.", "Previsto", "Forma pg.", "Recebido", ""];
  const M = [
    ["", "", "", "Colégio Nova Meta", "", "", "", "", "", "", ""],
    ["", "Relatório de contas recebidas de 01/09/2026 a 08/10/2026", "", "", "", "", "", "", "", "", ""],
    ["", "Unidade:", "Colégio Nova Meta", "", "", "", "", "", "", "", ""],
    ["", "5º Ano A", "", "", "", "", "", "", "", "", ""],
    cab,
    ["", "17/09/26", "Ana Silva", "", "1", "Passeio - 1ª/1", "29/09/26", "202", "Cobrança Bancária", "202", ""],
    ["", "", "Bruno Lima", "", "2", "Passeio - 1ª/2", "29/09/26", "101", "PIX", "101", ""],
    ["", "", "", "", "", "", "Total previsto da data:", "", "303", "", ""],
    ["", "* Mais de uma forma de recebimento", "", "", "", "", "", "", "", "", ""],
    vazio,
    ["", "Unidade:", "Colégio Nova Meta", "", "", "", "", "", "", "", ""],
    ["", "6º Ano A", "", "", "", "", "", "", "", "", ""],
    cab,
    ["", "30/09/26", "Ana Silva", "", "3", "Passeio - 1ª/1", "29/09/26", "202", "Cobrança Bancária", "206.04", ""],
    ["", "", "Carla Souza", "", "4", "Passeio - 1ª/1", "29/09/26", "202", "Cobrança Bancária", "202", ""],
  ];
  it("lê linhas, herda data e série, ignora títulos e totais", () => {
    const r = lerRecebidos(M)!;
    expect(r.linhas.map((l) => `${l.nome}|${l.turma}|${l.dataPagamento}|${l.valorPago}`)).toEqual([
      "Ana Silva|5º Ano A|2026-09-17|202",
      "Bruno Lima|5º Ano A|2026-09-17|101",
      "Ana Silva|6º Ano A|2026-09-30|206.04",
      "Carla Souza|6º Ano A|2026-09-30|202",
    ]);
    expect(r.linhas[0].forma).toBe("boleto");
    expect(r.linhas[1].forma).toBe("pix");
  });
  it("cruza com homônimos pela série e detecta parcial e não confirmados", () => {
    const r = lerRecebidos(M)!;
    const al = (id: string, nome: string, turma: string) => ({ id, matricula: id, nome, turma_id: turma, responsavel: null, telefone: null, email: null, ativo: true });
    const alunos = [al("a5", "Ana Silva", "t5"), al("a6", "Ana Silva", "t6"), al("b", "Bruno Lima", "t5"), al("c", "Carla Souza", "t6"), al("d", "Davi Rocha", "t5")];
    const parts = [part("pa5", "sim", { aluno_id: "a5" }), part("pa6", "sim", { aluno_id: "a6" }), part("pb", "sim", { aluno_id: "b" }), part("pd", "sim", { aluno_id: "d" }), part("pc", "pendente", { aluno_id: "c" })];
    const turmaNome = new Map([["t5", "5º Ano A"], ["t6", "6º Ano A"]]);
    const plano = planejarBaixas(agruparPorAluno(r.linhas), parts, alunos, [], turmaNome);
    expect(plano.pagar.map((i) => i.participacao.id).sort()).toEqual(["pa5", "pa6"]);
    expect(plano.parciais.map((i) => i.participacao.id)).toEqual(["pb"]);
    expect(plano.naoConfirmados.map((i) => i.aluno.id)).toEqual(["c"]);
    expect(plano.semPagamento.map((p) => p.id)).toEqual(["pd"]);
  });
  it("datas no padrão brasileiro", () => {
    expect(parseDataBR("05/10/26")).toBe("2026-10-05");
    expect(parseDataBR("2026-10-05")).toBe("2026-10-05");
    expect(parseDataBR("Total")).toBeNull();
  });
  it("segmento das séries do SophiA", () => {
    expect(inferirSegmento(undefined, "Berçário 1")).toBe("infantil");
    expect(inferirSegmento(undefined, "Jardim II")).toBe("infantil");
    expect(inferirSegmento(undefined, "2ª Série Médio")).toBe("medio");
    expect(inferirSegmento(undefined, "8º Ano")).toBe("fund2");
    expect(inferirSegmento(undefined, "1º Ano A")).toBe("fund1");
  });
});

import { lerRespostasLayers, planejarRespostas } from "./layers";

describe("respostas exportadas da Layers", () => {
  const M = [
    ["Destinatário", "Turma(s) do(s) destinatário(s)", "Usuário", "Nível de Acesso", "Enviado", "Visualizado", "Resposta", "Data da resposta", "Removido", "Dispositivo"],
    ["Ana Silva", "5º Ano A", "Mãe da Ana", "Responsável", "04/09/2026", "04/09/2026", "Sim", "05/09/2026", "-", "-"],
    ["Ana Silva", "5º Ano A", "Pai da Ana", "Responsável", "04/09/2026", "-", "-", "-", "-", "-"],
    ["Bruno Lima", "5º Ano A", "Mãe do Bruno", "Responsável", "04/09/2026", "05/09/2026", "Não", "06/09/2026", "-", "-"],
    ["Bruno Lima", "5º Ano A", "Pai do Bruno", "Responsável", "04/09/2026", "05/09/2026", "Sim", "09/09/2026", "-", "-"],
    ["Carla Souza", "5º Ano A", "Mãe da Carla", "Responsável", "04/09/2026", "-", "-", "-", "-", "-"],
    ["Davi Rocha", "6º Ano A", "Mãe do Davi", "Responsável", "04/09/2026", "07/09/2026", "Sim", "07/09/2026", "-", "-"],
  ];
  it("junta responsáveis e fica com a resposta mais recente", () => {
    const r = lerRespostasLayers(M)!;
    const por = Object.fromEntries(r.map((x) => [x.aluno, x]));
    expect(por["Ana Silva"]).toMatchObject({ resposta: "sim", data: "2026-09-05", respondidoPor: "Mãe da Ana", conflito: false });
    expect(por["Bruno Lima"]).toMatchObject({ resposta: "sim", data: "2026-09-09", conflito: true });
    expect(por["Carla Souza"].resposta).toBeNull();
  });
  it("planeja: pendentes recebem resposta, divergentes e fora do passeio são listados", () => {
    const al = (id: string, nome: string, turma: string) => ({ id, matricula: id, nome, turma_id: turma, responsavel: null, telefone: null, email: null, ativo: true });
    const alunos = [al("a", "Ana Silva", "t5"), al("b", "Bruno Lima", "t5"), al("c", "Carla Souza", "t5"), al("d", "Davi Rocha", "t6")];
    const parts = [part("pa", "pendente", { aluno_id: "a" }), part("pb", "nao", { aluno_id: "b" }), part("pc", "pendente", { aluno_id: "c" })];
    const plano = planejarRespostas(lerRespostasLayers(M)!, parts, alunos, new Map([["t5", "5º Ano A"], ["t6", "6º Ano A"]]));
    expect(plano.aplicar.map((i) => i.participacao!.id)).toEqual(["pa"]);
    expect(plano.divergentes.map((i) => i.participacao!.id)).toEqual(["pb"]);
    expect(plano.foraDoPasseio.map((i) => i.aluno.id)).toEqual(["d"]);
    expect(plano.semResposta).toBe(1);
  });
});

describe("impostos em R$ por aluno", () => {
  it("preço cobre o imposto fixo e a margem", () => {
    const p2 = { ...P, impostos_modo: "valor" as const, impostos_valor: 10, impostos_pct: 0 };
    const c = cenario(CUSTOS, p2, 40);
    const preco = precoParaMargem(c, p2, 10, false)!;
    const r = resultado(c, p2, preco);
    expect(r.impostos).toBeCloseTo(10 * c.pagantes, 6);
    expect(r.margem).toBeCloseTo(0.1, 6);
  });
});

describe("categorias e planos", () => {
  it("festa usa artigo feminino e horários de início/término", () => {
    const { texto, titulo } = comunicadoOficialPadrao({ ...PASSEIO, tipo: "festa", nome: "Festa Junina", local_embarque: "Quadra" });
    expect(titulo).toBe("Festa: Festa Junina");
    expect(termos("festa").do).toBe("da festa");
    expect(termos("evento").Nome).toBe("Evento"); // tipo antigo continua legível
    expect(texto).toContain("⏰ INÍCIO: 07h30");
    expect(texto).toContain("📍 LOCAL: Quadra");
    expect(texto).not.toContain("ônibus");
  });
  it("comunicado lista o preço de cada plano e pede o plano no SIM", () => {
    const planos = [
      { id: "a", passeio_id: "p", nome: "Semanal", descricao: "5 dias", dias: 5, valor: 450, mix_pct: 50, ordem: 0 },
      { id: "b", passeio_id: "p", nome: "Mensal", descricao: null, dias: 20, valor: 1500, mix_pct: 50, ordem: 1 },
    ];
    const { texto } = comunicadoOficialPadrao({ ...PASSEIO, tipo: "curso" }, planos);
    expect(texto).toContain("• Semanal (5 dias): R$");
    expect(texto).toContain("informe o plano escolhido (Semanal, Mensal)");
  });
  it("régua antecipa pendentes (3 e 1 dia antes do prazo) e lembra 3 dias antes do vencimento", () => {
    const chaves = reguaPadrao(PASSEIO, "2026-10-01").map((i) => i.chave);
    expect(chaves).toEqual(expect.arrayContaining(["prazo-3", "prazo-1", "prazo-0", "venc-3", "venc-0", "venc+1"]));
    const r = reguaPadrao(PASSEIO, "2026-10-01");
    expect(r.find((i) => i.chave === "prazo-3")!.data_prevista).toBe("2026-10-17");
    expect(r.find((i) => i.chave === "prazo-1")!.publico).toBe("pendentes");
  });
});

describe("taxas por forma de pagamento", () => {
  it("taxa da cobrança usa R$ fixo + % da forma", () => {
    expect(taxaDaCobranca("boleto", 200, TAXAS_PADRAO)).toBeCloseTo(3.5);
    expect(taxaDaCobranca("cartao_parcelado", 200, TAXAS_PADRAO)).toBeCloseTo(9);
    expect(taxaDaCobranca(null, 200, TAXAS_PADRAO)).toBe(0);
  });
  it("mix divide igualmente entre as formas aceitas", () => {
    const m = mixDasFormas(["boleto", "cartao_vista"], TAXAS_PADRAO);
    expect(m.map((x) => x.pct)).toEqual([50, 50]);
    expect(m[0].taxa_fixa).toBe(3.5);
    expect(m[1].taxa_pct).toBe(3.2);
  });
});

describe("planos e DRE", () => {
  const PL = [
    { id: "s", passeio_id: "p", nome: "Semanal", descricao: null, dias: 5, valor: null, mix_pct: 50, ordem: 0 },
    { id: "m", passeio_id: "p", nome: "Mensal", descricao: null, dias: 20, valor: null, mix_pct: 50, ordem: 1 },
  ];
  const C: CustoPasseio[] = [
    { id: "1", passeio_id: "p", categoria: "Monitor", descricao: null, tipo: "por_aluno_dia", valor_previsto: 10, capacidade: null, quantidade_realizada: null, valor_realizado: null, comprovante_url: null },
    { id: "2", passeio_id: "p", categoria: "Coordenação", descricao: null, tipo: "fixo", valor_previsto: 1250, capacidade: null, quantidade_realizada: null, valor_realizado: null, comprovante_url: null },
  ];
  const PP: ParametrosPrecificacao = { passeio_id: "p", ...PARAMETROS_PADRAO, gratuidades: 0, impostos_pct: 0, inadimplencia_pct: 0, min_acompanhantes: 0, alunos_por_acompanhante: 1000 };
  it("custo por plano = direto por dia + rateio por aluno-dia", () => {
    const l = precificarPlanos(C, PP, PL, 10);
    // 5 alunos × 5 dias + 5 × 20 = 125 aluno-dias; rateio 1250/125 = 10 por aluno-dia
    expect(l[0].custoPorPagante).toBeCloseTo(50 + 50, 6);
    expect(l[1].custoPorPagante).toBeCloseTo(200 + 200, 6);
    expect(l[1].sugestoes[1].preco!).toBeGreaterThan(l[0].sugestoes[1].preco!);
  });
  it("resultado dos planos soma receitas e fecha com o custo total", () => {
    const l = precificarPlanos(C, PP, PL, 10);
    const r = resultadoPlanos(l, PP, new Map([["s", 100], ["m", 400]]));
    expect(r.custoTotal).toBeCloseTo(2500, 6);
    expect(r.lucro).toBeCloseTo(0, 6);
  });
  it("Layers: resposta com nome do plano vira Sim + plano", () => {
    expect(interpretarResposta("Mensal", PL)).toEqual({ r: "sim", plano: "m" });
    expect(interpretarResposta("Sim - Semanal", PL)).toEqual({ r: "sim", plano: "s" });
    expect(interpretarResposta("Não", PL)).toEqual({ r: "nao", plano: null });
    expect(interpretarResposta("-", PL)).toBeNull();
  });
  it("cenários: pessimista tem menos alunos que o otimista", () => {
    const cs = cenariosComparados(C, PP, 100, 0, PL, new Map([["s", 100], ["m", 400]]));
    expect(cs.map((c) => c.nome)).toEqual(["Pessimista", "Realista", "Otimista"]);
    expect(cs[0].alunos).toBeLessThan(cs[2].alunos);
  });
  it("DRE soma recebido, isenções e custos por item", () => {
    const P2 = { ...PASSEIO, valor_final: 100 };
    const parts = [part("a", "sim"), part("b", "sim"), part("c", "nao")];
    const cobs = [cob("a", "pago", "2026-10-05", 100), cob("b", "isento", "2026-10-05", 100)];
    const dre = dreEvento(P2, parts, cobs, C.slice(1), PP);
    expect(dre.recebido).toBe(100);
    expect(dre.isencoes).toBe(100);
    expect(dre.custos.get("Coordenação")).toBe(1250);
    expect(somarDre([dre, dre]).recebido).toBe(200);
  });
});

import { perdeuSentido, disparosDoDia } from "./comunicados";
describe("avisos depois do evento", () => {
  const p = { data: "2026-11-12", status: "realizado" as const };
  const c = (chave: string, publico: string) => ({ id: chave, passeio_id: "x", chave, publico, status: "rascunho", data_prevista: "2026-11-10" }) as never;
  it("só a cobrança continua depois do evento", () => {
    expect(perdeuSentido(c("prazo-0", "pendentes"), p, "2026-11-13")).toBe(true);
    expect(perdeuSentido(c("orientacoes", "sim"), p, "2026-11-13")).toBe(true);
    expect(perdeuSentido(c("venc+1", "vencidos"), p, "2026-11-13")).toBe(false);
    expect(perdeuSentido(c("prazo-0", "pendentes"), p, "2026-11-12")).toBe(false);
    expect(perdeuSentido(c("prazo-0", "pendentes"), { ...p, prazo_confirmacao: "2026-11-05" }, "2026-11-06")).toBe(true);
    expect(disparosDoDia([c("prazo-0", "pendentes"), c("venc+1", "vencidos")], "2026-11-13", () => p).map((x: { chave: string }) => x.chave)).toEqual(["venc+1"]);
  });
});
