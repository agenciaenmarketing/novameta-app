import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, Bus, CalendarClock, Check, Copy, Trash2 } from "lucide-react";
import { db, useDados } from "@/data";
import { useAuth } from "@/auth/AuthContext";
import { data, hojeISO, moeda, pct } from "@/lib/format";
import { disparosDoDia } from "@/lib/comunicados";
import { PUBLICOS } from "@/lib/rotulos";
import { statusCobrancaEfetivo, totaisFinanceiros } from "@/lib/cobranca";
import { Cabecalho, Carregando, Erro, Kpi, Vazio } from "@/components/comum";
import { BadgeStatus } from "@/components/StatusPasseio";
import { copiar, marcarEnviado, useExcluirDisparo } from "@/components/Disparos";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

const ATIVOS = ["aberto", "em_cobranca", "confirmado", "precificacao", "rascunho", "realizado"];

export default function Inicio() {
  const { pode } = useAuth();
  return pode.soProfessor ? <InicioProfessor /> : <InicioEquipe />;
}

/** Professor(a): eventos das suas turmas (consulta). */
function InicioProfessor() {
  const { usuario } = useAuth();
  const { dados, carregando, erro } = useDados(async () => {
    const [vinculos, passeios, pts, turmas] = await Promise.all([
      db.select("professor_turmas", { user_id: usuario!.profile.id }),
      db.select("passeios"),
      db.select("passeio_turmas"),
      db.select("turmas"),
    ]);
    const minhas = new Set(vinculos.map((v) => v.turma_id));
    const nomes = new Map(turmas.map((t) => [t.id, t.nome]));
    const lista = passeios
      .filter((p) => ["aberto", "em_cobranca", "confirmado", "realizado"].includes(p.status))
      .map((p) => ({ p, turmas: pts.filter((x) => x.passeio_id === p.id && minhas.has(x.turma_id)).map((x) => nomes.get(x.turma_id) ?? "") }))
      .filter((x) => x.turmas.length)
      .sort((a, b) => a.p.data.localeCompare(b.p.data));
    return { lista, minhas: [...minhas].map((t) => nomes.get(t) ?? "").filter(Boolean) };
  }, [usuario?.profile.id]);
  if (carregando) return <Carregando />;
  if (erro) return <Erro msg={erro} />;
  return (
    <>
      <Cabecalho titulo={`Olá, ${usuario?.profile.nome.split(" ")[0]}!`} descricao={dados?.minhas.length ? `Suas turmas: ${dados.minhas.join(", ")}` : "Nenhuma turma vinculada ainda. Peça à Direção para vincular."} />
      {!dados?.lista.length ? (
        <Vazio icone={<Bus className="h-8 w-8" />} titulo="Nenhum passeio ou evento com as suas turmas" descricao="Quando houver passeio ou evento para a sua turma, ele aparece aqui." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {dados.lista.map(({ p, turmas }) => (
            <Card key={p.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{p.nome}</p>
                  <p className="text-sm text-muted-foreground">{data(p.data)} · saída {p.hora_saida?.slice(0, 5) ?? "—"} · {turmas.join(", ")}</p>
                </div>
                <BadgeStatus status={p.status} />
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

function InicioEquipe() {
  const { usuario, pode } = useAuth();
  const { excluir: excluirDisparo, dialogo } = useExcluirDisparo();
  const hoje = hojeISO();
  const { dados, carregando, erro } = useDados(async () => {
    const passeios = (await db.select("passeios")).filter((p) => ATIVOS.includes(p.status)).sort((a, b) => a.data.localeCompare(b.data));
    const ids = passeios.map((p) => p.id);
    if (!ids.length) return { passeios, parts: [], cobs: [], comunicados: [] };
    const [parts, comunicados, cobs] = await Promise.all([
      db.select("participacoes", { passeio_id: ids }),
      db.select("comunicados", { passeio_id: ids }),
      pode.financeiroCompleto ? db.select("cobrancas", { passeio_id: ids }) : Promise.resolve([]),
    ]);
    return { passeios, parts, cobs, comunicados };
  }, [pode.financeiroCompleto]);

  if (carregando) return <Carregando />;
  if (erro) return <Erro msg={erro} />;
  if (!dados) return null;

  const nomePasseio = new Map(dados.passeios.map((p) => [p.id, p.nome]));
  // Cada perfil vê os disparos do seu público: Financeiro → cobrança; Coordenação → adesão/logística; Direção → todos.
  const publicosFin = ["sim", "emitidos_nao_pagos", "vencidos"];
  const passeioPorId = new Map(dados.passeios.map((p) => [p.id, p]));
  const disparos = disparosDoDia(dados.comunicados, hoje, (id) => passeioPorId.get(id))
    .filter((c) => pode.direcao || (pode.financeiro && publicosFin.includes(c.publico)) || (pode.coordenacao && !publicosFin.includes(c.publico)))
    .sort((a, b) => (a.data_prevista ?? "").localeCompare(b.data_prevista ?? ""));
  const primeiroNome = usuario?.profile.nome.split(" ")[0];

  return (
    <>
      {dialogo}
      <Cabecalho titulo={`Olá, ${primeiroNome}!`} descricao={`Hoje é ${data(hoje)}. Veja os disparos do dia e o andamento dos eventos.`} />

      <Card className="mb-4 border-marca-amarelo">
        <CardHeader><CardTitle className="flex items-center gap-2"><CalendarClock className="h-4 w-4" /> Disparos de hoje ({disparos.length})</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {!disparos.length && <p className="text-sm text-muted-foreground">Nenhum disparo pendente para hoje. 🎉</p>}
          {disparos.map((c) => (
            <div key={c.id} className="flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{c.titulo} {c.data_prevista! < hoje && <Badge variant="vermelho">atrasado</Badge>}</p>
                <p className="text-xs text-muted-foreground">{nomePasseio.get(c.passeio_id)} · {PUBLICOS[c.publico]} · previsto {data(c.data_prevista)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => copiar(c.texto)}><Copy /> Copiar</Button>
                <Button size="sm" variant="outline" asChild><Link to={`/passeios/${c.passeio_id}?aba=comunicados`}>Destinatários</Link></Button>
                <Button size="sm" variant="ok" disabled={c.chave === "oficial" && c.status !== "aprovado"} onClick={() => marcarEnviado(c)}><Check /> Enviado</Button>
                {pode.editarPedagogico && c.chave !== "oficial" && <Button size="icon" variant="ghost" className="text-erro" onClick={() => excluirDisparo(c)} aria-label="Excluir disparo" title="Excluir disparo"><Trash2 /></Button>}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {pode.financeiroCompleto && (() => {
        // Evento já realizado com dinheiro a receber: precisa de atenção do Financeiro.
        const pendentes = dados.passeios.filter((p) => p.status === "realizado").map((p) => {
          const t = totaisFinanceiros(dados.parts.filter((x) => x.passeio_id === p.id), dados.cobs.filter((c) => c.passeio_id === p.id), p.valor_final, hoje);
          return { p, valor: t.emAberto, qtd: t.qtdVencido };
        }).filter((x) => x.valor > 0);
        if (!pendentes.length) return null;
        return (
          <Card className="mb-4 border-erro">
            <CardHeader><CardTitle className="flex items-center gap-2 text-erro"><AlertTriangle className="h-4 w-4" /> Eventos realizados com cobrança em aberto ({pendentes.length})</CardTitle></CardHeader>
            <CardContent className="space-y-1.5">
              {pendentes.map(({ p, valor, qtd }) => (
                <Link key={p.id} to={`/passeios/${p.id}?aba=financeiro`} className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm hover:bg-muted/40">
                  <span><strong>{p.nome}</strong> <span className="text-muted-foreground">· {data(p.data)}{qtd ? ` · ${qtd} vencida(s)` : ""}</span></span>
                  <span className="whitespace-nowrap font-semibold text-erro">{moeda(valor)}</span>
                </Link>
              ))}
            </CardContent>
          </Card>
        );
      })()}

      <h2 className="mb-2 font-semibold">Passeios e eventos em andamento</h2>
      {!dados.passeios.length ? (
        <Vazio icone={<Bus className="h-8 w-8" />} titulo="Nenhum passeio ou evento em andamento" acao={pode.editarPedagogico && <Button asChild><Link to="/passeios/novo">Criar passeio/evento</Link></Button>} />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {dados.passeios.map((p) => {
            const parts = dados.parts.filter((x) => x.passeio_id === p.id);
            const sim = parts.filter((x) => x.resposta === "sim").length;
            const pend = parts.filter((x) => x.resposta === "pendente").length;
            const adesao = parts.length ? (sim / parts.length) * 100 : 0;
            const cobs = dados.cobs.filter((c) => c.passeio_id === p.id);
            const t = totaisFinanceiros(parts, cobs, p.valor_final, hoje);
            return (
              <Card key={p.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link to={`/passeios/${p.id}`} className="font-semibold hover:underline">{p.nome}</Link>
                    <p className="text-xs text-muted-foreground">{data(p.data)} · prazo {data(p.prazo_confirmacao)}</p>
                  </div>
                  <BadgeStatus status={p.status} />
                </div>
                {pode.verPedagogicoCompleto && (
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-xs"><span>Adesão {sim}/{parts.length} · {pend} pendente(s)</span><span>{pct(adesao, 0)}</span></div>
                    <Progress value={adesao} cor={adesao >= p.meta_adesao ? "bg-ok" : "bg-alerta"} />
                  </div>
                )}
                {pode.financeiroCompleto && (
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <Kpi rotulo="Recebido" valor={moeda(t.recebido)} className="p-2 sm:p-2" />
                    <Kpi rotulo="Em aberto" valor={moeda(t.emAberto)} className="p-2 sm:p-2" destaque="amarelo" />
                    <Kpi rotulo="Vencido" valor={moeda(t.vencido)} className="p-2 sm:p-2" destaque={t.qtdVencido ? "vermelho" : undefined} />
                  </div>
                )}
                {pode.financeiro && !pode.direcao && (
                  <p className="mt-2 text-xs text-muted-foreground">{cobs.filter((c) => statusCobrancaEfetivo(c, hoje) === "nao_emitido").length} cobrança(s) a emitir</p>
                )}
                <Button variant="link" size="sm" className="mt-1 px-0" asChild><Link to={`/passeios/${p.id}`}>Abrir passeio <ArrowRight /></Link></Button>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
