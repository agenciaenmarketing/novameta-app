// Comunicados às famílias pela agenda digital (Layers): comunicado oficial e régua de lembretes.
import type { Comunicado, Papel, Participacao, Passeio, Plano, PublicoDisparo, StatusCobrancaEfetivo } from "./types";
import { data, moeda, somarDias } from "./format";
import { termos } from "./termos";
import { FORMAS } from "./rotulos";

export const ASSINATURA = "Coordenação Pedagógica – Colégio Nova Meta";

export type FaseRegua = "adesao" | "cobranca" | "logistica" | "pos";

export const FASES: Record<FaseRegua, { titulo: string; descricao: string }> = {
  adesao: { titulo: "Respostas", descricao: "Lembretes para quem ainda não respondeu" },
  cobranca: { titulo: "Pagamento", descricao: "Vencimento e atraso" },
  logistica: { titulo: "Preparação e dia", descricao: "Orientações finais e do dia" },
  pos: { titulo: "Pós", descricao: "Encerramento" },
};

export interface ItemRegua {
  chave: string;
  titulo: string;
  publico: PublicoDisparo;
  data_prevista: string | null;
  ordem: number;
  fase: FaseRegua;
  responsavel: Papel;
  objetivo: string;
}

/** Chaves da régua padrão (outras chaves antigas não enviadas são removidas ao recalcular). */
export const CHAVES_REGUA = ["oficial", "resposta+7", "prazo-3", "prazo-1", "prazo-0", "venc-3", "venc-0", "venc+1", "orientacoes", "dia"];

/**
 * Régua padrão derivada das datas. `abertura` = dia do comunicado oficial (D0).
 * Cada lembrete vai só para quem ainda precisa agir.
 */
export function reguaPadrao(p: Passeio, abertura: string): ItemRegua[] {
  const t = termos(p.tipo);
  const itens: Omit<ItemRegua, "ordem">[] = [
    { chave: "oficial", titulo: `Comunicado oficial ${t.do}`, publico: "todos", data_prevista: abertura, fase: "adesao", responsavel: "coordenacao", objetivo: `Apresentar ${t.o} e abrir as respostas.` },
    { chave: "resposta+7", titulo: "Lembrete: 7 dias do comunicado", publico: "pendentes", data_prevista: somarDias(abertura, 7), fase: "adesao", responsavel: "coordenacao", objetivo: "Reforçar o convite para quem ainda não respondeu." },
  ];
  if (p.prazo_confirmacao) {
    itens.push(
      { chave: "prazo-3", titulo: "Faltam 3 dias para responder", publico: "pendentes", data_prevista: somarDias(p.prazo_confirmacao, -3), fase: "adesao", responsavel: "coordenacao", objetivo: "Antecipar quem ainda não respondeu." },
      { chave: "prazo-1", titulo: "Amanhã é o último dia de respostas", publico: "pendentes", data_prevista: somarDias(p.prazo_confirmacao, -1), fase: "adesao", responsavel: "coordenacao", objetivo: "Penúltimo aviso para quem não respondeu." },
    );
    itens.push({ chave: "prazo-0", titulo: "Hoje é o último dia de respostas", publico: "pendentes", data_prevista: p.prazo_confirmacao, fase: "adesao", responsavel: "coordenacao", objetivo: "Último aviso para responder SIM ou NÃO." });
  }
  if (p.vencimento_pagamento && !p.gratuito) {
    itens.push(
      { chave: "venc-3", titulo: "Pagamento vence em 3 dias", publico: "emitidos_nao_pagos", data_prevista: somarDias(p.vencimento_pagamento, -3), fase: "cobranca", responsavel: "financeiro", objetivo: "Lembrar quem confirmou e ainda não pagou." },
      { chave: "venc-0", titulo: "Hoje é o último dia para pagar", publico: "emitidos_nao_pagos", data_prevista: p.vencimento_pagamento, fase: "cobranca", responsavel: "financeiro", objetivo: "Aviso no dia do vencimento para quem confirmou e não pagou." },
      { chave: "venc+1", titulo: "Pagamento em atraso", publico: "vencidos", data_prevista: somarDias(p.vencimento_pagamento, 1), fase: "cobranca", responsavel: "financeiro", objetivo: "Avisar o atraso e orientar a regularização." },
    );
  }
  itens.push(
    { chave: "orientacoes", titulo: `Orientações finais ${t.do}`, publico: "sim", data_prevista: somarDias(p.data, -2), fase: "logistica", responsavel: "coordenacao", objetivo: "O que levar, horários e cuidados." },
    { chave: "dia", titulo: `Orientações do dia ${t.do}`, publico: "pagos", data_prevista: p.data, fase: "logistica", responsavel: "coordenacao", objetivo: "Horário de chegada e lembretes do dia." },
  );
  return itens.map((i, ordem) => ({ ...i, ordem }));
}

