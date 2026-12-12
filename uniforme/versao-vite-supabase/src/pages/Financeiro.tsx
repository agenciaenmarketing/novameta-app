import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, Download, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { db, useB } from "@/data";
import { executar } from "@/lib/acoes";
import { CATS_DESPESA, FORMAS } from "@/lib/constantes";
import { calcDRE, calcFluxo, competencia, noPeriodo, periodo, recebidoItem, soma, statusPO, type PedidoC } from "@/lib/dominio";
import { exportarFinanceiro } from "@/lib/relatorios";
import { addDias, data, dataCurta, fmtIn, hoje, moeda, nPedido, parseNum, r2 } from "@/lib/format";
import type { Forma, Lancamento } from "@/lib/tipos";
import { cn } from "@/lib/utils";
import { PeriodoPicker, type PeriodoSel } from "@/components/PeriodoPicker";
import { Aviso, Cabecalho, Kpi, Kpis, Secao, Segmentos, TabelaCard, useConfirmar, Vazio } from "@/components/comum";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Campo, Input, Select } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Form = Omit<Partial<Lancamento>, "valor"> & { valor: string };

export default function Financeiro() {
  const { base, calc } = useB();
  const [params, setParams] = useSearchParams();
  const { confirmar, dialogo } = useConfirmar();
  const [p, setP] = useState<PeriodoSel>({ gran: "mes", ref: hoje().slice(0, 7) });
  const [m, setM] = useState<Form | null>(null);
  const [fs, setFs] = useState<"periodo" | "apagar" | "todos">("periodo");
  const per = useMemo(() => periodo(p), [p]);
  const dre = calcDRE(base, per);
  const fl = calcFluxo(base, per);
  const H = hoje();

  const preencherDoPedido = (po: PedidoC): Form => {
    const v = soma(po.itens, (i) => (recebidoItem(po, i.id) || i.qtd) * (i.custo_unit || 0));
    return { tipo: "fornecedor", fornecedor_id: po.fornecedor_id, pedido_fornecedor_id: po.id, descricao: `Pagamento ${nPedido(po.numero)}`, valor: v ? fmtIn(r2(v)) : "", competencia: po.entregas[0]?.data || H, pago: false, vencimento: addDias(H, 15) };
  };
  useEffect(() => {
    const id = params.get("lancar");
    const po = id ? base.pedidos.find((x) => x.id === id) : null;
    if (po) { setM(preencherDoPedido(po)); setParams({}, { replace: true }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const aPagar = base.financeiro.filter((l) => !l.pago);
  const lancs = base.financeiro
    .filter((l) => (fs === "periodo" ? noPeriodo(competencia(l), per) || (l.pago && noPeriodo(l.data_pagamento, per)) : fs === "apagar" ? !l.pago : true))
    .sort((a, b) => competencia(b).localeCompare(competencia(a)));
  const semLanc = base.pedidos.filter((po) => po.entregas.length && !base.financeiro.some((l) => l.pedido_fornecedor_id === po.id));

  async function excluir(l: Lancamento) {
    if (await confirmar("Excluir lançamento?", { descricao: l.descricao, perigo: true, acao: "Excluir" })) executar(() => db.remove("lancamentos_financeiros", { id: l.id }), "Lançamento excluído");
  }

  return (
    <>
      {dialogo}
      <Cabecalho
        titulo="Financeiro"
        descricao="Mini DRE por competência e fluxo de caixa por data de pagamento. Lance aqui os pagamentos aos fornecedores e outras despesas dos uniformes."
        acoes={<><PeriodoPicker p={p} set={setP} /><Button variant="outline" onClick={() => exportarFinanceiro(base, per, calc.fornMap)}><Download /> Excel</Button><Button variant="marca" onClick={() => setM({ valor: "" })}><Plus /> Lançar pagamento</Button></>}
      />
      {m && <LancamentoDialog inicial={m} onFechar={() => setM(null)} />}
      <Kpis>
        <Kpi rotulo="Resultado" valor={moeda(dre.resultado)} tom={dre.resultado < 0 ? "down" : "up"} detalhe={dre.margem === null ? "sem vendas no período" : `margem de ${Math.round(dre.margem * 100)}%`} />
        <Kpi rotulo="Entradas de caixa" valor={moeda(fl.ent)} detalhe="recebimentos de vendas" />
        <Kpi rotulo="Saídas de caixa" valor={moeda(fl.sai)} detalhe="pagamentos lançados" />
        <Kpi rotulo="A receber" valor={moeda(calc.aReceber)} detalhe="dos responsáveis, todas as vendas" />
        <Kpi rotulo="A pagar" valor={moeda(soma(aPagar, (l) => l.valor))} tom={calc.contasVencidas.length ? "down" : ""} detalhe={calc.contasVencidas.length ? `${calc.contasVencidas.length} vencida(s)` : `${aPagar.length} lançamento(s)`} />
      </Kpis>
      <div className="mt-6 grid gap-4 2xl:grid-cols-2 2xl:items-start">
        <Card className="space-y-3 p-4">
          <div><h2 className="font-semibold">Mini DRE</h2><p className="text-xs text-muted-foreground">por competência · {per.label}</p></div>
          <table className="w-full text-sm">
            <tbody className="[&_td]:py-1.5 [&_td:last-child]:text-right [&_td:last-child]:tabular-nums">
              <tr><td>Receita bruta de vendas</td><td>{moeda(dre.bruto)}</td></tr>
              <tr className="text-muted-foreground"><td className="pl-3">(−) Descontos concedidos</td><td>{moeda(-dre.desc)}</td></tr>
              <tr className="border-t font-semibold"><td>Receita líquida</td><td>{moeda(dre.liquida)}</td></tr>
              <tr className="text-muted-foreground"><td className="pl-3">(−) Compras de uniformes</td><td>{moeda(-dre.compras)}</td></tr>
              <tr className="text-muted-foreground"><td className="pl-3">(−) Outras despesas</td><td>{moeda(-dre.despesas)}</td></tr>
              <tr className="border-t-2 border-foreground text-base font-semibold"><td>Resultado do período</td><td className={dre.resultado < 0 ? "text-erro" : "text-ok"}>{moeda(dre.resultado)}</td></tr>
            </tbody>
          </table>
          <p className="text-xs text-muted-foreground">Vendas canceladas não entram. Compras entram pela data de competência do lançamento.</p>
        </Card>
        <Card className="space-y-3 p-4">
          <div><h2 className="font-semibold">Fluxo de caixa</h2><p className="text-xs text-muted-foreground">por data de pagamento</p></div>
          <div className="max-h-96 overflow-auto rounded-md border">
            <table className="tabela">
              <thead className="sticky top-0"><tr><th>{p.gran === "ano" ? "Mês" : "Dia"}</th><th className="n">Entradas</th><th className="n">Saídas</th><th className="n">Saldo</th><th className="n">Acumulado</th></tr></thead>
              <tbody>
                {fl.rows.filter((r) => p.gran !== "mes" || r.ent || r.sai || r.key <= H).map((r) => (
                  <tr key={r.key} className={r.ent || r.sai ? "" : "apagada"}>
                    <td>{r.label}</td><td className="n">{r.ent ? moeda(r.ent) : "—"}</td><td className="n">{r.sai ? moeda(r.sai) : "—"}</td>
                    <td className={cn("n", r.saldo < 0 && "text-erro")}>{moeda(r.saldo)}</td><td className="n font-semibold">{moeda(r.acc)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr className="border-t font-semibold [&_td]:px-3 [&_td]:py-2"><td>Total</td><td className="text-right">{moeda(fl.ent)}</td><td className="text-right">{moeda(fl.sai)}</td><td className="text-right">{moeda(fl.ent - fl.sai)}</td><td /></tr></tfoot>
            </table>
          </div>
        </Card>
      </div>
      {semLanc.length > 0 && (
        <Aviso className="mt-6 items-start">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="flex-1 space-y-1.5">
            <b>Pedidos recebidos sem pagamento lançado</b>
            {semLanc.slice(0, 5).map((po) => (
              <div key={po.id} className="flex flex-wrap items-center gap-2">
                <span className="flex-1">{nPedido(po.numero)} · {calc.fornMap.get(po.fornecedor_id)?.nome} · chegada em {data(po.entregas[0].data)}</span>
                <Button size="sm" variant="outline" onClick={() => setM(preencherDoPedido(po))}>Lançar</Button>
              </div>
            ))}
          </div>
        </Aviso>
      )}
      <Secao titulo="Lançamentos" acoes={<Segmentos pequeno valor={fs} onChange={setFs} opcoes={[["periodo", "Do período"], ["apagar", "A pagar"], ["todos", "Todos"]]} />}>
        {!lancs.length ? <Vazio titulo="Nenhum lançamento" descricao="Lance os pagamentos aos fornecedores para ver o resultado do mês." /> : (
          <TabelaCard>
            <table className="tabela">
              <thead><tr><th>Competência</th><th>Descrição</th><th className="n">Valor</th><th>Vencimento</th><th>Situação</th><th /></tr></thead>
              <tbody>
                {lancs.map((l) => {
                  const venc = !l.pago && l.vencimento && l.vencimento < H;
                  return (
                    <tr key={l.id}>
                      <td>{data(competencia(l))}</td>
                      <td><b>{l.descricao}</b><span className="sub">{l.tipo === "fornecedor" ? calc.fornMap.get(l.fornecedor_id ?? "")?.nome ?? "Fornecedor" : l.categoria}</span></td>
                      <td className="n font-semibold">{moeda(l.valor)}</td><td>{data(l.vencimento)}</td>
                      <td>{l.pago ? <Badge variant="verde">Pago em {dataCurta(l.data_pagamento)}</Badge> : venc ? <Badge variant="vermelho">Vencido</Badge> : <Badge variant="amarelo">A pagar</Badge>}</td>
                      <td>
                        <div className="flex justify-end gap-1">
                          {!l.pago && <Button size="sm" variant="ok" onClick={() => executar(() => db.update("lancamentos_financeiros", { id: l.id }, { pago: true, data_pagamento: H }), "Marcado como pago")}>Marcar pago</Button>}
                          <Button size="icon" variant="ghost" aria-label="Editar" onClick={() => setM({ ...l, valor: fmtIn(l.valor) })}><Pencil /></Button>
                          <Button size="icon" variant="ghost" aria-label="Excluir" onClick={() => excluir(l)}><Trash2 /></Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TabelaCard>
        )}
      </Secao>
    </>
  );
}

function LancamentoDialog({ inicial, onFechar }: { inicial: Form; onFechar: () => void }) {
  const { base, calc } = useB();
  const H = hoje();
  const [f, setF] = useState<Form>(() => ({
    tipo: "fornecedor", fornecedor_id: "", pedido_fornecedor_id: "", descricao: "", categoria: "Compras de uniformes",
    competencia: H, vencimento: H, pago: true, data_pagamento: H, forma: "PIX", ...inicial,
  }));
  const [ocupado, setOcupado] = useState(false);
  const up = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));
  const pos = base.pedidos.filter((po) => po.fornecedor_id === f.fornecedor_id && !["rascunho", "cancelado"].includes(statusPO(po))).sort((a, b) => b.numero - a.numero);
  async function ok() {
    const valor = r2(parseNum(f.valor));
    if (!(valor > 0)) return toast.error("Informe o valor.");
    if (f.tipo === "fornecedor" && !f.fornecedor_id) return toast.error("Escolha o fornecedor.");
    const ped = base.pedidos.find((x) => x.id === f.pedido_fornecedor_id);
    const desc = f.descricao?.trim() || (f.tipo === "fornecedor" ? `Pagamento ${ped ? nPedido(ped.numero) : calc.fornMap.get(f.fornecedor_id ?? "")?.nome ?? ""}` : f.categoria ?? "");
    const linha: Partial<Lancamento> = {
      tipo: f.tipo, fornecedor_id: f.tipo === "fornecedor" ? f.fornecedor_id || null : null, pedido_fornecedor_id: f.tipo === "fornecedor" ? f.pedido_fornecedor_id || null : null,
      descricao: desc, categoria: f.tipo === "fornecedor" ? "Compras de uniformes" : f.categoria, valor, competencia: f.competencia || H, vencimento: f.vencimento || f.competencia || H,
      pago: !!f.pago, data_pagamento: f.pago ? f.data_pagamento || H : null, forma: (f.forma as Forma) ?? null,
    };
    setOcupado(true);
    const r = await executar(() => (f.id ? db.update("lancamentos_financeiros", { id: f.id }, linha) : db.insert("lancamentos_financeiros", [linha])), "Lançamento salvo");
    setOcupado(false);
    if (r) onFechar();
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>{f.id ? "Editar lançamento" : "Novo lançamento"}</DialogTitle></DialogHeader>
        <Segmentos valor={f.tipo ?? "fornecedor"} onChange={(t) => up(t === "despesa" ? { tipo: t, categoria: CATS_DESPESA[0] } : { tipo: t, categoria: "Compras de uniformes" })} opcoes={[["fornecedor", "Pagamento a fornecedor"], ["despesa", "Outra despesa"]]} />
        {f.tipo === "fornecedor" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Fornecedor"><Select value={f.fornecedor_id ?? ""} onChange={(e) => up({ fornecedor_id: e.target.value, pedido_fornecedor_id: "" })}><option value="">Escolha…</option>{base.fornecedores.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</Select></Campo>
            <Campo rotulo="Pedido vinculado (opcional)"><Select value={f.pedido_fornecedor_id ?? ""} onChange={(e) => up({ pedido_fornecedor_id: e.target.value })}><option value="">Nenhum</option>{pos.map((po) => <option key={po.id} value={po.id}>{nPedido(po.numero)} · {data(po.data_envio)}</option>)}</Select></Campo>
          </div>
        ) : (
          <Campo rotulo="Categoria"><Select value={f.categoria} onChange={(e) => up({ categoria: e.target.value })}>{CATS_DESPESA.map((c) => <option key={c}>{c}</option>)}</Select></Campo>
        )}
        <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
          <Campo rotulo="Descrição"><Input value={f.descricao ?? ""} placeholder="Ex.: boleto 1/2 do pedido" onChange={(e) => up({ descricao: e.target.value })} /></Campo>
          <Campo rotulo="Valor (R$)"><Input inputMode="decimal" value={f.valor} onChange={(e) => up({ valor: e.target.value })} /></Campo>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Competência" ajuda="Mês em que entra no resultado (DRE)"><Input type="date" value={f.competencia ?? ""} onChange={(e) => up({ competencia: e.target.value })} /></Campo>
          <Campo rotulo="Vencimento"><Input type="date" value={f.vencimento ?? ""} onChange={(e) => up({ vencimento: e.target.value })} /></Campo>
        </div>
        <Segmentos valor={f.pago ? "pago" : "apagar"} onChange={(v) => up(v === "pago" ? { pago: true, data_pagamento: f.data_pagamento || H } : { pago: false })} opcoes={[["pago", "Já pago"], ["apagar", "A pagar"]]} />
        {f.pago && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Data do pagamento" ajuda="Entra no fluxo de caixa nesta data"><Input type="date" value={f.data_pagamento ?? ""} onChange={(e) => up({ data_pagamento: e.target.value })} /></Campo>
            <Campo rotulo="Forma"><Select value={f.forma ?? "PIX"} onChange={(e) => up({ forma: e.target.value as Forma })}>{FORMAS.map((x) => <option key={x}>{x}</option>)}</Select></Campo>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>Cancelar</Button>
          <Button disabled={ocupado} onClick={ok}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
