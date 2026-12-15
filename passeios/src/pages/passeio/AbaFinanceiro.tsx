import { useMemo, useState } from "react";
import { BadgeDollarSign, ClipboardCopy, FileSpreadsheet, History, Receipt, Upload } from "lucide-react";
import { ImportarRecebidos } from "./ImportarRecebidos";
import { RaioXFinanceiro } from "./RaioXFinanceiro";
import { toast } from "sonner";
import { db, mudou } from "@/data";
import type { PasseioQ } from "@/hooks/usePasseio";
import type { CanalResposta, Cobranca, FormaPagamento, StatusCobranca, StatusCobrancaEfetivo } from "@/lib/types";
import { CANAIS_RESPOSTA, FORMAS, STATUS_COBRANCA } from "@/lib/rotulos";
import { HistoricoDialog, ORIGENS } from "@/components/HistoricoDialog";
import { useTaxas } from "@/hooks/useTaxas";
import { taxaDaCobranca } from "@/lib/precificacao";
import { diasAtraso, statusCobrancaEfetivo } from "@/lib/cobranca";
import { MensagemDialog } from "@/components/MensagemDialog";
import { assuntoCobranca, mensagemCobranca, mensagemCobrancaCurta } from "@/lib/comunicados";
import { data, hojeISO, moeda, parseMoeda } from "@/lib/format";
import { somenteLeitura } from "@/lib/passeio";
import { normalizar } from "@/lib/utils";
import { Busca, useConfirmar, Vazio } from "@/components/comum";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Campo, Checkbox, Input, Select } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { termos } from "@/lib/termos";

const COR: Record<StatusCobrancaEfetivo, "cinza" | "azul" | "verde" | "vermelho" | "amarelo" | "outline"> = {
  nao_emitido: "cinza", emitido: "azul", pago: "verde", vencido: "vermelho", isento: "amarelo", cancelado: "outline", reembolsado: "outline",
};

/** Na lista, quem precisa de ação vem primeiro. */
const ORDEM: Record<StatusCobrancaEfetivo, number> = { vencido: 0, nao_emitido: 1, emitido: 2, pago: 3, isento: 4, reembolsado: 5, cancelado: 6 };

export function BadgeCobranca({ s }: { s: StatusCobrancaEfetivo }) {
  return <Badge variant={COR[s]}>{STATUS_COBRANCA[s]}</Badge>;
}