/** Linhas de comunicados (oficial + régua) para um evento recém-criado. */
export function comunicadosIniciais(p: Passeio, abertura: string, planos: Plano[] = []): Partial<Comunicado>[] {
  return reguaPadrao(p, abertura).map((i) => {
    const of = i.chave === "oficial" ? comunicadoOficialPadrao(p, planos) : null;
    return {
      passeio_id: p.id, chave: i.chave, titulo: of?.titulo ?? i.titulo, publico: i.publico, data_prevista: i.data_prevista, ordem: i.ordem,
      texto: of?.texto ?? textoLembretePadrao(i.chave, p),
    };
  });
}

const MAPA_PADRAO = new Map<string, Pick<ItemRegua, "fase" | "responsavel" | "objetivo">>();
/** Fase, responsável e objetivo de um disparo (inclusive personalizados). */
export function infoDisparo(c: Pick<Comunicado, "chave" | "publico">): Pick<ItemRegua, "fase" | "responsavel" | "objetivo"> {
  if (!MAPA_PADRAO.size) {
    const fake = { data: "2000-02-01", prazo_confirmacao: "2000-01-20", vencimento_pagamento: "2000-01-25", tipo: "passeio" } as Passeio;
    for (const i of reguaPadrao(fake, "2000-01-01")) MAPA_PADRAO.set(i.chave, i);
  }
  const m = MAPA_PADRAO.get(c.chave);
  if (m) return { fase: m.fase, responsavel: m.responsavel, objetivo: m.objetivo };
  const fin = ["emitidos_nao_pagos", "vencidos"].includes(c.publico);
  return { fase: fin ? "cobranca" : c.publico === "presentes" ? "pos" : "adesao", responsavel: fin ? "financeiro" : "coordenacao", objetivo: "Disparo personalizado." };
}

const SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
function diaDaSemana(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return SEMANA[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}
/** "08:00" → "08h00" */
const hh = (h: string | null) => (h ? h.slice(0, 5).replace(":", "h") : "—");

/** Texto com uma linha por item vira lista com marcador. */
function lista(texto: string | null | undefined, marcador = "•"): string[] {
  return (texto ?? "").split(/\n|;/).map((l) => l.trim()).filter(Boolean).map((l) => `${marcador} ${l.replace(/^[-•*]\s*/, "")}`);
}

function formasTexto(p: Passeio): string {
  const f = (p.formas_pagamento || []).map((x) => FORMAS[x].toLowerCase());
  const txt = f.length > 1 ? `${f.slice(0, -1).join(", ")} ou ${f.at(-1)}` : f[0] ?? "";
  return txt + (p.parcelas_max > 1 ? ` (cartão em até ${p.parcelas_max}x)` : "");
}

const linhas = (...l: (string | string[] | false | null | undefined)[]) =>
  l.flat().filter((x): x is string => typeof x === "string").join("\n").replace(/\n{3,}/g, "\n\n").trim();

/** Comunicado oficial no estilo do colégio: emojis, seções curtas e chamada para ação. */
export function comunicadoOficialPadrao(p: Passeio, planos: Plano[] = []): { titulo: string; texto: string } {
  const t = termos(p.tipo);
  const titulo = `${t.Nome}: ${p.nome}`;
  const ev = p.tipo !== "passeio";
  const texto = linhas(
    `${ev ? "🎉✨" : "🚌🌟"} ${t.Nome.toUpperCase()} ${ev ? "" : "AO "}${p.nome.toUpperCase()} ${ev ? "✨🎉" : "🌟🚌"}`.replace(/\s+/g, " "),
    p.chamada && `${p.chamada} 🥳`,
    "",
    "Queridos pais e responsáveis,",
    "",
    `Está chegando ${t.o} ${ev ? "" : "ao "}${p.nome}! 💙`.replace(/\s+/g, " "),
    p.objetivo ?? `Preparamos um dia especial para os alunos aproveitarem muito, com segurança, diversão e muitas lembranças boas!`,
    "",
    `📅 DATA: ${data(p.data)} — ${diaDaSemana(p.data)}`,
    p.hora_saida && (ev ? `⏰ INÍCIO: ${hh(p.hora_saida)}` : `🚌 SAÍDA DO COLÉGIO: ${hh(p.hora_saida)}`),
    p.hora_retorno && (ev ? `🏁 TÉRMINO: ${hh(p.hora_retorno)}` : `🏫 RETORNO AO COLÉGIO: ${hh(p.hora_retorno)}`),
    p.local_embarque && (ev ? `📍 LOCAL: ${p.local_embarque}` : `📍 EMBARQUE: ${p.local_embarque}`),
    p.programacao && ["", "🗓️ PROGRAMAÇÃO", ...lista(p.programacao)],
    (p.lanche_obs || p.lanche_incluso) && [
      "",
      "🍎 ALIMENTAÇÃO",
      p.lanche_incluso ? "O lanche está incluso! 😋" : "Sugerimos levar na mochila:",
      ...lista(p.lanche_obs),
    ],
    p.uniforme && ["", ev ? "👕 VESTIMENTA" : "👕 O QUE VESTIR", ...lista(p.uniforme, "•")],
    p.o_que_levar && ["", "🎒 NÃO ESQUECER", ...lista(p.o_que_levar, "✔️")],
    p.nao_permitido && ["", "🚫 O QUE NÃO É PERMITIDO?", ...lista(p.nao_permitido)],
    p.avisos && ["", "⚠️ IMPORTANTE", ...lista(p.avisos, "👉")],
    p.gratuito
      ? ["", "🎁 PARTICIPAÇÃO GRATUITA", "Não há nenhum valor a pagar: basta confirmar a participação."]
      : [
          "",
          "💰 INVESTIMENTO",
          ...(planos.length
            ? planos.map((pl) => `• ${pl.nome}${pl.descricao ? ` (${pl.descricao})` : ""}: ${pl.valor != null ? moeda(pl.valor) : "a confirmar"}`)
            : [p.valor_final != null ? moeda(p.valor_final) : "Valor a confirmar"]),
          ...(p.valor_inclui ? ["", "O valor inclui:", ...lista(p.valor_inclui, "✅")] : []),
          "",
          `📌 Pagamento: via ${formasTexto(p)}`,
          ...(p.vencimento_pagamento ? [`📅 Vencimento: ${data(p.vencimento_pagamento)}`] : []),
        ],
    "",
    `✅ CONFIRMAÇÃO ${t.do.toUpperCase()}`,
    ev ? "Para organizarmos tudo com carinho, precisamos da sua confirmação." : "Para garantirmos a compra antecipada dos ingressos e a reserva dos lugares no ônibus, precisamos da sua confirmação.",
    planos.length
      ? `👉 Responda à pendência com SIM ou NÃO${p.prazo_confirmacao ? ` até ${data(p.prazo_confirmacao)}` : ""}. No SIM, informe o plano escolhido (${planos.map((x) => x.nome).join(", ")}). A resposta SIM vale como autorização.`
      : `👉 Responda à pendência com SIM ou NÃO${p.prazo_confirmacao ? ` até ${data(p.prazo_confirmacao)}` : ""}. A resposta SIM vale como autorização.`,
    p.contato_responsavel && ["", `💬 Dúvidas: ${p.contato_responsavel}`],
    "",
    `💙 Será um dia muito especial! Contamos com a participação de vocês para que nossos alunos aproveitem cada momento dessa experiência!`,
    "",
    ev ? `${p.nome}, estamos chegando! 🥳🎉` : `${p.nome}, aí vamos nós! 🥳🚌`,
    "",
    ASSINATURA,
  );
  return { titulo, texto };
}

/** Textos padrão da régua de lembretes (agenda digital), no mesmo tom do comunicado. */
export function textoLembretePadrao(chave: string, p: Passeio): string {
  const t = termos(p.tipo);
  const n = p.nome;
  const fim = (...l: (string | string[] | false | null | undefined)[]) => linhas("Queridos pais e responsáveis,", "", ...l, "", ASSINATURA);
  switch (chave) {
    case "resposta+7":
      return fim(
        `⏳ Ainda dá tempo! ${t.O} ${n} está chegando e ainda não recebemos a sua resposta.`,
        `📅 ${data(p.data)} — ${diaDaSemana(p.data)}`,
        p.chamada && `${p.chamada} 💙`,
        "",
        `👉 Responda à pendência com SIM ou NÃO${p.prazo_confirmacao ? ` até ${data(p.prazo_confirmacao)}` : ""}. Assim garantimos a vaga do seu filho(a)!`,
      );
    case "prazo-3":
    case "prazo-1":
      return fim(
        `⏰ ${chave === "prazo-1" ? "AMANHÃ é o último dia" : "Faltam só 3 dias"} para responder sobre ${t.o} ${n}!`,
        `📅 Prazo: ${data(p.prazo_confirmacao)}`,
        p.chamada && `${p.chamada} 💙`,
        "",
        "👉 Responda à pendência com SIM ou NÃO. Assim conseguimos organizar tudo com antecedência!",
      );
    case "venc-3":
      return fim(
        `💳 Lembrete: o pagamento ${t.do} ${n} vence em ${data(p.vencimento_pagamento)} (daqui a 3 dias).`,
        `Forma: ${formasTexto(p)}`,
        "",
        "Se você já pagou, por favor desconsidere esta mensagem. Obrigado! 💙",
      );
    case "prazo-0":
      return fim(
        `🚨 HOJE é o último dia para responder sobre ${t.o} ${n}!`,
        "",
        "👉 Responda à pendência com SIM ou NÃO até o fim do dia.",
        p.tipo !== "passeio" ? "Depois do prazo não conseguimos garantir a participação. 💙" : "Depois do prazo não conseguimos garantir ingresso e lugar no ônibus. 💙",
      );
    case "venc-0":
      return fim(
        `💰 HOJE é o último dia para o pagamento ${t.do} ${n}.`,
        `Valor: ${moeda(p.valor_final)} · Forma: ${formasTexto(p)}`,
        "",
        "Se você já pagou, por favor desconsidere esta mensagem. Obrigado! 💙",
      );
    case "venc+1":
      return fim(
        `⚠️ Não identificamos o pagamento ${t.do} ${n} (vencimento ${data(p.vencimento_pagamento)}).`,
        "",
        `👉 Regularize o quanto antes para garantir a participação do seu filho(a). Em caso de dificuldade, fale com o financeiro — estamos aqui para ajudar.`,
        "Se já pagou, envie o comprovante pela agenda digital. 💙",
      );
    case "orientacoes":
      return fim(
        `🎒 Está chegando! Seguem as orientações finais ${t.do} ${n}:`,
        "",
        `📅 ${data(p.data)} — ${diaDaSemana(p.data)}`,
        p.hora_saida && (p.tipo !== "passeio" ? `⏰ Início: ${hh(p.hora_saida)}` : `🚌 Saída do colégio: ${hh(p.hora_saida)} (chegue 15 minutos antes)`),
        p.hora_retorno && (p.tipo !== "passeio" ? `🏁 Término: ${hh(p.hora_retorno)}` : `🏫 Retorno: ${hh(p.hora_retorno)}`),
        p.uniforme && ["", "👕 O que vestir:", ...lista(p.uniforme)],
        p.o_que_levar && ["", "✔️ Não esquecer:", ...lista(p.o_que_levar, "✔️")],
        p.lanche_obs && ["", "🍎 Alimentação:", ...lista(p.lanche_obs)],
        p.nao_permitido && ["", "🚫 Não é permitido:", ...lista(p.nao_permitido)],
      );
    case "dia":
      return fim(
        `🥳 É HOJE! ${t.O} ${n} chegou!`,
        p.hora_saida && (p.tipo !== "passeio" ? `⏰ Início às ${hh(p.hora_saida)}.` : `🚌 Saída às ${hh(p.hora_saida)} — chegue com 15 minutos de antecedência.`),
        p.hora_retorno && (p.tipo !== "passeio" ? `🏁 Término previsto às ${hh(p.hora_retorno)}.` : `🏫 Retorno previsto às ${hh(p.hora_retorno)}. Qualquer alteração será avisada por aqui.`),
        "",
        "Confira a mochila, capriche no protetor solar e aproveite muito! 💙",
      );
    default:
      return fim(`Informativo sobre ${t.o} ${n}.`);
  }
}

/** Status de pagamento visto por quem gera a lista. Coordenação só enxerga "pago"/"nao_pago". */
export type StatusVisivel = StatusCobrancaEfetivo | "nao_pago";

export function destinatarios(
  publico: PublicoDisparo,
  participacoes: Participacao[],
  statusDe: (participacaoId: string) => StatusVisivel,
): Participacao[] {
  return participacoes.filter((p) => {
    switch (publico) {
      case "todos": return true;
      case "pendentes": return p.resposta === "pendente";
      case "sim": return p.resposta === "sim";
      case "sem_autorizacao": return p.resposta === "sim" && !p.autorizacao;
      case "emitidos_nao_pagos": {
        if (p.resposta !== "sim") return false;
        const s = statusDe(p.id);
        return s === "emitido" || s === "vencido" || s === "nao_pago";
      }
      case "vencidos": {
        if (p.resposta !== "sim") return false;
        const s = statusDe(p.id);
        return s === "vencido" || s === "nao_pago";
      }
      case "pagos": {
        if (p.resposta !== "sim") return false;
        const s = statusDe(p.id);
        return s === "pago" || s === "isento";
      }
      case "presentes": return p.presenca_ida || p.resposta === "sim";
    }
  });
}

type PasseioDatas = Pick<Passeio, "data" | "status"> & { vencimento_pagamento?: string | null; prazo_confirmacao?: string | null };

/**
 * Aviso que perdeu o sentido: depois do evento só a cobrança continua (respostas e orientações não servem mais);
 * passado o prazo de respostas, os lembretes de resposta param;
 * evento cancelado ou encerrado não dispara nada.
 */
export function perdeuSentido(c: Pick<Comunicado, "chave" | "publico"> & { status?: Comunicado["status"] }, p: PasseioDatas | undefined, hoje: string): boolean {
  if (!p || (c.status && c.status !== "rascunho" && c.status !== "aprovado")) return false;
  if (p.status === "cancelado" || p.status === "fechado") return true;
  // Vencimento passado: os avisos de "vai vencer" dão lugar ao de atraso.
  if ((c.chave === "venc-3" || c.chave === "venc-0") && p.vencimento_pagamento && p.vencimento_pagamento < hoje) return true;
  const fase = infoDisparo(c).fase;
  // Passado o prazo de respostas, os lembretes de resposta também param.
  if (fase === "adesao" && c.chave !== "oficial" && p.prazo_confirmacao && p.prazo_confirmacao < hoje) return true;
  return p.data < hoje && fase !== "cobranca" && fase !== "pos";
}

/** Pendentes de envio com data até hoje (inclui atrasados), sem os que perderam o sentido. */
export function disparosDoDia(comunicados: Comunicado[], hoje: string, passeioDe?: (id: string) => PasseioDatas | undefined): Comunicado[] {
  return comunicados.filter((c) => (c.status === "rascunho" || c.status === "aprovado") && c.data_prevista != null && c.data_prevista <= hoje
    && !perdeuSentido(c, passeioDe?.(c.passeio_id), hoje));
}

/** Recado individual de cobrança para a agenda digital do aluno. */
export function mensagemCobranca(nomeResponsavel: string | null, aluno: string, p: Passeio, valor: number | null, vencimento: string | null, vencido: boolean): string {
  const t = termos(p.tipo);
  const saud = nomeResponsavel ? `Prezado(a) ${nomeResponsavel.split(" ")[0]},` : "Prezada família,";
  const corpo = vencido
    ? `não identificamos o pagamento ${t.do} "${p.nome}" de ${aluno}, no valor de ${moeda(valor)}, com vencimento em ${data(vencimento)}. Pedimos que regularize o quanto antes para garantir a vaga.`
    : `lembramos que o pagamento ${t.do} "${p.nome}" de ${aluno}, no valor de ${moeda(valor)}, vence em ${data(vencimento)}.`;
  return `${saud}\n\n${corpo}\n\nSe já efetuou o pagamento, por favor desconsidere ou envie o comprovante pela agenda digital.\n\nAtenciosamente,\nFinanceiro – Colégio Nova Meta`;
}

/** Versão curta para WhatsApp/mensageria (mesmo conteúdo do recado, sem formalidade). */
export function mensagemCobrancaCurta(nomeResponsavel: string | null, aluno: string, p: Passeio, valor: number | null, vencimento: string | null, vencido: boolean): string {
  const t = termos(p.tipo);
  const oi = nomeResponsavel ? `Olá, ${nomeResponsavel.split(" ")[0]}!` : "Olá!";
  const corpo = vencido
    ? `Não identificamos o pagamento ${t.do} *${p.nome}* de ${aluno} (${moeda(valor)}, venceu em ${data(vencimento)}). Pode regularizar para garantir a vaga?`
    : `Lembrete: o pagamento ${t.do} *${p.nome}* de ${aluno} (${moeda(valor)}) vence em ${data(vencimento)}.`;
  return `${oi} ${corpo} Se já pagou, é só desconsiderar ou mandar o comprovante. Financeiro – Colégio Nova Meta`;
}

export function assuntoCobranca(aluno: string, p: Passeio, vencido: boolean): string {
  return `${vencido ? "Pagamento pendente" : "Lembrete de pagamento"}: ${p.nome} – ${aluno}`;
}
