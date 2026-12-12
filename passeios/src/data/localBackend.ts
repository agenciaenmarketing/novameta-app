// Modo demonstração: banco em memória (persistido no localStorage) que imita as regras
// do Supabase — RLS por papel, guardas de passeio fechado, triggers e auditoria.
// A fonte da verdade das regras continua sendo supabase/migrations; mantenha os dois alinhados.
import type { Backend, Filtro, Usuario } from "./backend";
import type { Cobranca, NomeTabela, Papel, Participacao, Passeio, Tabelas } from "@/lib/types";
import { gerarSeed, DEMO_USUARIOS } from "./seed";
import { hojeISO, somarDias } from "@/lib/format";
import { uid } from "@/lib/utils";
import { PARAMETROS_PADRAO } from "@/lib/precificacao";

const CHAVE = "novameta-passeios-demo-v6";
const CHAVE_USUARIO = "novameta-passeios-demo-usuario";

type Banco = { [K in NomeTabela]: Tabelas[K][] };

const PK: Partial<Record<NomeTabela, string[]>> = {
  passeio_turmas: ["passeio_id", "turma_id"],
  parametros_precificacao: ["passeio_id"],
  configuracoes: ["chave"],
};
const pkDe = (t: NomeTabela) => PK[t] ?? ["id"];

function seedLocal(): Banco {
  const hoje = hojeISO();
  return gerarSeed({
    dia: (n) => somarDias(hoje, n),
    instante: (n, h = 9) => {
      const d = new Date();
      d.setDate(d.getDate() + n);
      d.setHours(h, 0, 0, 0);
      return d.toISOString();
    },
  }) as Banco;
}

function casa(linha: Record<string, unknown>, filtro?: Filtro): boolean {
  if (!filtro) return true;
  return Object.entries(filtro).every(([k, v]) => (Array.isArray(v) ? v.includes(linha[k] as never) : linha[k] === v));
}

const clonar = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

