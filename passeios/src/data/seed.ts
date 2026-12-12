// Dados fictícios determinísticos: 3 turmas, 60 alunos, 1 passeio em andamento (+1 fechado para comparação).
// Usado pelo modo demonstração e por scripts/gerar-seed.ts (supabase/seed.sql).
import type {
  Aluno, Cobranca, Comunicado, CustoPasseio, FormaPagamento, ParametrosPrecificacao, Participacao, Passeio,
  PasseioTurma, Plano, Profile, Tabelas, Turma, UserRole,
} from "@/lib/types";
import { PARAMETROS_PADRAO, TAXAS_PADRAO } from "@/lib/precificacao";
import { comunicadoOficialPadrao, reguaPadrao, textoLembretePadrao } from "@/lib/comunicados";

/** Datas relativas: o modo demo usa a data de hoje; o seed SQL usa current_date. */
export interface Relogio {
  dia(offset: number): string; // yyyy-mm-dd
  instante(offsetDias: number, hora?: number): string; // ISO
}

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

const NOMES = ["Ana", "Bruno", "Carla", "Davi", "Eduarda", "Felipe", "Gabriela", "Heitor", "Isabela", "João", "Larissa", "Lucas", "Manuela", "Miguel", "Nicole", "Otávio", "Pedro", "Rafaela", "Samuel", "Sofia", "Theo", "Valentina", "Arthur", "Beatriz", "Caio", "Helena", "Enzo", "Laura", "Gustavo", "Alice"];
const SOBRENOMES = ["Silva", "Santos", "Oliveira", "Souza", "Lima", "Pereira", "Costa", "Ferreira", "Almeida", "Ribeiro", "Carvalho", "Gomes", "Martins", "Rocha", "Barbosa", "Araújo", "Melo", "Cardoso"];
const RESPONSAVEIS = ["Mariana", "Ricardo", "Patrícia", "Fernando", "Juliana", "Marcelo", "Camila", "Rodrigo", "Aline", "Paulo", "Renata", "André"];
const OBS = ["Alergia a amendoim", "Usa bombinha (asma)", "Toma medicação às 12h", "Intolerância à lactose", "Enjoo em viagem"];

export const DEMO_USUARIOS: { profile: Profile; papel: UserRole["role"] }[] = [
  { profile: { id: "00000000-0000-4000-8000-000000000001", nome: "Marta Coordenação", email: "coordenacao@colegionovameta.com.br", ativo: true }, papel: "coordenacao" },
  { profile: { id: "00000000-0000-4000-8000-000000000002", nome: "Sérgio Financeiro", email: "financeiro@colegionovameta.com.br", ativo: true }, papel: "financeiro" },
  { profile: { id: "00000000-0000-4000-8000-000000000003", nome: "Helena Direção", email: "direcao@colegionovameta.com.br", ativo: true }, papel: "direcao" },
  { profile: { id: "00000000-0000-4000-8000-000000000004", nome: "Cláudia Professora", email: "professora@colegionovameta.com.br", ativo: true }, papel: "professor" },
];

