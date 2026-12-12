import { useMemo } from "react";
import { db, useDados } from "@/data";
import { useAuth } from "@/auth/AuthContext";
import type { Aluno, Cobranca, Comunicado, CustoPasseio, ParametrosPrecificacao, Participacao, Passeio, Plano, Turma } from "@/lib/types";
import { statusCobrancaEfetivo } from "@/lib/cobranca";
import type { StatusVisivel } from "@/lib/comunicados";
import { PARAMETROS_PADRAO } from "@/lib/precificacao";

export interface DadosPasseio {
  passeio: Passeio;
  turmas: Turma[]; // turmas participantes
  todasTurmas: Turma[];
  alunos: Map<string, Aluno>;
  todosAlunos: Aluno[];
  participacoes: Participacao[];
  cobrancas: Cobranca[]; // vazio para Coordenação
  pagoPorPart: Map<string, boolean>; // Coordenação: pago/não pago
  custos: CustoPasseio[]; // só Direção
  parametros: ParametrosPrecificacao | null; // só Direção
  comunicados: Comunicado[];
  planos: Plano[]; // opções de resposta Sim (ex.: semanal/mensal)
  usuarios: Map<string, string>; // id → nome (para "registrado por")
}

export function usePasseio(id: string | undefined) {
  const { pode } = useAuth();
  const q = useDados<DadosPasseio | null>(async () => {
    if (!id) return null;
    const [ps] = await Promise.all([db.select("passeios", { id })]);
    const passeio = ps[0];
    if (!passeio) return null;
    const [pts, todasTurmas, todosAlunos, participacoes, comunicados, perfis, planos] = await Promise.all([
      db.select("passeio_turmas", { passeio_id: id }),
      db.select("turmas"),
      db.select("alunos"),
      db.select("participacoes", { passeio_id: id }),
      db.select("comunicados", { passeio_id: id }),
      db.select("profiles").catch(() => []),
      db.select("planos", { passeio_id: id }).catch(() => []),
    ]);
    const cobrancas = pode.financeiroCompleto ? await db.select("cobrancas", { passeio_id: id }) : [];
    const pagos = pode.financeiroCompleto ? [] : await db.statusPagamento(id);
    const custos = pode.direcao ? await db.select("custos_passeio", { passeio_id: id }) : [];
    const params = pode.direcao ? (await db.select("parametros_precificacao", { passeio_id: id }))[0] ?? null : null;
    const idsTurma = new Set(pts.map((p) => p.turma_id));
    return {
      passeio,
      turmas: todasTurmas.filter((t) => idsTurma.has(t.id)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
      todasTurmas,
      alunos: new Map(todosAlunos.map((a) => [a.id, a])),
      todosAlunos,
      participacoes,
      cobrancas,
      pagoPorPart: new Map(pagos.map((p) => [p.participacao_id, p.pago])),
      custos,
      parametros: params,
      comunicados: comunicados.sort((a, b) => a.ordem - b.ordem),
      planos: planos.sort((a, b) => a.ordem - b.ordem),
      usuarios: new Map(perfis.map((u) => [u.id, u.nome])),
    };
  }, [id, pode.financeiroCompleto, pode.direcao]);

  const derivados = useMemo(() => {
    const d = q.dados;
    if (!d) return null;
    const cobPorPart = new Map(d.cobrancas.map((c) => [c.participacao_id, c]));
    const turmaNome = new Map(d.todasTurmas.map((t) => [t.id, t.nome]));
    /** Status de pagamento visível ao perfil atual. */
    const statusDe = (partId: string): StatusVisivel => {
      if (pode.financeiroCompleto) return statusCobrancaEfetivo(cobPorPart.get(partId));
      return d.pagoPorPart.get(partId) ? "pago" : "nao_pago";
    };
    const pago = (partId: string) => {
      const s = statusDe(partId);
      return s === "pago" || s === "isento";
    };
    const parametros: ParametrosPrecificacao = d.parametros ?? { passeio_id: d.passeio.id, ...PARAMETROS_PADRAO };
    const planoPorId = new Map(d.planos.map((x) => [x.id, x]));
    /** Nome do plano escolhido (ou "" quando não há planos). */
    const planoDe = (part: Participacao) => (part.plano_id ? planoPorId.get(part.plano_id)?.nome ?? "" : "");
    return { cobPorPart, turmaNome, statusDe, pago, parametros, planoPorId, planoDe };
  }, [q.dados, pode.financeiroCompleto]);

  return { ...q, derivados };
}

export function nomeAluno(alunos: Map<string, Aluno>, id: string) {
  return alunos.get(id)?.nome ?? "(aluno removido)";
}

export type PasseioQ = ReturnType<typeof usePasseio>;