export function AbaFinanceiro({ q }: { q: PasseioQ }) {
  const d = q.dados!;
  const x = q.derivados!;
  const p = d.passeio;
  const t = termos(p.tipo);
  const leitura = somenteLeitura(p);
  const hoje = hojeISO();
  const { dialogo } = useConfirmar();

  const [status, setStatus] = useState<"" | StatusCobrancaEfetivo>("");
  const [turma, setTurma] = useState("");
  const [busca, setBusca] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set()); // ids de participação
  const [emitir, setEmitir] = useState<string[] | null>(null);
  const [pagar, setPagar] = useState<string[] | null>(null);
  const [importar, setImportar] = useState(false);
  const [statusPara, setStatusPara] = useState<{ ids: string[]; novo: StatusCobranca } | null>(null);
  const [historicoDe, setHistoricoDe] = useState<string | null>(null);
  const taxas = useTaxas();

  const sims = d.participacoes.filter((pt) => pt.resposta === "sim");
  const fila = sims.filter((pt) => statusCobrancaEfetivo(x.cobPorPart.get(pt.id), hoje) === "nao_emitido");

  const linhas = useMemo(() => {
    const qn = normalizar(busca);
    return sims
      .filter((pt) => {
        const s = statusCobrancaEfetivo(x.cobPorPart.get(pt.id), hoje);
        return (!status || s === status) && (!turma || pt.turma_id === turma) && (!qn || normalizar(d.alunos.get(pt.aluno_id)?.nome ?? "").includes(qn));
      })
      .sort((a, b) =>
        ORDEM[statusCobrancaEfetivo(x.cobPorPart.get(a.id), hoje)] - ORDEM[statusCobrancaEfetivo(x.cobPorPart.get(b.id), hoje)] ||
        (x.turmaNome.get(a.turma_id ?? "") ?? "").localeCompare(x.turmaNome.get(b.turma_id ?? "") ?? "", "pt-BR") ||
        (d.alunos.get(a.aluno_id)?.nome ?? "").localeCompare(d.alunos.get(b.aluno_id)?.nome ?? "", "pt-BR"));
  }, [sims, x, status, turma, busca, d.alunos, hoje]);

  /** Garante cobrança para cada participação e aplica o patch (alteração manual: o banco grava quem fez). */
  const gravar = async (partIds: string[], patchManual: Partial<Cobranca>) => {
    const patch: Partial<Cobranca> = { origem: "manual", canal_informacao: null, ...patchManual };
    const existentes = partIds.filter((id) => x.cobPorPart.has(id));
    const faltando = partIds.filter((id) => !x.cobPorPart.has(id));
    if (existentes.length) await db.update("cobrancas", { participacao_id: existentes }, patch);
    if (faltando.length) {
      await db.upsert("cobrancas", faltando.map((id) => ({ participacao_id: id, passeio_id: p.id, valor: p.valor_final, vencimento: p.vencimento_pagamento, ...patch })), "participacao_id");
    }
    mudou();
  };

  const mudarStatus = async (partIds: string[], novo: StatusCobranca, canal: CanalResposta | null) => {
    try {
      await gravar(partIds, { status: novo, canal_informacao: canal });
      toast.success(`${partIds.length} cobrança(s): ${STATUS_COBRANCA[novo]}.`);
      setSel(new Set());
      setStatusPara(null);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  /** Recado individual de cobrança, pronto para colar na agenda digital do aluno. */
  const [recadoDe, setRecadoDe] = useState<string | null>(null);
  const recado = (partId: string) => setRecadoDe(partId);
  const msgRecado = (() => {
    if (!recadoDe) return null;
    const pt = d.participacoes.find((y) => y.id === recadoDe)!;
    const a = d.alunos.get(pt.aluno_id);
    const c = x.cobPorPart.get(recadoDe);
    const venc = statusCobrancaEfetivo(c, hoje) === "vencido";
    const args = [a?.responsavel ?? null, a?.nome ?? "", p, c?.valor ?? p.valor_final, c?.vencimento ?? p.vencimento_pagamento, venc] as const;
    return { aluno: a?.nome ?? "", curta: mensagemCobrancaCurta(...args), email: mensagemCobranca(...args), assunto: assuntoCobranca(a?.nome ?? "", p, venc) };
  })();

  const acoes = (id: string, s: ReturnType<typeof statusCobrancaEfetivo>) => (
    <>
      <Button size="icon" variant="ghost" onClick={() => setHistoricoDe(id)} aria-label="Histórico" title="Histórico do pagamento"><History /></Button>
      {!leitura && (s === "emitido" || s === "vencido") && (
        <Button size="icon" variant="ghost" onClick={() => recado(id)} aria-label="Mensagem de cobrança" title="Mensagem de cobrança (WhatsApp e e-mail)"><ClipboardCopy /></Button>
      )}
      {!leitura && s !== "pago" && (
        <Button size="icon" variant="ghost" onClick={() => setPagar([id])} aria-label="Registrar pagamento" title="Registrar pagamento"><BadgeDollarSign /></Button>
      )}
    </>
  );

  const todosSel = linhas.length > 0 && linhas.every((l) => sel.has(l.id));

  if (p.gratuito) {
    return (
      <div className="rounded-lg border bg-card p-6 text-center">
        <p className="text-lg font-semibold">{t.Nome} gratuit{t.do.startsWith("da") ? "a" : "o"} para os alunos</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Não há cobrança das famílias. {sims.length} confirmado(s).{" "}
          {p.sem_custo ? "Sem custo para o colégio." : "Os custos do colégio ficam na aba Precificação e entram no fechamento e no DRE."}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {dialogo}
      {p.valor_final == null && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">Valor {t.do} ainda não definido pela Direção (Precificação). As cobranças usarão o valor informado na emissão.</div>
      )}
      {!leitura && (
        <div className="flex flex-col gap-3 rounded-lg border border-marca-amarelo bg-accent/60 p-4 sm:flex-row sm:items-center">
          <FileSpreadsheet className="h-8 w-8 shrink-0" />
          <div className="flex-1">
            <p className="font-semibold">Atualizar pagamentos pela planilha do SophiA</p>
            <p className="text-sm text-muted-foreground">Suba o relatório de contas recebidas {t.do}. O sistema identifica cada aluno e marca como pago.</p>
          </div>
          <Button variant="marca" onClick={() => setImportar(true)}><Upload /> Importar recebidos</Button>
        </div>
      )}

      <RaioXFinanceiro q={q} hoje={hoje} />

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2"><Receipt className="h-4 w-4" /> Cobrança a emitir ({fila.length})</CardTitle>
          {fila.length > 0 && !leitura && <Button size="sm" variant="marca" onClick={() => setEmitir(fila.map((f) => f.id))}>Emitir todas</Button>}
        </CardHeader>
        <CardContent>
          {fila.length ? (
            <p className="text-sm text-muted-foreground">
              {fila.slice(0, 12).map((f) => d.alunos.get(f.aluno_id)?.nome.split(" ").slice(0, 2).join(" ")).join(", ")}{fila.length > 12 && ` e mais ${fila.length - 12}`}
            </p>
          ) : <p className="text-sm text-muted-foreground">Todas as respostas Sim já têm cobrança emitida.</p>}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar aluno" />
        <Select className="sm:w-40" value={turma} onChange={(e) => setTurma(e.target.value)}>
          <option value="">Todas as salas</option>
          {d.turmas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
        </Select>
        <Select className="sm:w-44" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="">Todos os status</option>
          {Object.entries(STATUS_COBRANCA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </div>

      {sel.size > 0 && !leitura && (
        <div className="sticky top-14 z-30 flex flex-wrap items-center gap-2 rounded-md border bg-accent p-2 lg:top-2">
          <span className="text-sm font-medium">{sel.size} selecionada(s):</span>
          <Button size="sm" onClick={() => setEmitir([...sel])}>Marcar emitido</Button>
          <Button size="sm" variant="ok" onClick={() => setPagar([...sel])}>Registrar pagamento</Button>
          <Button size="sm" variant="outline" onClick={() => setStatusPara({ ids: [...sel], novo: "isento" })}>Isento</Button>
          <Button size="sm" variant="outline" onClick={() => setStatusPara({ ids: [...sel], novo: "cancelado" })}>Cancelado</Button>
          <Button size="sm" variant="outline" onClick={() => setStatusPara({ ids: [...sel], novo: "reembolsado" })}>Reembolsado</Button>
          <Button size="sm" variant="ghost" onClick={() => setSel(new Set())}>Limpar</Button>
        </div>
      )}

      {!linhas.length ? <Vazio titulo="Nenhuma cobrança neste filtro" descricao="O Financeiro vê apenas alunos com resposta Sim." /> : (
        <>
        {/* Celular: um cartão por aluno. */}
        <div className="space-y-2 sm:hidden">
          {linhas.map((pt) => {
            const c = x.cobPorPart.get(pt.id);
            const s = statusCobrancaEfetivo(c, hoje);
            const a = d.alunos.get(pt.aluno_id);
            return (
              <Card key={pt.id} className="p-3">
                <div className="flex items-start gap-2">
                  {!leitura && <Checkbox checked={sel.has(pt.id)} onChange={(v) => { const n = new Set(sel); v ? n.add(pt.id) : n.delete(pt.id); setSel(n); }} aria-label={`Selecionar ${a?.nome}`} />}
                  <div className="min-w-0 flex-1">
                    <div className="font-medium leading-tight">{a?.nome}</div>
                    <div className="text-xs text-muted-foreground">{x.turmaNome.get(pt.turma_id ?? "")} · {a?.responsavel ?? "responsável não informado"}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold tabular-nums">{moeda(c?.valor ?? p.valor_final)}</div>
                    <BadgeCobranca s={s} />
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    {c?.pago_em ? <>Pago em {data(c.pago_em)}{c.forma ? ` · ${FORMAS[c.forma]}` : ""}</> : <>Vence {data(c?.vencimento)}{s === "vencido" && <span className="text-erro"> · {diasAtraso(c, hoje)} dia(s) de atraso</span>}</>}
                  </span>
                  <span className="whitespace-nowrap">{acoes(pt.id, s)}</span>
                </div>
              </Card>
            );
          })}
        </div>
        <Card className="hidden overflow-x-auto sm:block">
          <table className="tabela">
            <thead>
              <tr>
                {!leitura && <th className="w-8"><Checkbox checked={todosSel} onChange={(v) => setSel(v ? new Set(linhas.map((l) => l.id)) : new Set())} aria-label="Selecionar todos" /></th>}
                <th>Aluno</th>
                <th className="hidden sm:table-cell">Sala</th>
                <th>Status</th>
                <th className="hidden md:table-cell">Forma</th>
                <th className="text-right">Valor</th>
                <th className="hidden md:table-cell">Vencimento</th>
                <th className="hidden lg:table-cell">Pago em</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {linhas.map((pt) => {
                const c = x.cobPorPart.get(pt.id);
                const s = statusCobrancaEfetivo(c, hoje);
                const a = d.alunos.get(pt.aluno_id);
                return (
                  <tr key={pt.id}>
                    {!leitura && <td><Checkbox checked={sel.has(pt.id)} onChange={(v) => { const n = new Set(sel); v ? n.add(pt.id) : n.delete(pt.id); setSel(n); }} aria-label={`Selecionar ${a?.nome}`} /></td>}
                    <td>
                      <div className="font-medium">{a?.nome}</div>
                      <div className="text-xs text-muted-foreground">{a?.responsavel}{x.planoDe(pt) && <> · <strong>{x.planoDe(pt)}</strong></>}</div>
                    </td>
                    <td className="hidden sm:table-cell">{x.turmaNome.get(pt.turma_id ?? "")}</td>
                    <td>
                      <BadgeCobranca s={s} />
                      {s === "vencido" && <div className="text-xs text-erro">{diasAtraso(c, hoje)} dia(s)</div>}
                    </td>
                    <td className="hidden md:table-cell">{c?.forma ? `${FORMAS[c.forma]}${c.parcelas > 1 ? ` ${c.parcelas}x` : ""}` : "—"}</td>
                    <td className="text-right">{moeda(c?.valor ?? p.valor_final)}</td>
                    <td className="hidden md:table-cell">{data(c?.vencimento)}</td>
                    <td className="hidden lg:table-cell">
                      {c?.pago_em ? `${data(c.pago_em)} · ${moeda(c.valor_pago)}` : "—"}
                      {c?.forma && s === "pago" && <div className="text-[11px] text-muted-foreground">taxa {moeda(c.taxa_real ?? taxaDaCobranca(c.forma, Number(c.valor_pago ?? c.valor ?? 0), taxas))}</div>}
                      {(c?.origem || c?.registrado_por) && (
                        <div className="text-[11px] leading-tight text-muted-foreground">
                          {c.origem && ORIGENS[c.origem]}
                          {c.canal_informacao && <> · {CANAIS_RESPOSTA[c.canal_informacao]}</>}
                          {c.registrado_por && <> · por {d.usuarios.get(c.registrado_por) ?? "usuário"}</>}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-right">{acoes(pt.id, s)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
        </>
      )}

      {emitir && (
        <EmitirDialog
          qtd={emitir.length}
          valorPadrao={p.valor_final}
          vencimentoPadrao={p.vencimento_pagamento}
          formas={p.formas_pagamento}
          parcelasMax={p.parcelas_max}
          onFechar={() => setEmitir(null)}
          onConfirmar={async (patch) => {
            try {
              await gravar(emitir, { ...patch, status: "emitido" });
              toast.success(`${emitir.length} cobrança(s) emitida(s).`);
              setEmitir(null);
              setSel(new Set());
            } catch (e) { toast.error((e as Error).message); }
          }}
        />
      )}
      {pagar && (
        <PagarDialog
          qtd={pagar.length}
          valorPadrao={pagar.length === 1 ? x.cobPorPart.get(pagar[0])?.valor ?? p.valor_final : null}
          formaPadrao={pagar.length === 1 ? x.cobPorPart.get(pagar[0])?.forma ?? null : null}
          formas={p.formas_pagamento}
          onFechar={() => setPagar(null)}
          onConfirmar={async (patch) => {
            try {
              // Pagamento em massa: valor pago = valor de cada cobrança, salvo se informado.
              for (const id of pagar) {
                const c = x.cobPorPart.get(id);
                await gravar([id], {
                  status: "pago", pago_em: patch.pago_em, taxa_real: patch.taxa_real ?? null, canal_informacao: patch.canal,
                  valor_pago: patch.valor_pago ?? c?.valor ?? p.valor_final,
                  ...(patch.forma ? { forma: patch.forma } : {}),
                  ...(c?.emitido_em ? {} : { emitido_em: patch.pago_em }),
                });
              }
              toast.success(`${pagar.length} pagamento(s) registrado(s).`);
              setPagar(null);
              setSel(new Set());
            } catch (e) { toast.error((e as Error).message); }
          }}
        />
      )}
      {importar && <ImportarRecebidos q={q} onFechar={() => setImportar(false)} />}
      {statusPara && (
        <StatusDialog
          qtd={statusPara.ids.length}
          novo={statusPara.novo}
          onFechar={() => setStatusPara(null)}
          onConfirmar={(canal) => mudarStatus(statusPara.ids, statusPara.novo, canal)}
        />
      )}
      {msgRecado && (
        <MensagemDialog titulo={`Cobrança – ${msgRecado.aluno}`} curta={msgRecado.curta} assunto={msgRecado.assunto} email={msgRecado.email} onFechar={() => setRecadoDe(null)} />
      )}
      {historicoDe && (
        <HistoricoDialog
          participacaoId={historicoDe}
          tipo="pagamento"
          nome={d.alunos.get(d.participacoes.find((y) => y.id === historicoDe)?.aluno_id ?? "")?.nome ?? ""}
          usuarios={d.usuarios}
          onFechar={() => setHistoricoDe(null)}
        />
      )}
    </div>
  );
}

function EmitirDialog({ qtd, valorPadrao, vencimentoPadrao, formas, parcelasMax, onFechar, onConfirmar }: {
  qtd: number; valorPadrao: number | null; vencimentoPadrao: string | null; formas: FormaPagamento[]; parcelasMax: number;
  onFechar: () => void; onConfirmar: (p: Partial<Cobranca>) => void;
}) {
  const [forma, setForma] = useState<FormaPagamento>(formas.includes("boleto") ? "boleto" : formas[0] ?? "pix");
  const [valor, setValor] = useState(valorPadrao != null ? String(valorPadrao).replace(".", ",") : "");
  const [parcelas, setParcelas] = useState(1);
  const [emissao, setEmissao] = useState(hojeISO());
  const [venc, setVenc] = useState(vencimentoPadrao ?? "");
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Emitir cobrança</DialogTitle>
          <DialogDescription>{qtd} aluno(s) — mesmos dados para todos.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Forma de pagamento">
            <Select value={forma} onChange={(e) => setForma(e.target.value as FormaPagamento)}>
              {formas.map((f) => <option key={f} value={f}>{FORMAS[f]}</option>)}
            </Select>
          </Campo>
          <Campo rotulo="Valor (R$)"><Input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} /></Campo>
          <Campo rotulo="Nº de parcelas"><Input type="number" min={1} max={forma === "cartao_parcelado" ? parcelasMax : 1} value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))} disabled={forma !== "cartao_parcelado"} /></Campo>
          <Campo rotulo="Emissão"><Input type="date" value={emissao} onChange={(e) => setEmissao(e.target.value)} /></Campo>
          <Campo rotulo="Vencimento"><Input type="date" value={venc} onChange={(e) => setVenc(e.target.value)} /></Campo>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>Cancelar</Button>
          <Button onClick={() => {
            const v = parseMoeda(valor);
            if (v == null || v <= 0) return toast.error("Informe o valor.");
            if (!venc) return toast.error("Informe o vencimento.");
            onConfirmar({ forma, valor: v, parcelas: forma === "cartao_parcelado" ? Math.min(Math.max(1, parcelas), parcelasMax) : 1, emitido_em: emissao, vencimento: venc });
          }}>Emitir</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PagarDialog({ qtd, valorPadrao, formaPadrao, formas, onFechar, onConfirmar }: {
  qtd: number; valorPadrao: number | null; formaPadrao: FormaPagamento | null; formas: FormaPagamento[];
  onFechar: () => void; onConfirmar: (p: { pago_em: string; valor_pago: number | null; taxa_real: number | null; forma: FormaPagamento | null; canal: CanalResposta }) => void;
}) {
  const [canal, setCanal] = useState<CanalResposta | "">("");
  const [dataPg, setDataPg] = useState(hojeISO());
  const [valor, setValor] = useState(valorPadrao != null ? String(valorPadrao).replace(".", ",") : "");
  const [taxa, setTaxa] = useState("");
  const [forma, setForma] = useState<FormaPagamento | "">(formaPadrao ?? "");
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registrar pagamento</DialogTitle>
          <DialogDescription>{qtd} cobrança(s).{qtd > 1 && " Deixe o valor em branco para usar o valor de cada cobrança."}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Data do pagamento"><Input type="date" value={dataPg} onChange={(e) => setDataPg(e.target.value)} /></Campo>
          <Campo rotulo="Forma">
            <Select value={forma} onChange={(e) => setForma(e.target.value as FormaPagamento)}>
              <option value="">(manter)</option>
              {formas.map((f) => <option key={f} value={f}>{FORMAS[f]}</option>)}
            </Select>
          </Campo>
          <Campo rotulo="Valor pago (R$)"><Input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} /></Campo>
          <Campo rotulo="Taxa real (R$)" ajuda="Em branco = taxa padrão da forma (Configurações)"><Input inputMode="decimal" value={taxa} onChange={(e) => setTaxa(e.target.value)} /></Campo>
          <CampoCanal valor={canal} onChange={setCanal} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>Cancelar</Button>
          <Button variant="ok" onClick={() => {
            if (!canal) return toast.error("Informe como a família avisou do pagamento.");
            onConfirmar({ pago_em: dataPg, valor_pago: parseMoeda(valor), taxa_real: parseMoeda(taxa), forma: forma || null, canal });
          }}>Confirmar pagamento</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Por onde a família informou (obrigatório em alteração manual). */
function CampoCanal({ valor, onChange }: { valor: CanalResposta | ""; onChange: (c: CanalResposta) => void }) {
  return (
    <Campo rotulo="Como a família informou?" className="sm:col-span-2" ajuda="Fica registrado no histórico, junto com o seu nome.">
      <Select value={valor} onChange={(e) => onChange(e.target.value as CanalResposta)}>
        <option value="">Escolha…</option>
        {(Object.keys(CANAIS_RESPOSTA) as CanalResposta[]).map((c) => <option key={c} value={c}>{CANAIS_RESPOSTA[c]}</option>)}
      </Select>
    </Campo>
  );
}

function StatusDialog({ qtd, novo, onFechar, onConfirmar }: {
  qtd: number; novo: StatusCobranca; onFechar: () => void; onConfirmar: (canal: CanalResposta) => void;
}) {
  const [canal, setCanal] = useState<CanalResposta | "">("");
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Marcar como {STATUS_COBRANCA[novo]}</DialogTitle>
          <DialogDescription>{qtd} cobrança(s). A alteração fica registrada no histórico.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2"><CampoCanal valor={canal} onChange={setCanal} /></div>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>Cancelar</Button>
          <Button variant={novo === "isento" ? "default" : "destructive"} onClick={() => (canal ? onConfirmar(canal) : toast.error("Informe como a família informou."))}>Confirmar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