export function gerarSeed(relogio: Relogio): { [K in keyof Tabelas]: Tabelas[K][] } {
  const rnd = prng(20261008);
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  let n = 0;
  const id = (prefixo: string) => {
    n++;
    const hex = n.toString(16).padStart(12, "0");
    return `${prefixo}-0000-4000-8000-${hex}`;
  };
  const anoLetivo = Number(relogio.dia(0).slice(0, 4));

  const turmas: Turma[] = [
    { id: id("10000000"), nome: "5º Ano A", segmento: "fund1", ano_letivo: anoLetivo, professor: "Profª. Cláudia Mendes", ativo: true },
    { id: id("10000000"), nome: "6º Ano A", segmento: "fund2", ano_letivo: anoLetivo, professor: "Prof. Roberto Nunes", ativo: true },
    { id: id("10000000"), nome: "7º Ano A", segmento: "fund2", ano_letivo: anoLetivo, professor: "Profª. Daniela Prado", ativo: true },
  ];

  const alunos: Aluno[] = [];
  const usados = new Set<string>();
  turmas.forEach((t, ti) => {
    for (let i = 0; i < 20; i++) {
      let nome = "";
      do nome = `${pick(NOMES)} ${pick(SOBRENOMES)} ${pick(SOBRENOMES)}`; while (usados.has(nome));
      usados.add(nome);
      const sobrenome = nome.split(" ").slice(-1)[0];
      const resp = `${pick(RESPONSAVEIS)} ${sobrenome}`;
      const tel = `(11) 9${String(8000 + Math.floor(rnd() * 1999)).padStart(4, "0")}-${String(Math.floor(rnd() * 9999)).padStart(4, "0")}`;
      alunos.push({
        id: id("20000000"),
        matricula: String(2026000 + ti * 100 + i + 1),
        nome,
        turma_id: t.id,
        responsavel: resp,
        telefone: tel,
        email: `${resp.split(" ")[0].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")}.${sobrenome.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")}${i}@email.com`,
        ativo: true,
      });
    }
  });

  // ---------------- Passeio em andamento ----------------
  const atual: Passeio = {
    id: id("30000000"),
    tipo: "passeio",
    nome: "Wet'n Wild",
    destino: "Wet'n Wild — Itupeva/SP",
    chamada: "Um dia de muita diversão, aventura e momentos inesquecíveis!",
    objetivo: "Um dia especial para os alunos aproveitarem muito, com segurança, diversão e muitas lembranças boas, fortalecendo a convivência entre as turmas.",
    data: relogio.dia(20),
    hora_saida: "08:00",
    hora_retorno: "19:00",
    programacao: null,
    valor_inclui: "Transporte de ônibus\nIngresso para o parque",
    politica_cancelamento: null,
    local_embarque: "Portão principal do colégio",
    prazo_confirmacao: relogio.dia(3),
    vencimento_pagamento: relogio.dia(8),
    formas_pagamento: ["boleto"],
    parcelas_max: 1,
    o_que_levar: "Chinelo\nTroca de roupa para depois das piscinas\nSacola para guardar a roupa molhada\nPente ou escova de cabelo\nProtetor solar\nToalha",
    uniforme: "Meninas: maiô ou biquíni\nMeninos: sunga ou shorts de tactel sem zíper\nRecomendamos que os alunos já saiam de casa com a roupa de banho por baixo e utilizem chinelos.",
    lanche_incluso: false,
    lanche_obs: "1 pacote grande de salgadinho\n1 sanduíche\n1 pacote de bolacha\n1 fruta\n1 refrigerante ou suco de até 600 ml\n1 garrafinha de água\nO aluno também poderá levar dinheiro para comprar alimentos e bebidas na lanchonete do parque.",
    nao_permitido: "Isopor ou caixas térmicas\nGarrafas térmicas\nTalheres\nPotes plásticos e marmitas\nObjetos que possam oferecer risco\nCaixas de som\nDrones ou equipamentos de voo",
    avisos: "Em caso de chuva forte, alguns equipamentos poderão ficar temporariamente inoperantes. O passeio não terá direito a repetição.\nO parque e o Colégio Nova Meta não se responsabilizam por objetos perdidos (celulares, carteiras, dinheiro, roupas ou calçados).\nGuarda-volumes: armários para locação por R$ 40,00, pagos à parte (é necessário apresentar o RG).\nNeste dia não haverá aula para os alunos que não participarão do passeio.",
    contato_responsavel: "Coordenação Pedagógica, pela agenda digital",
    meta_adesao: 80,
    minimo_alunos: 35,
    valor_final: 202,
    status: "em_cobranca",
    aprendizados: null,
    fechado_em: null,
    tags: ["fim de ano"],
  };

  // ---------------- Passeio anterior (fechado) ----------------
  const anterior: Passeio = {
    ...atual,
    id: id("30000000"),
    nome: "Zoológico de São Paulo",
    chamada: "Uma aventura pela vida selvagem!",
    nao_permitido: null,
    avisos: null,
    formas_pagamento: ["pix", "boleto"],
    valor_inclui: "Transporte, ingresso e lanche",
    o_que_levar: "Garrafinha de água\nBoné e protetor solar",
    uniforme: "Camiseta do colégio",
    lanche_incluso: true,
    lanche_obs: "lanche servido no parque",
    destino: "Zoológico de São Paulo — São Paulo/SP",
    objetivo: "Estudo de biomas e cadeias alimentares.",
    data: relogio.dia(-120),
    prazo_confirmacao: relogio.dia(-140),
    vencimento_pagamento: relogio.dia(-135),
    valor_final: 120,
    status: "fechado",
    aprendizados: "Saída às 7h foi apertada para o 5º ano; prever 1 acompanhante a mais. Lanche do local foi caro — negociar pacote.",
    fechado_em: relogio.instante(-115),
    meta_adesao: 75,
    tags: ["ciências"],
  };

  // ---------------- Curso de férias (planos) ----------------
  const curso: Passeio = {
    ...atual,
    id: id("30000000"),
    tipo: "curso",
    nome: "Curso de Férias",
    destino: "Colégio Nova Meta",
    chamada: "Férias com muita diversão, oficinas e novas amizades!",
    objetivo: "Oficinas de arte, esportes, culinária e ciências durante as férias, com monitores do colégio.",
    data: relogio.dia(40),
    hora_saida: "08:00",
    hora_retorno: "12:00",
    valor_inclui: "Oficinas e materiais\nLanche da manhã\nMonitores do colégio",
    local_embarque: "Entrada do colégio",
    prazo_confirmacao: relogio.dia(12),
    vencimento_pagamento: relogio.dia(18),
    formas_pagamento: ["pix", "boleto", "cartao_parcelado"],
    parcelas_max: 3,
    o_que_levar: "Garrafinha de água\nRoupa confortável\nTênis",
    uniforme: "Camiseta do colégio",
    lanche_incluso: true,
    lanche_obs: "Lanche da manhã servido no colégio",
    nao_permitido: null,
    avisos: null,
    meta_adesao: 40,
    minimo_alunos: 15,
    valor_final: 450,
    status: "aberto",
    tags: ["férias"],
  };
  const plano = (nome: string, descricao: string, dias: number, valor: number, mix: number, ordem: number): Plano => ({
    id: id("80000000"), passeio_id: curso.id, nome, descricao, dias, valor, mix_pct: mix, ordem,
  });
  const planos: Plano[] = [
    plano("Semanal", "5 dias", 5, 450, 40, 0),
    plano("Quinzenal", "10 dias", 10, 820, 35, 1),
    plano("Mensal", "20 dias", 20, 1500, 25, 2),
  ];

  const passeio_turmas: PasseioTurma[] = [];
  for (const t of turmas.slice(0, 2)) passeio_turmas.push({ passeio_id: curso.id, turma_id: t.id });
  for (const p of [atual, anterior]) for (const t of turmas) passeio_turmas.push({ passeio_id: p.id, turma_id: t.id });

  // Adesão alvo por turma para o semáforo ficar interessante: 5ºA alta, 6ºA média, 7ºA baixa.
  const perfil = [
    { sim: 0.85, nao: 0.1 },
    { sim: 0.65, nao: 0.15 },
    { sim: 0.45, nao: 0.25 },
  ];
  const participacoes: Participacao[] = [];
  const cobrancas: Cobranca[] = [];
  const formas: FormaPagamento[] = ["pix", "pix", "boleto", "cartao_parcelado"];
  const motivos = ["valor", "valor", "data", "compromisso", "saude", "seguranca", "transporte", "interesse", "outro"] as const;

  alunos.forEach((a, idx) => {
    const ti = turmas.findIndex((t) => t.id === a.turma_id);
    const pos = idx % 20;
    const prf = perfil[ti];
    const resposta = pos < Math.round(prf.sim * 20) ? "sim" : pos < Math.round((prf.sim + prf.nao) * 20) ? "nao" : "pendente";
    const p: Participacao = {
      id: id("40000000"),
      passeio_id: atual.id,
      aluno_id: a.id,
      turma_id: a.turma_id,
      resposta,
      motivo_nao: resposta === "nao" && rnd() < 0.6 ? pick([...motivos]) : null, // motivo só quando a família informa
      motivo_obs: null,
      respondido_em: resposta === "pendente" ? null : relogio.instante(-Math.floor(rnd() * 10), 8 + Math.floor(rnd() * 10)),
      autorizacao: resposta === "sim", // responder "Sim" já vale como autorização
      observacoes: rnd() < 0.12 ? pick(OBS) : null,
      presenca_ida: false,
      presenca_volta: false,
      checkin_em: null,
      avulso: false,
      canal_resposta: resposta === "pendente" ? null : pick(["comunicado", "comunicado", "comunicado", "layers_atendimento", "telefone", "pessoalmente"] as const),
      respondido_por: null,
      registrado_por: null,
      origem_resposta: resposta === "pendente" ? null : "layers",
      plano_id: null,
    };
    participacoes.push(p);
    if (resposta === "sim") {
      const r = rnd();
      const forma = pick(formas);
      const base: Cobranca = {
        id: id("50000000"), participacao_id: p.id, passeio_id: atual.id, forma: null, valor: 202, parcelas: 1,
        emitido_em: null, vencimento: atual.vencimento_pagamento, status: "nao_emitido", pago_em: null, valor_pago: null, taxa_real: null, observacoes: null,
        canal_informacao: null, registrado_por: null, origem: null,
      };
      if (r < 0.55) {
        Object.assign(base, { forma, parcelas: forma === "cartao_parcelado" ? 3 : 1, emitido_em: relogio.dia(-6), status: "pago", pago_em: relogio.dia(-Math.floor(rnd() * 5)), valor_pago: 202 });
      } else if (r < 0.7) {
        // boletos emitidos com vencimento antecipado (já vencidos)
        Object.assign(base, { forma: "boleto", emitido_em: relogio.dia(-8), vencimento: relogio.dia(-2), status: "emitido" });
      } else if (r < 0.88) {
        Object.assign(base, { forma, emitido_em: relogio.dia(-3), status: "emitido" });
      } else if (r < 0.92) {
        Object.assign(base, { status: "isento", observacoes: "Bolsista integral" });
      }
      cobrancas.push(base);
    }
  });

  // Passeio anterior: 72% Sim, quase todos pagos e presentes.
  alunos.forEach((a, idx) => {
    const r = rnd();
    const resposta = r < 0.72 ? "sim" : r < 0.92 ? "nao" : "pendente";
    const presente = resposta === "sim" && rnd() < 0.95;
    const p: Participacao = {
      id: id("40000000"), passeio_id: anterior.id, aluno_id: a.id, turma_id: a.turma_id, resposta,
      motivo_nao: resposta === "nao" ? pick([...motivos]) : null, motivo_obs: null,
      respondido_em: resposta === "pendente" ? null : relogio.instante(-150 + Math.floor(rnd() * 10)),
      autorizacao: resposta === "sim", observacoes: null, presenca_ida: presente, presenca_volta: presente,
      checkin_em: presente ? relogio.instante(-120, 7) : null, avulso: false,
      canal_resposta: resposta === "pendente" ? null : "comunicado", respondido_por: null, registrado_por: null, origem_resposta: resposta === "pendente" ? null : "layers",
      plano_id: null,
    };
    participacoes.push(p);
    if (resposta === "sim") {
      const pago = presente || rnd() < 0.5;
      cobrancas.push({
        id: id("50000000"), participacao_id: p.id, passeio_id: anterior.id, forma: "pix", valor: 120, parcelas: 1,
        emitido_em: relogio.dia(-142), vencimento: anterior.vencimento_pagamento, status: pago ? "pago" : "emitido",
        pago_em: pago ? relogio.dia(-136) : null, valor_pago: pago ? 120 : null, taxa_real: pago ? 0 : null, observacoes: null,
        canal_informacao: null, registrado_por: null, origem: pago ? "sophia" : null,
      });
    }
    void idx;
  });

  // Curso de férias: 5º e 6º ano, respostas chegando.
  alunos.filter((a) => a.turma_id === turmas[0].id || a.turma_id === turmas[1].id).forEach((a) => {
    const r = rnd();
    const resposta = r < 0.35 ? "sim" : r < 0.5 ? "nao" : "pendente";
    const pl = resposta === "sim" ? planos[r < 0.15 ? 0 : r < 0.28 ? 1 : 2] : null;
    const p: Participacao = {
      id: id("40000000"), passeio_id: curso.id, aluno_id: a.id, turma_id: a.turma_id, resposta,
      motivo_nao: resposta === "nao" && rnd() < 0.5 ? "data" : null, motivo_obs: null,
      respondido_em: resposta === "pendente" ? null : relogio.instante(-Math.floor(rnd() * 4), 10),
      autorizacao: resposta === "sim", observacoes: null, presenca_ida: false, presenca_volta: false, checkin_em: null, avulso: false,
      canal_resposta: resposta === "pendente" ? null : pick(["comunicado", "comunicado", "whatsapp"] as const), respondido_por: null, registrado_por: null,
      origem_resposta: resposta === "pendente" ? null : "layers", plano_id: pl?.id ?? null,
    };
    participacoes.push(p);
    if (pl) {
      cobrancas.push({
        id: id("50000000"), participacao_id: p.id, passeio_id: curso.id, forma: null, valor: pl.valor, parcelas: 1,
        emitido_em: null, vencimento: curso.vencimento_pagamento, status: "nao_emitido", pago_em: null, valor_pago: null, taxa_real: null, observacoes: null,
        canal_informacao: null, registrado_por: null, origem: null,
      });
    }
  });

  const custo = (passeio: Passeio, categoria: string, tipo: CustoPasseio["tipo"], valor: number, extra: Partial<CustoPasseio> = {}): CustoPasseio => ({
    id: id("60000000"), passeio_id: passeio.id, categoria, descricao: null, tipo, valor_previsto: valor, capacidade: null,
    quantidade_realizada: null, valor_realizado: null, comprovante_url: null, ...extra,
  });
  const custos_passeio: CustoPasseio[] = [
    custo(atual, "Ônibus 46 lugares", "por_veiculo", 1850, { capacidade: 46 }),
    custo(atual, "Ingresso", "por_aluno", 120),
    custo(atual, "Seguro viagem", "por_aluno", 4.5),
    custo(atual, "Ingresso acompanhante", "por_acompanhante", 120),
    custo(anterior, "Ônibus 46 lugares", "por_veiculo", 1700, { capacidade: 46, valor_realizado: 3400 }),
    custo(anterior, "Ingresso", "por_aluno", 30, { valor_realizado: 1230 }),
    custo(anterior, "Lanche", "por_aluno", 20, { valor_realizado: 950 }),
    custo(anterior, "Seguro viagem", "por_aluno", 4, { valor_realizado: 172 }),
    custo(anterior, "Lanche acompanhante", "por_acompanhante", 20, { valor_realizado: 100 }),
    custo(curso, "Monitores", "por_aluno_dia", 22),
    custo(curso, "Material das oficinas", "por_aluno_dia", 8),
    custo(curso, "Lanche da manhã", "por_aluno_dia", 9),
    custo(curso, "Seguro", "por_aluno", 6),
    custo(curso, "Coordenação do curso", "fixo", 3000),
  ];

  const parametros_precificacao: ParametrosPrecificacao[] = [
    { passeio_id: atual.id, ...PARAMETROS_PADRAO, adesao_estimada: 75 },
    { passeio_id: anterior.id, ...PARAMETROS_PADRAO, adesao_estimada: 70 },
    { passeio_id: curso.id, ...PARAMETROS_PADRAO, adesao_estimada: 40, gratuidades: 0 },
  ];

  const comunicados: Comunicado[] = [];
  const hoje = relogio.dia(0);
  for (const p of [atual, anterior, curso]) {
    const abertura = p === atual ? relogio.dia(-10) : p === curso ? relogio.dia(-4) : relogio.dia(-150);
    for (const item of reguaPadrao(p, abertura)) {
      const oficial = item.chave === "oficial" ? comunicadoOficialPadrao(p, p === curso ? planos : []) : null;
      const passado = p === anterior || (item.data_prevista != null && item.data_prevista < hoje);
      const diretor = DEMO_USUARIOS[2].profile.id;
      comunicados.push({
        id: id("70000000"), passeio_id: p.id, chave: item.chave, titulo: oficial?.titulo ?? item.titulo,
        publico: item.publico, data_prevista: item.data_prevista,
        texto: oficial?.texto ?? textoLembretePadrao(item.chave, p),
        status: passado ? "enviado" : item.chave === "oficial" ? "aprovado" : "rascunho",
        ordem: item.ordem,
        aprovado_por: item.chave === "oficial" ? diretor : null,
        aprovado_em: item.chave === "oficial" ? relogio.instante(p === atual ? -11 : p === curso ? -5 : -151) : null,
        enviado_por: passado ? DEMO_USUARIOS[0].profile.id : null,
        enviado_em: passado && item.data_prevista ? relogio.instante(0) : null,
      });
    }
  }

  return {
    profiles: DEMO_USUARIOS.map((u) => u.profile),
    user_roles: DEMO_USUARIOS.map((u, i) => ({ id: `00000000-0000-4000-9000-00000000000${i + 1}`, user_id: u.profile.id, role: u.papel })),
    configuracoes: [
      { chave: "escola", valor: { nome: "Colégio Nova Meta", cor_primaria: "#fff200", cor_secundaria: "#242021" } },
      { chave: "semaforo", valor: { faixa_amarela: 15 } },
      { chave: "taxas_pagamento", valor: TAXAS_PADRAO },
    ],
    turmas,
    alunos,
    passeios: [atual, anterior, curso],
    planos,
    passeio_turmas,
    participacoes,
    cobrancas,
    custos_passeio,
    parametros_precificacao,
    comunicados,
    audit_log: [],
    // A professora de demonstração faz a presença só do 5º Ano A.
    professor_turmas: [{ user_id: DEMO_USUARIOS[3].profile.id, turma_id: turmas[0].id }],
    historico: [],
  };
}
