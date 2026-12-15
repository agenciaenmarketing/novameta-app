import { useAuth } from "@/auth/AuthContext";
import type { PasseioQ } from "@/hooks/usePasseio";
import { data, hora, moeda, pct, hojeISO } from "@/lib/format";
import { FORMAS } from "@/lib/rotulos";
import { disparosDoDia } from "@/lib/comunicados";
import { metricasPorSala } from "@/lib/metricas";
import { Kpi, Vazio } from "@/components/comum";
import { LinhaDisparo } from "@/components/Disparos";
import { somenteLeitura } from "@/lib/passeio";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

export function Info({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd className="mt-0.5 text-sm font-medium">{valor || "—"}</dd>
    </div>
  );
}

export function KpisAdesao({ q }: { q: PasseioQ }) {
  const d = q.dados!;
  const { pode } = useAuth();
  const sim = d.participacoes.filter((p) => p.resposta === "sim").length;
  const nao = d.participacoes.filter((p) => p.resposta === "nao").length;
  const pend = d.participacoes.filter((p) => p.resposta === "pendente").length;
  const total = d.participacoes.length;
  const adesao = total ? (sim / total) * 100 : 0;
  const pagos = d.participacoes.filter((p) => p.resposta === "sim" && q.derivados!.pago(p.id)).length;
  if (!pode.verPedagogicoCompleto) {
    return (
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Kpi rotulo="Confirmados (Sim)" valor={sim} />
        <Kpi rotulo="Pagos/isentos" valor={pagos} detalhe={pct(sim ? (pagos / sim) * 100 : 0, 0)} />
        <Kpi rotulo="Não pagos" valor={sim - pagos} destaque={sim - pagos ? "amarelo" : "verde"} />
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      <Kpi rotulo="Total" valor={total} />
      <Kpi rotulo="Sim" valor={sim} destaque="verde" />
      <Kpi rotulo="Não" valor={nao} destaque={nao ? "vermelho" : undefined} />
      <Kpi rotulo="Pendentes" valor={pend} destaque={pend ? "amarelo" : undefined} />
      <Kpi rotulo="% adesão" valor={pct(adesao, 0)} detalhe={`meta ${pct(d.passeio.meta_adesao, 0)}`} destaque={adesao >= d.passeio.meta_adesao ? "verde" : "amarelo"} />
      <Kpi rotulo="Pagos" valor={`${pagos}/${sim}`} detalhe="pagos ou isentos" />
    </div>
  );
}

export function AbaVisaoGeral({ q }: { q: PasseioQ }) {
  const d = q.dados!;
  const x = q.derivados!;
  const { pode } = useAuth();
  const p = d.passeio;
  const hoje = hojeISO();
  const disparos = disparosDoDia(d.comunicados, hoje, () => p);
  const { salas } = metricasPorSala(d.participacoes, d.cobrancas, d.todasTurmas, p.valor_final);

  return (
    <div className="space-y-4">
      <KpisAdesao q={q} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Quando e onde</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-4">
              <Info rotulo="Data" valor={data(p.data)} />
              <Info rotulo="Saída / retorno" valor={`${hora(p.hora_saida)} / ${hora(p.hora_retorno)}`} />
              <Info rotulo="Destino" valor={p.destino} />
              <Info rotulo="Embarque" valor={p.local_embarque} />
            </dl>
            {p.programacao && <div className="mt-4"><dt className="text-xs text-muted-foreground">Programação</dt><dd className="mt-0.5 whitespace-pre-line text-sm">{p.programacao}</dd></div>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Adesão e pagamento</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-4">
              <Info rotulo="Prazo de confirmação" valor={data(p.prazo_confirmacao)} />
              {p.gratuito ? (
                <>
                  <Info rotulo="Valor por aluno" valor="Gratuito" />
                  <Info rotulo="Custo para o colégio" valor={p.sem_custo ? "Sem custo" : "Com custo (ver Precificação)"} />
                </>
              ) : (
                <>
                  <Info rotulo="Vencimento" valor={data(p.vencimento_pagamento)} />
                  <Info rotulo="Valor por aluno" valor={p.valor_final != null ? moeda(p.valor_final) : <span className="text-alerta">a definir pela Direção</span>} />
                  <Info rotulo="Parcelamento máx." valor={`${p.parcelas_max}x`} />
                  <Info rotulo="Formas de pagamento" valor={p.formas_pagamento.map((f) => FORMAS[f]).join(", ")} />
                </>
              )}
              <Info rotulo="Meta / mínimo" valor={`${pct(p.meta_adesao, 0)} · ${p.minimo_alunos} alunos`} />
            </dl>
            {p.valor_inclui && !p.gratuito && <p className="mt-4 text-sm"><span className="text-muted-foreground">O valor inclui: </span>{p.valor_inclui}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Turmas participantes</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {salas.map((s) => (
              <div key={s.turma}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium">{s.turma}</span>
                  <span className="text-muted-foreground tabular-nums">{pode.verPedagogicoCompleto ? `${s.sim}/${s.total} · ${pct(s.adesao, 0)}` : `${s.sim} confirmados`}</span>
                </div>
                {pode.verPedagogicoCompleto && <Progress value={s.adesao} cor={s.adesao >= p.meta_adesao ? "bg-ok" : "bg-alerta"} />}
              </div>
            ))}
            {!salas.length && <p className="text-sm text-muted-foreground">Nenhum aluno participante.</p>}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Orientações às famílias</CardTitle></CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Info rotulo="Objetivo pedagógico" valor={p.objetivo} />
            <Info rotulo="O que levar" valor={p.o_que_levar} />
            <Info rotulo="Uniforme" valor={p.uniforme} />
            <Info rotulo="Alimentação" valor={`${p.lanche_incluso ? "Lanche incluso" : "Lanche não incluso"}${p.lanche_obs ? ` — ${p.lanche_obs}` : ""}`} />
            <Info rotulo="Contato para dúvidas" valor={p.contato_responsavel} />
            <Info rotulo="Desistência e imprevistos" valor={p.politica_cancelamento ?? "Texto padrão do colégio"} />
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Disparos de hoje</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {disparos.length ? disparos.map((c) => (
            <LinhaDisparo key={c.id} c={c} participacoes={d.participacoes} statusDe={x.statusDe} alunos={d.alunos} turmaNome={x.turmaNome} nomePasseio={p.nome} passeio={p} podeExcluir={pode.editarPedagogico && !somenteLeitura(p)} />
          )) : <Vazio titulo="Nada para disparar hoje" descricao="A régua de lembretes mostra aqui o que vence hoje ou está atrasado." />}
        </CardContent>
      </Card>
    </div>
  );
}
