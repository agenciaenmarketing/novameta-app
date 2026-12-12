import { useMemo, useState } from "react";
import { FileDown, FileSpreadsheet, History, MessageSquareText, Plus, Printer, School, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { db, mudou } from "@/data";
import type { PasseioQ } from "@/hooks/usePasseio";
import type { CanalResposta, MotivoNao, Participacao, Resposta } from "@/lib/types";
import { CANAIS_RESPOSTA, MOTIVOS_NAO, SEGMENTOS } from "@/lib/rotulos";
import { somenteLeitura } from "@/lib/passeio";
import { data } from "@/lib/format";
import { normalizar, cn } from "@/lib/utils";
import { pdfEmbarque, pdfListaSala, type LinhaLista } from "@/lib/pdf";
import { Busca, useConfirmar, Vazio } from "@/components/comum";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Campo, Checkbox, Select, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { KpisAdesao } from "./AbaVisaoGeral";
import { ImportarRespostas } from "./ImportarRespostas";
import { termos } from "@/lib/termos";
import { HistoricoDialog, ORIGENS } from "@/components/HistoricoDialog";

type FiltroLista = "confirmados_pagos" | "todos_sim";


export function AbaPedagogico({ q }: { q: PasseioQ }) {
  const d = q.dados!;
  const x = q.derivados!;
  const p = d.passeio;
  const t = termos(p.tipo);
  const leitura = somenteLeitura(p);
  const { confirmar, dialogo } = useConfirmar();

  const [turma, setTurma] = useState("");
  const [resp, setResp] = useState<"" | Resposta>("");
  const [busca, setBusca] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [obs, setObs] = useState<Participacao | null>(null);
  const [avulso, setAvulso] = useState(false);
  const [salas, setSalas] = useState(false);
  const [importar, setImportar] = useState(false);
  const [motivoDe, setMotivoDe] = useState<Participacao | null>(null);
  const [filtroLista, setFiltroLista] = useState<FiltroLista>("confirmados_pagos");
  // Alteração manual: sempre informar por onde a família avisou (não fica salvo entre acessos).
  const [canal, setCanal] = useState<CanalResposta | null>(null);
  const [historicoDe, setHistoricoDe] = useState<Participacao | null>(null);

  const linhas = useMemo(() => {
    const qn = normalizar(busca);
    return d.participacoes
      .filter((pt) =>
        (!turma || pt.turma_id === turma) &&
        (!resp || pt.resposta === resp) &&
        (!qn || normalizar(d.alunos.get(pt.aluno_id)?.nome ?? "").includes(qn)))
      .sort((a, b) =>
        (x.turmaNome.get(a.turma_id ?? "") ?? "").localeCompare(x.turmaNome.get(b.turma_id ?? "") ?? "", "pt-BR", { numeric: true }) ||
        (d.alunos.get(a.aluno_id)?.nome ?? "").localeCompare(d.alunos.get(b.aluno_id)?.nome ?? "", "pt-BR"));
  }, [d, x, turma, resp, busca]);

  const atualizar = async (ids: string[], patch: Partial<Participacao>) => {
    try {
      await db.update("participacoes", { id: ids }, patch);
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  /** Alteração manual: registra o canal escolhido e quem alterou (o usuário é gravado pelo banco). */
  const responder = async (ids: string[], r: Resposta) => {
    if (!canal) {
      toast.error("Antes de alterar, escolha por onde a família informou (Ligação, Layers, WhatsApp, Pessoalmente…).");
      document.getElementById("canal-manual")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }
    await atualizar(ids, r === "pendente" ? { resposta: r, origem_resposta: "manual" } : { resposta: r, canal_resposta: canal, origem_resposta: "manual", respondido_por: null, respondido_em: null });
    return true;
  };

  const emMassa = async (r: Resposta, rotulo: string) => {
    const ids = [...sel];
    if (!ids.length) return;
    if (!canal) return void (await responder(ids, r));
    if (ids.length > 5 && !(await confirmar(`${rotulo} para ${ids.length} aluno(s)?`, { descricao: `Família informou por: ${CANAIS_RESPOSTA[canal]}.` }))) return;
    if (!(await responder(ids, r))) return;
    toast.success(`${rotulo}: ${ids.length} aluno(s).`);
    setSel(new Set());
  };

  const remover = async (pt: Participacao) => {
    const nome = d.alunos.get(pt.aluno_id)?.nome;
    if (!(await confirmar(`Remover ${nome} ${t.do}?`, { descricao: "A resposta e a cobrança vinculada serão apagadas.", perigo: true, acao: "Remover" }))) return;
    try {
      await db.remove("participacoes", { id: pt.id });
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const filtrarParaLista = (pts: Participacao[]) =>
    pts.filter((pt) => pt.resposta === "sim" && (filtroLista === "todos_sim" || x.pago(pt.id)));
  const rotuloFiltro = filtroLista === "todos_sim" ? "Todos os confirmados" : "Confirmados e pagos";
  const paraLinha = (pt: Participacao): LinhaLista => ({
    aluno: d.alunos.get(pt.aluno_id)?.nome ?? "",
    turma: x.turmaNome.get(pt.turma_id ?? "") ?? "Sem série",
    observacoes: pt.observacoes,
  });
  const ordenarNome = (a: LinhaLista, b: LinhaLista) => a.aluno.localeCompare(b.aluno, "pt-BR");

  const imprimirSala = (turmaId: string) => {
    const t = d.todasTurmas.find((tt) => tt.id === turmaId);
    const ls = filtrarParaLista(d.participacoes.filter((pt) => pt.turma_id === turmaId)).map(paraLinha).sort(ordenarNome);
    if (!ls.length) return toast.info("Nenhum aluno nesse filtro.");
    pdfListaSala(p, t?.nome ?? "", t?.professor ?? null, ls, rotuloFiltro);
  };
  const imprimirEmbarque = () => {
    const ls = filtrarParaLista(d.participacoes).map(paraLinha);
    if (!ls.length) return toast.info("Nenhum aluno nesse filtro.");
    pdfEmbarque(p, ls, rotuloFiltro);
  };

  const todosSel = linhas.length > 0 && linhas.every((l) => sel.has(l.id));
  const grupos = useMemo(() => {
    const g = new Map<string, Participacao[]>();
    for (const l of linhas) {
      const k = l.turma_id ?? "";
      if (!g.has(k)) g.set(k, []);
      g.get(k)!.push(l);
    }
    return [...g.entries()];
  }, [linhas]);
  const turmasComAlunos = useMemo(() => {
    const ids = new Set(d.participacoes.map((pt) => pt.turma_id ?? ""));
    return d.todasTurmas.filter((t) => ids.has(t.id)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }));
  }, [d]);
  const colunas = leitura ? 5 : 6;

  return (
    <div className="space-y-4">
      {dialogo}
      <KpisAdesao q={q} />

      {!leitura && (
        <div className="flex flex-col gap-3 rounded-lg border border-marca-amarelo bg-accent/60 p-4 sm:flex-row sm:items-center">
          <FileSpreadsheet className="h-8 w-8 shrink-0" />
          <div className="flex-1">
            <p className="font-semibold">Respostas do comunicado na Layers</p>
            <p className="text-sm text-muted-foreground">Exporte as respostas do comunicado na Layers e suba aqui. O sistema preenche Sim/Não e a data de cada resposta.</p>
          </div>
          <Button variant="marca" onClick={() => setImportar(true)}><FileSpreadsheet /> Importar respostas</Button>
        </div>
      )}

      <Card className="p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <Busca valor={busca} onChange={setBusca} placeholder="Buscar aluno" />
          <Select className="sm:w-44" value={turma} onChange={(e) => setTurma(e.target.value)} aria-label="Série">
            <option value="">Todas as séries</option>
            {turmasComAlunos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </Select>
          <Select className="sm:w-44" value={resp} onChange={(e) => setResp(e.target.value as typeof resp)} aria-label="Resposta">
            <option value="">Todas as respostas</option>
            <option value="pendente">Pendentes</option>
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </Select>
          {!leitura && (
            <div className="flex flex-wrap gap-2 sm:ml-auto">
              <Button variant="outline" onClick={() => setSalas(true)}><School /> Séries {t.do}</Button>
              <Button variant="outline" onClick={() => setAvulso(true)}><UserPlus /> Aluno avulso</Button>
            </div>
          )}
        </div>
        {!leitura && (
          <div id="canal-manual" className={cn("mt-3 flex flex-wrap items-center gap-2 border-t pt-3 text-sm", !canal && "rounded-b-md")}>
            <span className="text-muted-foreground">Alteração manual — a família informou por:</span>
            {(Object.keys(CANAIS_RESPOSTA) as CanalResposta[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCanal(c)}
                className={cn("rounded-full border px-3 py-1 text-xs font-medium transition-colors", canal === c ? "border-marca-grafite bg-marca-grafite text-white" : "hover:bg-muted")}
                aria-pressed={canal === c}
              >
                {CANAIS_RESPOSTA[c]}
              </button>
            ))}
            {!canal && <span className="text-xs text-erro">escolha antes de marcar Sim/Não</span>}
          </div>
        )}
      </Card>

      <Card className="p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <span className="flex items-center gap-2 text-sm font-medium"><Printer className="h-4 w-4" /> Listas em PDF</span>
          <Select className="h-9 sm:w-52" value={filtroLista} onChange={(e) => setFiltroLista(e.target.value as FiltroLista)} aria-label="Quem entra na lista">
            <option value="confirmados_pagos">Confirmados e pagos</option>
            <option value="todos_sim">Todos os confirmados</option>
          </Select>
          <Select className="h-9 sm:w-44" value="" onChange={(e) => { if (e.target.value) imprimirSala(e.target.value); e.target.value = ""; }} aria-label="Lista de uma série">
            <option value="">Lista de uma série…</option>
            {turmasComAlunos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </Select>
          <Button size="sm" variant="marca" onClick={imprimirEmbarque}><FileDown /> Embarque geral (uma série por página)</Button>
        </div>
      </Card>

      {sel.size > 0 && !leitura && (
        <div className="sticky top-14 z-30 flex flex-wrap items-center gap-2 rounded-md border bg-accent p-2 shadow-sm lg:top-2">
          <span className="text-sm font-medium">{sel.size} selecionado(s):</span>
          <Button size="sm" variant="ok" onClick={() => emMassa("sim", "Marcar Sim")}>Sim</Button>
          <Button size="sm" variant="destructive" onClick={() => emMassa("nao", "Marcar Não")}>Não</Button>
          <Button size="sm" variant="outline" onClick={() => emMassa("pendente", "Voltar para Pendente")}>Pendente</Button>
          <span className="text-xs text-muted-foreground">família informou por: {canal ? CANAIS_RESPOSTA[canal] : "— escolha acima"}</span>
          <Button size="sm" variant="ghost" onClick={() => setSel(new Set())}>Limpar</Button>
        </div>
      )}

      {!linhas.length ? <Vazio titulo="Nenhum aluno neste filtro" /> : (
        <Card className="overflow-x-auto">
          <table className="tabela">
            <thead>
              <tr>
                {!leitura && <th className="w-8"><Checkbox checked={todosSel} onChange={(v) => setSel(v ? new Set(linhas.map((l) => l.id)) : new Set())} aria-label="Selecionar todos" /></th>}
                <th>Aluno</th>
                <th>Resposta</th>
                <th className="hidden md:table-cell">Pagamento</th>
                <th className="hidden lg:table-cell">Saúde e cuidados</th>
                <th />
              </tr>
            </thead>
            {grupos.map(([turmaId, pts]) => {
              const t = d.todasTurmas.find((tt) => tt.id === turmaId);
              const todos = d.participacoes.filter((pp) => (pp.turma_id ?? "") === turmaId);
              const sim = todos.filter((pp) => pp.resposta === "sim").length;
              const nao = todos.filter((pp) => pp.resposta === "nao").length;
              const grupoSel = pts.every((pp) => sel.has(pp.id));
              return (
                <tbody key={turmaId}>
                  <tr className="bg-muted/70">
                    {!leitura && (
                      <td>
                        <Checkbox checked={grupoSel} aria-label={`Selecionar ${t?.nome ?? "série"}`} onChange={(v) => { const n = new Set(sel); pts.forEach((pp) => (v ? n.add(pp.id) : n.delete(pp.id))); setSel(n); }} />
                      </td>
                    )}
                    <td colSpan={colunas - (leitura ? 0 : 1)} className="py-2">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="font-semibold">{t?.nome ?? "Sem série"}</span>
                        {t?.professor && <span className="text-xs text-muted-foreground">{t.professor}</span>}
                        <span className="text-xs text-muted-foreground sm:ml-auto">
                          {sim} sim · {nao} não · {todos.length - sim - nao} pendente(s) · adesão <strong className="text-foreground">{todos.length ? Math.round((sim / todos.length) * 100) : 0}%</strong>
                        </span>
                      </div>
                    </td>
                  </tr>
                  {pts.map((pt) => {
                    const a = d.alunos.get(pt.aluno_id);
                    return (
                      <tr key={pt.id}>
                        {!leitura && <td><Checkbox checked={sel.has(pt.id)} onChange={(v) => { const n = new Set(sel); v ? n.add(pt.id) : n.delete(pt.id); setSel(n); }} aria-label={`Selecionar ${a?.nome}`} /></td>}
                        <td>
                          <div className="font-medium">{a?.nome ?? "(removido)"}</div>
                          <div className="text-xs text-muted-foreground">{a?.responsavel ?? ""}{pt.avulso && " · avulso"}</div>
                        </td>
                        <td>
                          <ToggleResposta valor={pt.resposta} desabilitado={leitura} onChange={(r) => responder([pt.id], r)} />
                          {pt.resposta !== "pendente" && (
                            <div className="mt-1 text-[11px] leading-tight text-muted-foreground">
                              {data(pt.respondido_em)}
                              {pt.canal_resposta && <> · {CANAIS_RESPOSTA[pt.canal_resposta]}</>}
                              {pt.respondido_por && <> · {pt.respondido_por}</>}
                              {pt.origem_resposta && <> · {ORIGENS[pt.origem_resposta]}</>}
                              {pt.registrado_por && <> · por {d.usuarios.get(pt.registrado_por) ?? "usuário"}</>}
                            </div>
                          )}
                          {pt.resposta === "nao" && (
                            <button type="button" disabled={leitura} onClick={() => setMotivoDe(pt)} className="mt-0.5 block max-w-[260px] text-left text-xs hover:underline disabled:cursor-default disabled:no-underline">
                              {pt.motivo_nao ? <span className="font-medium text-erro">{MOTIVOS_NAO[pt.motivo_nao]}</span> : !leitura && <span className="text-muted-foreground">+ motivo (opcional)</span>}
                              {pt.motivo_obs && <span className="block truncate text-muted-foreground" title={pt.motivo_obs}>{pt.motivo_obs}</span>}
                            </button>
                          )}
                        </td>
                        <td className="hidden md:table-cell">
                          {pt.resposta === "sim" ? (x.pago(pt.id) ? <Badge variant="verde">Pago</Badge> : <Badge variant="amarelo">Não pago</Badge>) : <span className="text-muted-foreground">—</span>}
                        </td>
                        <td className="hidden max-w-[220px] truncate text-xs lg:table-cell" title={pt.observacoes ?? ""}>{pt.observacoes ?? ""}</td>
                        <td className="whitespace-nowrap text-right">
                          <Button size="icon" variant="ghost" onClick={() => setHistoricoDe(pt)} aria-label="Histórico" title="Histórico de alterações"><History /></Button>
                          {!leitura && (
                            <>
                              <Button size="icon" variant="ghost" onClick={() => setObs(pt)} aria-label="Saúde e observações" title="Saúde e observações"><MessageSquareText /></Button>
                              <Button size="icon" variant="ghost" onClick={() => remover(pt)} aria-label="Remover" title="Remover"><Trash2 /></Button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              );
            })}
          </table>
        </Card>
      )}

      {obs && <ObsDialog key={obs.id} pt={obs} onFechar={() => setObs(null)} nome={d.alunos.get(obs.aluno_id)?.nome ?? ""} />}
      {avulso && <AvulsoDialog q={q} onFechar={() => setAvulso(false)} />}
      {salas && <SalasDialog q={q} onFechar={() => setSalas(false)} />}
      {historicoDe && <HistoricoDialog participacaoId={historicoDe.id} tipo="resposta" nome={d.alunos.get(historicoDe.aluno_id)?.nome ?? ""} usuarios={d.usuarios} onFechar={() => setHistoricoDe(null)} />}
      {importar && <ImportarRespostas q={q} onFechar={() => setImportar(false)} />}
      {motivoDe && (
        <MotivoDialog
          nome={d.alunos.get(motivoDe.aluno_id)?.nome ?? ""}
          inicial={motivoDe}
          onFechar={() => setMotivoDe(null)}
          onConfirmar={async (motivo, detalhe) => {
            await atualizar([motivoDe.id], { motivo_nao: motivo, motivo_obs: detalhe || null });
            setMotivoDe(null);
          }}
        />
      )}
    </div>
  );
}

/** Acrescenta ou retira séries do passeio. */
function SalasDialog({ q, onFechar }: { q: PasseioQ; onFechar: () => void }) {
  const d = q.dados!;
  const p = d.passeio;
  const atuais = new Set(d.turmas.map((t) => t.id));
  const [sel, setSel] = useState<Set<string>>(new Set(atuais));
  const [salvando, setSalvando] = useState(false);
  const ativos = d.todosAlunos.filter((a) => a.ativo);
  const cont = (turmaId: string) => ativos.filter((a) => a.turma_id === turmaId).length;
  const turmas = d.todasTurmas.filter((t) => t.ativo || atuais.has(t.id)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }));
  const adicionar = [...sel].filter((t) => !atuais.has(t));
  const retirar = [...atuais].filter((t) => !sel.has(t));
  const simQueFicam = d.participacoes.filter((pt) => retirar.includes(pt.turma_id ?? "") && pt.resposta === "sim").length;

  const salvar = async () => {
    setSalvando(true);
    try {
      if (retirar.length) {
        await db.remove("passeio_turmas", { passeio_id: p.id, turma_id: retirar });
        // Quem já respondeu "Sim" continua no passeio (pode ter pago); pendentes e "Não" saem.
        await db.remove("participacoes", { passeio_id: p.id, turma_id: retirar, resposta: ["pendente", "nao"] });
      }
      if (adicionar.length) await db.insert("passeio_turmas", adicionar.map((t) => ({ passeio_id: p.id, turma_id: t })));
      const n = adicionar.length ? await db.gerarParticipacoes(p.id) : 0;
      toast.success([adicionar.length && `${adicionar.length} série(s) incluída(s), ${n} aluno(s) como Pendente`, retirar.length && `${retirar.length} série(s) retirada(s)`].filter(Boolean).join(" · ") || "Nada mudou.");
      mudou();
      onFechar();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Séries participantes</DialogTitle>
          <DialogDescription>Marque para incluir, desmarque para retirar. Alunos das séries incluídas entram como Pendente.</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[50vh] gap-2 overflow-y-auto sm:grid-cols-3">
          {turmas.map((t) => (
            <label key={t.id} className={cn("flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm hover:bg-muted/40", sel.has(t.id) && "border-marca-grafite bg-accent/50")}>
              <Checkbox checked={sel.has(t.id)} onChange={(v) => { const n = new Set(sel); v ? n.add(t.id) : n.delete(t.id); setSel(n); }} />
              <span className="font-medium">{t.nome}</span>
              <span className="ml-auto text-xs text-muted-foreground" title={SEGMENTOS[t.segmento]}>{cont(t.id)}</span>
            </label>
          ))}
        </div>
        {retirar.length > 0 && (
          <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-900">
            Ao retirar, saem os alunos pendentes e os que responderam Não.{simQueFicam > 0 && ` ${simQueFicam} aluno(s) que já responderam Sim continuam participando — remova um a um, se for o caso.`}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>Cancelar</Button>
          <Button onClick={salvar} disabled={salvando || (!adicionar.length && !retirar.length)}>Salvar séries</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MotivoDialog({ nome, inicial, onFechar, onConfirmar }: {
  nome: string; inicial?: Participacao; onFechar: () => void; onConfirmar: (m: MotivoNao | null, detalhe: string) => void;
}) {
  const [motivo, setMotivo] = useState<MotivoNao | null>(inicial?.motivo_nao ?? null);
  const [detalhe, setDetalhe] = useState(inicial?.motivo_obs ?? "");
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Motivo do “Não” — {nome}</DialogTitle>
          <DialogDescription>Opcional. Registre só quando a família informar o motivo.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Motivo">
          {(Object.keys(MOTIVOS_NAO) as MotivoNao[]).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={motivo === m}
              onClick={() => setMotivo(motivo === m ? null : m)}
              className={cn("rounded-md border px-3 py-2 text-left text-sm transition-colors", motivo === m ? "border-marca-grafite bg-accent font-medium" : "hover:bg-muted")}
            >
              {MOTIVOS_NAO[m]}
            </button>
          ))}
        </div>
        <Campo rotulo="Detalhe (opcional)">
          <Textarea rows={3} value={detalhe} onChange={(e) => setDetalhe(e.target.value)} placeholder="Ex.: família viaja no fim de semana" />
        </Campo>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>Cancelar</Button>
          <Button onClick={() => onConfirmar(motivo, detalhe.trim())}>Salvar motivo</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ToggleResposta({ valor, onChange, desabilitado }: { valor: Resposta; onChange: (r: Resposta) => void; desabilitado?: boolean }) {
  const btn = (r: Resposta, rot: string, cor: string) => (
    <button
      type="button"
      disabled={desabilitado}
      onClick={() => onChange(valor === r && r !== "pendente" ? "pendente" : r)}
      className={cn("h-8 min-w-[2.75rem] px-2 text-xs font-semibold transition-colors first:rounded-l-md last:rounded-r-md disabled:opacity-60", valor === r ? cor : "bg-card text-muted-foreground hover:bg-muted")}
      aria-pressed={valor === r}
    >
      {rot}
    </button>
  );
  return (
    <div className="inline-flex divide-x overflow-hidden rounded-md border">
      {btn("sim", "Sim", "bg-ok text-white")}
      {btn("nao", "Não", "bg-erro text-white")}
      {btn("pendente", "?", "bg-amber-200 text-amber-900")}
    </div>
  );
}

function ObsDialog({ pt, onFechar, nome }: { pt: Participacao; onFechar: () => void; nome: string }) {
  const [texto, setTexto] = useState(pt.observacoes ?? "");
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Saúde e observações — {nome}</DialogTitle></DialogHeader>
        <Campo rotulo="Alergias, medicação, cuidados">
          <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: alergia a amendoim; medicação às 12h" />
        </Campo>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>Cancelar</Button>
          <Button onClick={async () => {
            try {
              await db.update("participacoes", { id: pt.id }, { observacoes: texto || null });
              mudou();
              onFechar();
            } catch (e) { toast.error((e as Error).message); }
          }}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AvulsoDialog({ q, onFechar, onIncluido }: { q: PasseioQ; onFechar: () => void; onIncluido?: () => void }) {
  const d = q.dados!;
  const [busca, setBusca] = useState("");
  const no = new Set(d.participacoes.map((p) => p.aluno_id));
  const turmaNome = q.derivados!.turmaNome;
  const qn = normalizar(busca);
  const opcoes = d.todosAlunos.filter((a) => a.ativo && !no.has(a.id) && (!qn || normalizar(a.nome).includes(qn) || a.matricula.includes(qn))).slice(0, 30);
  const incluir = async (alunoId: string, turmaId: string | null) => {
    try {
      await db.insert("participacoes", [{ passeio_id: d.passeio.id, aluno_id: alunoId, turma_id: turmaId, avulso: true }]);
      onIncluido?.();
      toast.success("Aluno incluído como Pendente.");
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Incluir aluno avulso</DialogTitle></DialogHeader>
        <Busca valor={busca} onChange={setBusca} placeholder="Nome ou matrícula" className="sm:w-full" />
        <ul className="max-h-80 divide-y overflow-y-auto rounded border">
          {opcoes.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2 p-2 text-sm">
              <span>{a.nome} <span className="text-xs text-muted-foreground">· {turmaNome.get(a.turma_id ?? "") ?? "sem turma"}</span></span>
              <Button size="sm" variant="outline" onClick={() => incluir(a.id, a.turma_id)}><Plus /> Incluir</Button>
            </li>
          ))}
          {!opcoes.length && <li className="p-3 text-sm text-muted-foreground">Nenhum aluno disponível.</li>}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