export function criarLocalBackend(): Backend {
  let banco: Banco;
  try {
    const salvo = localStorage.getItem(CHAVE);
    banco = salvo ? JSON.parse(salvo) : seedLocal();
  } catch {
    banco = seedLocal();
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
    const ativo = banco.profiles.find((p) => p.id === usuarioId)?.ativo;
    if (!ativo) return [];
    return banco.user_roles.filter((r) => r.user_id === usuarioId).map((r) => r.role);
  };
  const tem = (p: Papel) => papeis().includes(p);
  const dir = () => tem("direcao");
  const coordOuDir = () => tem("coordenacao") || dir();
  const finOuDir = () => tem("financeiro") || dir();
  const staff = () => papeis().length > 0;
  /** Professor sem outro papel: só enxerga e marca presença das próprias turmas. */
  const soProfessor = () => tem("professor") && !tem("coordenacao") && !tem("financeiro") && !tem("direcao");
  const turmasDoProfessor = () => new Set(banco.professor_turmas.filter((x) => x.user_id === usuarioId).map((x) => x.turma_id));

  const negar = (msg = "Sem permissão.") => {
    throw new Error(msg);
  };

  // ---------- RLS: leitura ----------
  function visivel<K extends NomeTabela>(t: K, l: Tabelas[K]): boolean {
    if (!staff()) return false;
    switch (t) {
      case "cobrancas": return finOuDir();
      case "custos_passeio":
      case "parametros_precificacao": return dir();
      case "audit_log": return dir();
      case "user_roles": return dir() || (l as Tabelas["user_roles"]).user_id === usuarioId;
      case "participacoes":
        if (coordOuDir() || (tem("financeiro") && (l as Participacao).resposta === "sim")) return true;
        return tem("professor") && (l as Participacao).resposta === "sim" && turmasDoProfessor().has((l as Participacao).turma_id ?? "");
      case "alunos": return !soProfessor() || turmasDoProfessor().has((l as Tabelas["alunos"]).turma_id ?? "");
      case "professor_turmas": return dir() || (l as Tabelas["professor_turmas"]).user_id === usuarioId;
      case "historico": return (l as Tabelas["historico"]).tipo === "resposta" ? coordOuDir() : finOuDir();
      default: return true;
    }
  }

  // ---------- RLS: escrita ----------
  function podeEscrever(t: NomeTabela, op: "insert" | "update" | "delete", antes?: any): boolean {
    switch (t) {
      case "participacoes":
        if (coordOuDir()) return true;
        return op === "update" && tem("professor") && turmasDoProfessor().has(antes?.turma_id ?? "");
      case "turmas": case "alunos": case "passeio_turmas": return coordOuDir();
      case "professor_turmas": return dir();
      case "passeios": return op === "insert" ? coordOuDir() : op === "delete" ? dir() : staff() && !soProfessor();
      case "cobrancas": return finOuDir();
      case "custos_passeio": case "parametros_precificacao": return dir();
      case "comunicados":
        if (coordOuDir()) return true;
        return op === "update" && tem("financeiro") && ["sim", "emitidos_nao_pagos", "vencidos"].includes(antes?.publico);
      case "profiles": return dir() || (op === "update" && antes?.id === usuarioId);
      case "user_roles": case "configuracoes": return dir();
      case "planos": return coordOuDir();
      case "audit_log": case "historico": return false;
    }
  }

  const passeioEditavel = (id: string) => {
    const p = banco.passeios.find((x) => x.id === id);
    return !!p && p.status !== "fechado" && p.status !== "cancelado";
  };

  function auditar(tabela: string, acao: string, antes: unknown, depois: unknown) {
    const ref = (depois ?? antes) as Record<string, unknown> | null;
    banco.audit_log.push({
      id: uid(), tabela, registro_id: String(ref?.id ?? ref?.passeio_id ?? ref?.chave ?? ""), acao,
      usuario_id: usuarioId, antes: antes ?? null, depois: depois ?? null, em: new Date().toISOString(),
    });
    if (banco.audit_log.length > 2000) banco.audit_log.splice(0, banco.audit_log.length - 2000);
  }

  // ---------- Triggers ----------
  function antesGravar(t: NomeTabela, op: "insert" | "update" | "delete", novo: any, antigo: any) {
    const filhoDePasseio = ["participacoes", "cobrancas", "custos_passeio", "parametros_precificacao", "comunicados", "passeio_turmas", "planos"];
    if (filhoDePasseio.includes(t)) {
      const pid = (novo ?? antigo).passeio_id;
      if (!passeioEditavel(pid)) negar("Passeio fechado: somente leitura.");
    }
    if (t === "passeios" && novo) {
      // Evento gratuito: valor zero e adesão liberada sem precificação (mesma regra da API).
      if (novo.gratuito) {
        novo.valor_final = 0;
        if (novo.status === "rascunho" || novo.status === "precificacao") novo.status = "aberto";
      } else novo.sem_custo = false;
      if (op === "update" && antigo?.gratuito && !novo.gratuito) {
        if (banco.participacoes.some((x) => x.passeio_id === antigo.id && x.resposta === "sim")) negar("Já há famílias com resposta Sim: o evento não pode deixar de ser gratuito.");
        novo.valor_final = null;
        if (novo.status === "aberto") novo.status = "precificacao";
      }
    }
    if (t === "passeios" && op === "update") {
      const o = antigo as Passeio, n = novo as Passeio;
      const mudouGratuito = !!o.gratuito !== !!n.gratuito;
      if ((o.status === "fechado" || o.status === "cancelado") && !dir()) negar(`Passeio ${o.status} está somente leitura. Só a Direção reabre.`);
      if (n.valor_final !== o.valor_final && !dir() && !mudouGratuito) negar("Só a Direção define o valor final.");
      if (n.status !== o.status && (n.status === "fechado" || n.status === "cancelado") && !dir()) negar("Só a Direção fecha ou cancela o passeio.");
      if (n.status !== o.status && n.status === "aberto" && (o.status === "rascunho" || o.status === "precificacao") && !dir() && !n.gratuito) negar("A Direção libera a adesão ao escolher o valor final.");
      if (n.status === "aberto" && n.valor_final == null) negar("Defina o valor final antes de abrir a adesão.");
      if (!coordOuDir()) {
        const { status: _a, ...ro } = o; const { status: _b, ...rn } = n;
        if (JSON.stringify(ro) !== JSON.stringify(rn)) negar("Financeiro não edita dados do passeio.");
        if (!["em_cobranca", "confirmado"].includes(n.status)) negar("Financeiro só move o passeio para Em cobrança/Confirmado.");
      }
      if (n.status === "fechado" && o.status !== "fechado") n.fechado_em = new Date().toISOString();
      if (n.status !== "fechado" && o.status === "fechado") n.fechado_em = null;
    }
    if (t === "participacoes" && op !== "delete") {
      const n = novo as Participacao, o = antigo as Participacao | undefined;
      if (op === "insert") {
        if (n.resposta === "pendente") n.respondido_em = null;
        else if (!n.respondido_em) n.respondido_em = new Date().toISOString();
      } else if (o && n.resposta !== o.resposta) {
        // Data informada (ex.: importação da Layers) prevalece; senão, agora.
        n.respondido_em = n.resposta === "pendente" ? null : n.respondido_em !== o.respondido_em && n.respondido_em ? n.respondido_em : new Date().toISOString();
      }
      if (o && !coordOuDir()) {
        const livres = ["presenca_ida", "presenca_volta", "checkin_em"];
        const mudou = Object.keys(n).some((k) => !livres.includes(k) && JSON.stringify((n as any)[k]) !== JSON.stringify((o as any)[k]));
        if (mudou) negar("Professor(a) só registra presença.");
      }
      if (n.resposta !== "nao") { n.motivo_nao = null; n.motivo_obs = n.resposta === "sim" ? null : n.motivo_obs; }
      if (n.resposta === "pendente") { n.canal_resposta = null; n.respondido_por = null; }
      n.autorizacao = n.resposta === "sim"; // responder "Sim" já vale como autorização
      if (n.resposta !== "sim") n.plano_id = null;
      if ((n.presenca_ida || n.presenca_volta) && !n.checkin_em) n.checkin_em = new Date().toISOString();
    }
    if (t === "planos" && op !== "delete" && !dir() && (op === "insert" ? novo.valor != null : novo.valor !== antigo.valor)) {
      negar("Só a Direção define o preço dos planos.");
    }
    if (t === "comunicados" && op === "update") {
      if (novo.status === "aprovado" && antigo.status !== "aprovado" && !dir()) negar("Só a Direção aprova comunicados.");
      if (novo.status === "aprovado" && antigo.status === "aprovado" && !dir() &&
          novo.texto !== antigo.texto) {
        Object.assign(novo, { status: "rascunho", aprovado_por: null, aprovado_em: null });
      }
      if (novo.status === "aprovado" && antigo.status !== "aprovado") Object.assign(novo, { aprovado_por: usuarioId, aprovado_em: new Date().toISOString() });
    }
    if (t === "profiles" && op === "update" && novo.ativo !== antigo.ativo && !dir()) negar("Só a Direção ativa ou desativa usuários.");
    if (t === "alunos" && op === "update") novo.updated_at = new Date().toISOString();
  }

  /** Quem registrou e trilha de mudanças de resposta e pagamento (espelha os triggers do banco). */
  function carimbar(t: NomeTabela, novo: any, antigo: any) {
    if (t === "participacoes" && (!antigo || novo.resposta !== antigo.resposta || novo.canal_resposta !== antigo.canal_resposta)) {
      if (usuarioId) novo.registrado_por = usuarioId;
      if (novo.resposta === "pendente") novo.origem_resposta = null;
    }
    if (t === "cobrancas" && (!antigo || novo.status !== antigo.status || novo.valor_pago !== antigo.valor_pago || novo.pago_em !== antigo.pago_em)) {
      if (usuarioId) novo.registrado_por = usuarioId;
    }
  }
  function historico(t: NomeTabela, novo: any, antigo: any) {
    const base = { id: uid(), passeio_id: novo.passeio_id, usuario_id: usuarioId, em: new Date().toISOString() };
    if (t === "participacoes" && ((!antigo && novo.resposta !== "pendente") || (antigo && novo.resposta !== antigo.resposta))) {
      banco.historico.push({ ...base, participacao_id: novo.id, tipo: "resposta", de: antigo?.resposta ?? null, para: novo.resposta, canal: novo.canal_resposta, origem: novo.origem_resposta, detalhe: novo.respondido_por });
    }
    if (t === "cobrancas" && ((!antigo && novo.status !== "nao_emitido") || (antigo && (novo.status !== antigo.status || novo.valor_pago !== antigo.valor_pago)))) {
      const det = novo.status === "pago" ? `R$ ${novo.valor_pago ?? novo.valor} em ${String(novo.pago_em ?? "").split("-").reverse().join("/")}` : null;
      banco.historico.push({ ...base, participacao_id: novo.participacao_id, tipo: "pagamento", de: antigo?.status ?? null, para: novo.status, canal: novo.canal_informacao, origem: novo.origem, detalhe: det });
    }
  }

  function depoisGravar(t: NomeTabela, novo: any) {
    if (t === "passeios" && novo?.gratuito) {
      banco.cobrancas = banco.cobrancas.map((c) => (c.passeio_id === novo.id && c.status === "nao_emitido" ? { ...c, status: "isento", valor: 0 } : c));
      return;
    }
    if (t !== "participacoes" || novo?.resposta !== "sim") return;
    const p = banco.passeios.find((x) => x.id === novo.passeio_id);
    if (p?.gratuito) {
      if (banco.cobrancas.some((c) => c.participacao_id === novo.id)) return;
      const c: Cobranca = {
        id: uid(), participacao_id: novo.id, passeio_id: novo.passeio_id, forma: null, valor: 0, parcelas: 1,
        emitido_em: null, vencimento: null, status: "isento", pago_em: null, valor_pago: null, taxa_real: null, observacoes: null,
        canal_informacao: null, registrado_por: null, origem: null,
      };
      banco.cobrancas.push(c);
      auditar("cobrancas", "insert", null, c);
      return;
    }
    const valor = banco.planos.find((x) => x.id === novo.plano_id)?.valor ?? p?.valor_final ?? null;
    const existente = banco.cobrancas.find((c) => c.participacao_id === novo.id);
    if (existente) {
      // Troca de plano: atualiza a cobrança ainda não emitida.
      if (existente.status === "nao_emitido" && valor != null && existente.valor !== valor) {
        const nova = { ...existente, valor };
        banco.cobrancas[banco.cobrancas.indexOf(existente)] = nova;
        auditar("cobrancas", "update", existente, nova);
      }
      return;
    }
    {
      const c: Cobranca = {
        id: uid(), participacao_id: novo.id, passeio_id: novo.passeio_id, forma: null, valor, parcelas: 1,
        emitido_em: null, vencimento: p?.vencimento_pagamento ?? null, status: "nao_emitido", pago_em: null, valor_pago: null, taxa_real: null, observacoes: null,
        canal_informacao: null, registrado_por: null, origem: null,
      };
      banco.cobrancas.push(c);
      auditar("cobrancas", "insert", null, c);
    }
  }

  const defaults: Partial<Record<NomeTabela, () => Record<string, unknown>>> = {
    participacoes: () => ({ plano_id: null, registrado_por: null, origem_resposta: null, canal_resposta: null, respondido_por: null, resposta: "pendente", motivo_nao: null, motivo_obs: null, respondido_em: null, autorizacao: false, observacoes: null, presenca_ida: false, presenca_volta: false, checkin_em: null, avulso: false }),
    cobrancas: () => ({ canal_informacao: null, registrado_por: null, origem: null, forma: null, valor: null, parcelas: 1, emitido_em: null, vencimento: null, status: "nao_emitido", pago_em: null, valor_pago: null, taxa_real: null, observacoes: null }),
    alunos: () => ({ ativo: true, responsavel: null, telefone: null, email: null, updated_at: new Date().toISOString() }),
    turmas: () => ({ ativo: true, professor: null, ano_letivo: new Date().getFullYear() }),
    planos: () => ({ descricao: null, dias: 1, valor: null, mix_pct: 0, ordem: 0 }),
    passeios: () => ({ tags: [], tipo: "passeio", chamada: null, nao_permitido: null, avisos: null, programacao: null, valor_inclui: null, politica_cancelamento: null, status: "rascunho", valor_final: null, aprendizados: null, fechado_em: null, gratuito: false, sem_custo: false, formas_pagamento: ["pix", "boleto"], parcelas_max: 1, lanche_incluso: false, meta_adesao: 80, minimo_alunos: 0, created_at: new Date().toISOString() }),
    parametros_precificacao: () => ({ ...PARAMETROS_PADRAO, preco_escolhido: null, justificativa: null }),
    comunicados: () => ({ status: "rascunho", ordem: 0, texto: "", aprovado_por: null, aprovado_em: null, enviado_por: null, enviado_em: null, publico: "todos", data_prevista: null }),
    custos_passeio: () => ({ descricao: null, capacidade: null, quantidade_realizada: null, valor_realizado: null, comprovante_url: null, valor_previsto: 0 }),
  };

  function inserirUm<K extends NomeTabela>(t: K, linha: Partial<Tabelas[K]>): Tabelas[K] {
    const pk = pkDe(t);
    const novo: any = { ...(defaults[t]?.() ?? {}), ...linha };
    if (pk[0] === "id" && !novo.id) novo.id = uid();
    if (!podeEscrever(t, "insert", novo)) negar();
    // unicidades relevantes
    const tab = banco[t] as any[];
    if (tab.some((l) => pk.every((k) => l[k] === novo[k]))) throw new Error(`Registro duplicado em ${t}.`);
    if (t === "participacoes" && tab.some((l) => l.passeio_id === novo.passeio_id && l.aluno_id === novo.aluno_id)) throw new Error("Aluno já está neste passeio.");
    if (t === "alunos" && tab.some((l) => l.matricula === novo.matricula)) throw new Error(`Matrícula ${novo.matricula} já cadastrada.`);
    if (t === "cobrancas" && tab.some((l) => l.participacao_id === novo.participacao_id)) throw new Error("Participação já tem cobrança.");
    antesGravar(t, "insert", novo, undefined);
    carimbar(t, novo, undefined);
    tab.push(novo);
    historico(t, novo, undefined);
    auditar(t, "insert", null, novo);
    depoisGravar(t, novo);
    return novo;
  }

  function atualizarUm<K extends NomeTabela>(t: K, atual: Tabelas[K], patch: Partial<Tabelas[K]>): Tabelas[K] {
    if (!visivel(t, atual) || !podeEscrever(t, "update", atual)) return atual; // RLS: some silenciosamente
    const novo: any = { ...atual, ...patch };
    antesGravar(t, "update", novo, atual);
    carimbar(t, novo, atual);
    const tab = banco[t] as any[];
    tab[tab.indexOf(atual)] = novo;
    historico(t, novo, atual);
    auditar(t, "update", atual, novo);
    if ((t === "participacoes" && ((atual as any).resposta !== novo.resposta || (atual as any).plano_id !== novo.plano_id)) || (t === "passeios" && (novo as any).gratuito && !(atual as any).gratuito)) depoisGravar(t, novo);
    return novo;
  }

  const emitir = () => ouvintes.forEach((cb) => cb());

  const backend: Backend = {
    modo: "demo",

    async select(t, filtro) {
      return clonar((banco[t] as any[]).filter((l) => casa(l, filtro) && visivel(t, l)));
    },
    async insert(t, linhas) {
      const snapshot = JSON.stringify(banco);
      try {
        const out = linhas.map((l) => inserirUm(t, l));
        salvar();
        return clonar(out);
      } catch (e) {
        banco = JSON.parse(snapshot);
        throw e;
      }
    },
    async update(t, filtro, patch) {
      const snapshot = JSON.stringify(banco);
      try {
        const alvos = (banco[t] as any[]).filter((l) => casa(l, filtro));
        const out = alvos.map((a) => atualizarUm(t, a, patch)).filter((x, i) => x !== alvos[i] || false);
        salvar();
        return clonar(out);
      } catch (e) {
        banco = JSON.parse(snapshot);
        throw e;
      }
    },
    async upsert(t, linhas, onConflict) {
      const cols = onConflict.split(",").map((s) => s.trim());
      const snapshot = JSON.stringify(banco);
      try {
        const out = linhas.map((l: any) => {
          const atual = (banco[t] as any[]).find((x) => cols.every((c) => x[c] === l[c]));
          return atual ? atualizarUm(t, atual, l) : inserirUm(t, l);
        });
        salvar();
        return clonar(out);
      } catch (e) {
        banco = JSON.parse(snapshot);
        throw e;
      }
    },
    async remove(t, filtro) {
      const snapshot = JSON.stringify(banco);
      try {
        const tab = banco[t] as any[];
        const alvos = tab.filter((l) => casa(l, filtro) && visivel(t, l) && podeEscrever(t, "delete", l));
        for (const a of alvos) {
          if (t !== "passeios") antesGravar(t, "delete", undefined, a);
          tab.splice(tab.indexOf(a), 1);
          auditar(t, "delete", a, null);
          // cascatas principais
          if (t === "planos") banco.participacoes = banco.participacoes.map((x) => (x.plano_id === a.id ? { ...x, plano_id: null } : x));
          if (t === "participacoes") banco.cobrancas = banco.cobrancas.filter((c) => c.participacao_id !== a.id);
          if (t === "passeios") {
            for (const filho of ["participacoes", "cobrancas", "custos_passeio", "parametros_precificacao", "comunicados", "passeio_turmas", "historico", "planos"] as NomeTabela[]) {
              (banco as any)[filho] = (banco[filho] as any[]).filter((x) => x.passeio_id !== a.id);
            }
          }
        }
        salvar();
      } catch (e) {
        banco = JSON.parse(snapshot);
        throw e;
      }
    },

    async gerarParticipacoes(passeioId) {
      if (!coordOuDir()) negar();
      if (!passeioEditavel(passeioId)) negar("Passeio fechado: somente leitura.");
      const turmas = new Set(banco.passeio_turmas.filter((pt) => pt.passeio_id === passeioId).map((pt) => pt.turma_id));
      let n = 0;
      for (const a of banco.alunos) {
        if (!a.ativo || !a.turma_id || !turmas.has(a.turma_id)) continue;
        if (banco.participacoes.some((p) => p.passeio_id === passeioId && p.aluno_id === a.id)) continue;
        inserirUm("participacoes", { passeio_id: passeioId, aluno_id: a.id, turma_id: a.turma_id });
        n++;
      }
      salvar();
      return n;
    },
    async statusPagamento(passeioId) {
      if (!staff()) return [];
      return banco.cobrancas.filter((c) => c.passeio_id === passeioId).map((c) => ({ participacao_id: c.participacao_id, pago: c.status === "pago" || c.status === "isento" }));
    },
    async marcarComunicadoEnviado(id) {
      if (!staff()) negar();
      const c = banco.comunicados.find((x) => x.id === id);
      if (!c) negar("Comunicado não encontrado.");
      if (c!.chave === "oficial" && c!.status !== "aprovado") negar("O comunicado oficial precisa ser aprovado pela Direção antes do envio.");
      if (!passeioEditavel(c!.passeio_id)) negar("Passeio fechado: somente leitura.");
      const novo = { ...c!, status: "enviado" as const, enviado_por: usuarioId, enviado_em: new Date().toISOString() };
      banco.comunicados[banco.comunicados.indexOf(c!)] = novo;
      auditar("comunicados", "update", c, novo);
      salvar();
    },

    async dispensarComunicado(id) {
      if (!staff()) negar();
      const c = banco.comunicados.find((x) => x.id === id);
      if (!c) negar("Comunicado não encontrado.");
      if (c!.chave === "oficial") negar("O comunicado oficial não pode ser dispensado.");
      if (!passeioEditavel(c!.passeio_id)) negar("Passeio fechado: somente leitura.");
      const novo = { ...c!, status: "dispensado" as const, enviado_por: usuarioId, enviado_em: new Date().toISOString() };
      banco.comunicados[banco.comunicados.indexOf(c!)] = novo;
      auditar("comunicados", "update", c, novo);
      salvar();
    },

    async ia() {
      return null; // modo demo usa textos-padrão e insights por regras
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
    async definirSenha() {
      /* modo demo: sem senha */
    },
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
      const id = uid();
      banco.profiles.push({ id, nome, email, ativo: true, created_at: new Date().toISOString() });
      banco.user_roles.push({ id: uid(), user_id: id, role: papel });
      auditar("profiles", "insert", null, { id, nome, email, papel });
      salvar();
      return id;
    },
    async definirPapeis(userId, novos) {
      if (!dir()) negar("Somente a Direção gerencia usuários.");
      if (userId === usuarioId && !novos.includes("direcao")) negar("Você não pode remover o próprio papel de Direção.");
      const antes = banco.user_roles.filter((r) => r.user_id === userId);
      banco.user_roles = banco.user_roles.filter((r) => r.user_id !== userId).concat(novos.map((role) => ({ id: uid(), user_id: userId, role })));
      auditar("user_roles", "update", antes, novos);
      salvar();
    },
    async excluirUsuario(userId) {
      if (!dir()) negar("Somente a Direção gerencia usuários.");
      if (userId === usuarioId) negar("Você não pode apagar a sua própria conta.");
      banco.profiles = banco.profiles.filter((p) => p.id !== userId);
      banco.user_roles = banco.user_roles.filter((r) => r.user_id !== userId);
      banco.professor_turmas = banco.professor_turmas.filter((x) => x.user_id !== userId);
      salvar();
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
      banco = seedLocal();
      salvar();
      emitir();
    },
  };
  return backend;
}

export { DEMO_USUARIOS };
