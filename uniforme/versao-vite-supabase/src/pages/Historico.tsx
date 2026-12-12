import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { db, useB } from "@/data";
import { executar } from "@/lib/acoes";
import { CANAIS, FORMAS } from "@/lib/constantes";
import {
  ativos, calcDesconto, consome, custoDe, pagInfo, pagoV, porNome, precoDe, resumoItens, saldoV, situacaoVenda, sku, soma, subV, tamanhosDe, totV, ZERO,
  type VendaC,
} from "@/lib/dominio";
import { addDias, data, dayKey, fmtIn, hoje, hora, moeda, num, nVenda, parseNum, r2, tamRotulo } from "@/lib/format";
import type { Canal, Forma, StatusItem, TipoItem, VendaItem, VendaPagamento } from "@/lib/tipos";
import { normalizar, uid } from "@/lib/utils";
import { AlunoPicker } from "@/components/Alunos";
import { RegistroAlteracoes } from "@/components/RegistroAlteracoes";
import { BotoesRecibo } from "@/components/vendas/AcoesRecibo";
import { CampoDesconto } from "@/components/vendas/CampoDesconto";
import { Aviso, Busca, Cabecalho, Segmentos, Selo, TabelaCard, useConfirmar, Vazio } from "@/components/comum";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Campo, Checkbox, Input, Select } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type FiltroPag = "todos" | "pendentes" | "pagos" | "enc";

export default function Historico() {
  const { base, calc } = useB();
  const [params] = useSearchParams();
  const [q, setQ] = useState("");
  const [per, setPer] = useState(params.get("per") || "90");
  const [fp, setFp] = useState<FiltroPag>((params.get("pag") as FiltroPag) || "todos");
  const [canc, setCanc] = useState(false);
  const [ed, setEd] = useState<string | null>(null);
  const [lim, setLim] = useState(100);
  const H = hoje();
  const desde = per === "mes" ? H.slice(0, 7) + "-01" : per === "ano" ? H.slice(0, 4) + "-01-01" : per === "tudo" ? "" : addDias(H, -+per);
  const nq = normalizar(q);
  const vs = base.vendas
    .filter((v) => (canc || !v.cancelada) && (!desde || dayKey(v.data) >= desde))
    .filter((v) => (fp === "todos" ? true : fp === "pendentes" ? saldoV(v) > 0 : fp === "pagos" ? !v.cancelada && saldoV(v) <= 0 : ativos(v).some((i) => i.tipo === "encomenda")))
    .filter((v) => !nq || normalizar(v.aluno_nome).includes(nq) || normalizar(v.aluno_responsavel).includes(nq) || String(v.numero) === q.trim() || nVenda(v.numero).includes(q.trim()) || normalizar(v.aluno_serie).includes(nq))
    .sort((a, b) => b.data.localeCompare(a.data));
  const vEd = ed ? base.vendas.find((x) => x.id === ed) : null;

  return (
    <>
      <Cabecalho titulo="Histórico de vendas" descricao="Abra uma venda para corrigir itens, tamanhos, preços, pagamentos ou cancelar. O estoque se ajusta sozinho e cada mudança fica registrada." />
      {vEd && <VendaEditor key={vEd.id} v={vEd} onFechar={() => setEd(null)} />}
      <div className="flex flex-wrap items-center gap-2">
        <Busca valor={q} onChange={setQ} placeholder="Buscar aluno, responsável, série ou nº" />
        <Select className="w-44" value={per} onChange={(e) => setPer(e.target.value)}>
          <option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option><option value="mes">Este mês</option><option value="ano">Este ano</option><option value="tudo">Tudo</option>
        </Select>
        <Segmentos valor={fp} onChange={setFp} opcoes={[["todos", "Todas"], ["pendentes", "A receber"], ["pagos", "Pagas"], ["enc", "Com encomenda"]]} />
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={canc} onChange={setCanc} /> Mostrar canceladas</label>
      </div>
      <p className="my-3 text-sm text-muted-foreground">{num(vs.length)} venda(s) · {moeda(soma(vs.filter((v) => !v.cancelada), (v) => totV(v)))} · a receber {moeda(soma(vs, (v) => saldoV(v)))}</p>
      {!vs.length ? <Vazio titulo="Nenhuma venda encontrada" descricao="Ajuste o período ou a busca." /> : (
        <>
          <TabelaCard>
            <table className="tabela">
              <thead><tr><th>Nº</th><th>Data</th><th>Aluno</th><th>Itens</th><th className="n">Total</th><th>Situação</th><th>Pedido por</th></tr></thead>
              <tbody>
                {vs.slice(0, lim).map((v) => (
                  <tr key={v.id} className={v.cancelada ? "clicavel apagada" : "clicavel"} tabIndex={0} onClick={() => setEd(v.id)} onKeyDown={(e) => e.key === "Enter" && setEd(v.id)}>
                    <td className="numtag">{nVenda(v.numero)}</td>
                    <td className="whitespace-nowrap">{data(v.data)}<span className="sub">{hora(v.data)}</span></td>
                    <td className="min-w-[150px]"><b>{v.aluno_nome}</b><span className="sub">{[v.aluno_serie, v.aluno_turma].filter(Boolean).join(" · ")}</span></td>
                    <td className="min-w-[180px] max-w-[300px] text-xs">{resumoItens(v, 2)}</td>
                    <td className="n font-semibold">{moeda(totV(v))}</td>
                    <td><div className="flex flex-col items-start gap-1"><Selo e={pagInfo(v)} /><Selo e={situacaoVenda(v)} /></div></td>
                    <td className="whitespace-nowrap text-xs">{v.canal}<span className="sub">{v.vendedor_id ? calc.userMap.get(v.vendedor_id) ?? "—" : "—"}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TabelaCard>
          {vs.length > lim && <div className="mt-3 text-center"><Button variant="outline" onClick={() => setLim((l) => l + 200)}>Mostrar mais</Button></div>}
        </>
      )}
    </>
  );
}

type ItemEd = Omit<VendaItem, "preco_unit" | "qtd"> & { preco_unit: string; qtd: string };
type PagEd = Omit<VendaPagamento, "valor"> & { valor: string };

function VendaEditor({ v, onFechar }: { v: VendaC; onFechar: () => void }) {
  const { base, calc } = useB();
  const { confirmar, dialogo } = useConfirmar();
  const [f, setF] = useState(() => ({
    ...v, desconto: fmtIn(v.desconto_tipo === "percentual" && v.desconto_percentual != null ? v.desconto_percentual : v.desconto || 0),
    itens: v.itens.map((i) => ({ ...i, preco_unit: fmtIn(i.preco_unit), qtd: String(i.qtd) })) as ItemEd[],
    pagamentos: v.pagamentos.map((p) => ({ ...p, valor: fmtIn(p.valor) })) as PagEd[],
  }));
  const [trocaAluno, setTrocaAluno] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const up = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const upIt = (id: string, p: Partial<ItemEd>) => setF((x) => ({ ...x, itens: x.itens.map((i) => (i.id === id ? { ...i, ...p } : i)) }));
  const upPg = (id: string, p: Partial<PagEd>) => setF((x) => ({ ...x, pagamentos: x.pagamentos.map((i) => (i.id === id ? { ...i, ...p } : i)) }));
  const prods = [...base.produtos].sort(porNome);

  const nf: VendaC = {
    ...f, desconto: 0,
    itens: f.itens.map((i) => ({ ...i, qtd: Math.max(1, parseInt(i.qtd) || 1), preco_unit: r2(parseNum(i.preco_unit)) })),
    pagamentos: f.pagamentos.map((p) => ({ ...p, valor: r2(parseNum(p.valor)) })).filter((p) => p.valor > 0),
  };
  nf.desconto = calcDesconto(subV(nf), f.desconto_tipo, parseNum(f.desconto));
  nf.desconto_percentual = f.desconto_tipo === "percentual" && nf.desconto > 0 ? Math.min(100, parseNum(f.desconto)) : null;

  const negativos = useMemo(() => {
    const m = new Map<string, number>();
    const add = (it: VendaItem, s: number) => { if (consome(it)) { const k = sku(it.produto_id, it.tamanho); m.set(k, (m.get(k) || 0) + s * it.qtd); } };
    if (!v.cancelada) v.itens.forEach((it) => add(it, 1));
    if (!nf.cancelada) nf.itens.forEach((it) => add(it, -1));
    const out: string[] = [];
    for (const [k, d] of m) if (d < 0 && (calc.est.get(k) || ZERO).livre + d < 0) {
      const [pid, t] = k.split("|");
      out.push(`${calc.prodMap.get(pid)?.nome ?? "Produto"} ${tamRotulo(t)}`);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f]);

  function setProd(it: ItemEd, pid: string) {
    const p = calc.prodMap.get(pid);
    const t = tamanhosDe(p)[0];
    upIt(it.id, { produto_id: pid, nome: p?.nome ?? "", tamanho: t?.tam ?? "", preco_unit: fmtIn(t?.preco ?? 0), custo: t?.custo ?? null });
  }
  function setTam(it: ItemEd, t: string) {
    const p = calc.prodMap.get(it.produto_id);
    upIt(it.id, { tamanho: t, preco_unit: fmtIn(precoDe(p, t) ?? parseNum(it.preco_unit)), custo: custoDe(p, t) });
  }
  const setTipo = (it: ItemEd, tipo: TipoItem) => upIt(it.id, { tipo, status: tipo === "pronta" ? "entregue" : "aguardando" });
  function addItem() {
    const p = prods[0];
    if (!p) return;
    const t = tamanhosDe(p)[0];
    setF((x) => ({ ...x, itens: [...x.itens, { id: uid(), venda_id: v.id, produto_id: p.id, nome: p.nome, tamanho: t?.tam ?? "", qtd: "1", preco_unit: fmtIn(t?.preco ?? 0), custo: t?.custo ?? null, tipo: "pronta", status: "entregue", separado_em: null, entregue_em: null }] }));
  }
  const addPg = () => setF((x) => ({ ...x, pagamentos: [...x.pagamentos, { id: uid(), venda_id: v.id, valor: fmtIn(saldoV(nf).toFixed(2)), forma: "PIX", parcelas: 1, data: hoje() }] }));
  function setDia(k: string) {
    if (!k) return;
    const d = new Date(f.data);
    const [y, m, dd] = k.split("-").map(Number);
    d.setFullYear(y, m - 1, dd);
    up({ data: d.toISOString() });
  }

  async function gravar(extra: Partial<VendaC> = {}, ok = "Venda atualizada") {
    if (!nf.itens.length) return toast.error("A venda precisa de pelo menos um item. Para desfazer, cancele a venda.");
    setOcupado(true);
    const o = { ...nf, ...extra };
    const r = await executar(() => db.salvarVenda(
      {
        id: v.id, data: o.data, canal: o.canal, aluno_id: o.aluno_id, aluno_nome: o.aluno_nome, aluno_serie: o.aluno_serie, aluno_turma: o.aluno_turma,
        aluno_responsavel: o.aluno_responsavel, aluno_telefone: o.aluno_telefone, desconto: o.desconto, desconto_tipo: o.desconto_tipo, desconto_percentual: o.desconto_percentual, obs: o.obs, cancelada: o.cancelada, motivo_cancelamento: o.motivo_cancelamento,
      },
      o.itens.map(({ criado_por: _a, criado_em: _b, atualizado_por: _c, atualizado_em: _d, ...i }) => i),
      o.pagamentos.map(({ criado_por: _a, criado_em: _b, atualizado_por: _c, atualizado_em: _d, ...p }) => p),
    ), ok);
    setOcupado(false);
    if (r) onFechar();
  }
  async function cancelar() {
    let motivo = "";
    const ok = await confirmar("Cancelar esta venda?", {
      descricao: <span className="block space-y-2"><span className="block">As peças voltam para o estoque e ela sai dos relatórios.</span><Input placeholder="Motivo (opcional)" onChange={(e) => (motivo = e.target.value)} /></span>,
      acao: "Cancelar venda", perigo: true,
    });
    if (ok) gravar({ cancelada: true, motivo_cancelamento: motivo || null }, "Venda cancelada");
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-4xl">
        {dialogo}
        <DialogHeader><DialogTitle>Venda nº {nVenda(v.numero)}</DialogTitle></DialogHeader>
        {v.cancelada && <Aviso tom="vermelho">Venda cancelada{v.motivo_cancelamento ? `: ${v.motivo_cancelamento}` : ""}.</Aviso>}
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo rotulo="Data da venda"><Input type="date" value={dayKey(f.data)} onChange={(e) => setDia(e.target.value)} /></Campo>
          <Campo rotulo="Pedido feito por"><Select value={f.canal} onChange={(e) => up({ canal: e.target.value as Canal })}>{CANAIS.map((c) => <option key={c}>{c}</option>)}</Select></Campo>
          <Campo rotulo="Atendimento"><p className="py-2 text-sm">{v.vendedor_id ? calc.userMap.get(v.vendedor_id) ?? "—" : "—"}</p></Campo>
        </div>
        <Card className="space-y-2 p-3">
          <div className="flex items-center"><b className="text-sm">Aluno</b><Button variant="ghost" size="sm" className="ml-auto" onClick={() => setTrocaAluno((t) => !t)}>{trocaAluno ? "Manter aluno" : "Trocar aluno"}</Button></div>
          {trocaAluno && <AlunoPicker alunos={base.alunos} autoFocus onEscolher={(a) => { up({ aluno_id: a.id, aluno_nome: a.nome, aluno_serie: a.serie, aluno_turma: a.turma, aluno_responsavel: a.responsavel, aluno_telefone: a.telefone }); setTrocaAluno(false); }} />}
          <div className="grid gap-2 sm:grid-cols-4">
            <Campo rotulo="Nome"><Input value={f.aluno_nome} onChange={(e) => up({ aluno_nome: e.target.value })} /></Campo>
            <Campo rotulo="Série"><Input value={f.aluno_serie} onChange={(e) => up({ aluno_serie: e.target.value })} /></Campo>
            <Campo rotulo="Responsável"><Input value={f.aluno_responsavel} onChange={(e) => up({ aluno_responsavel: e.target.value })} /></Campo>
            <Campo rotulo="Telefone"><Input value={f.aluno_telefone} onChange={(e) => up({ aluno_telefone: e.target.value })} /></Campo>
          </div>
        </Card>
        <div className="space-y-2">
          <div className="flex items-center"><b className="text-sm">Itens</b><Button size="sm" variant="outline" className="ml-auto" onClick={addItem}><Plus /> Adicionar item</Button></div>
          <TabelaCard>
            <table className="tabela">
              <thead><tr><th>Produto</th><th>Tam.</th><th className="n">Qtd</th><th className="n">Preço</th><th>Tipo</th><th>Situação</th><th /></tr></thead>
              <tbody>
                {f.itens.map((it) => {
                  const p = calc.prodMap.get(it.produto_id);
                  const tams = tamanhosDe(p);
                  const opcoes: [StatusItem, string][] = it.tipo === "pronta" ? [["entregue", "Entregue"], ["cancelado", "Cancelado"]] : [["aguardando", "Aguardando fornecedor"], ["separado", "Pronto p/ retirada"], ["entregue", "Entregue"], ["cancelado", "Cancelado"]];
                  return (
                    <tr key={it.id} className={it.status === "cancelado" ? "apagada" : ""}>
                      <td><Select className="h-8 min-w-[180px]" value={it.produto_id} onChange={(e) => setProd(it, e.target.value)}>{!p && <option value={it.produto_id}>{it.nome}</option>}{prods.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</Select></td>
                      <td><Select className="h-8 w-20" value={it.tamanho} onChange={(e) => setTam(it, e.target.value)}>{!tams.some((t) => t.tam === it.tamanho) && <option value={it.tamanho}>{tamRotulo(it.tamanho)}</option>}{tams.map((t) => <option key={t.tam} value={t.tam}>{tamRotulo(t.tam)}</option>)}</Select></td>
                      <td className="n"><Input type="number" min={1} className="ml-auto h-8 w-16 text-right" value={it.qtd} onChange={(e) => upIt(it.id, { qtd: e.target.value })} /></td>
                      <td className="n"><Input inputMode="decimal" className="ml-auto h-8 w-24 text-right" value={it.preco_unit} onChange={(e) => upIt(it.id, { preco_unit: e.target.value })} /></td>
                      <td><Select className="h-8 w-36" value={it.tipo} onChange={(e) => setTipo(it, e.target.value as TipoItem)}><option value="pronta">Pronta entrega</option><option value="encomenda">Encomenda</option></Select></td>
                      <td><Select className="h-8 w-44" value={it.status} onChange={(e) => upIt(it.id, { status: e.target.value as StatusItem })}>{opcoes.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></td>
                      <td><button className="text-muted-foreground hover:text-destructive" aria-label="Remover item" onClick={() => setF((x) => ({ ...x, itens: x.itens.filter((i) => i.id !== it.id) }))}><Trash2 className="h-4 w-4" /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TabelaCard>
          {negativos.length > 0 && <Aviso tom="vermelho"><AlertTriangle className="h-4 w-4 shrink-0" /><span>O estoque livre ficará negativo para: {negativos.join(", ")}. Confira antes de salvar.</span></Aviso>}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center"><b className="text-sm">Pagamentos</b><Button size="sm" variant="outline" className="ml-auto" onClick={addPg}><Plus /> Registrar pagamento</Button></div>
            {!f.pagamentos.length ? <p className="text-sm text-muted-foreground">Nenhum pagamento registrado.</p> : f.pagamentos.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-1.5">
                <Input type="date" className="h-8 w-36" value={dayKey(p.data)} onChange={(e) => upPg(p.id, { data: e.target.value })} />
                <Select className="h-8 w-40" value={p.forma} onChange={(e) => upPg(p.id, { forma: e.target.value as Forma })}>{FORMAS.map((x) => <option key={x}>{x}</option>)}</Select>
                {p.forma === "Cartão de crédito" && <Select className="h-8 w-16" value={p.parcelas} onChange={(e) => upPg(p.id, { parcelas: +e.target.value })}>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}x</option>)}</Select>}
                <Input inputMode="decimal" className="h-8 w-24 text-right" value={p.valor} onChange={(e) => upPg(p.id, { valor: e.target.value })} />
                <button className="text-muted-foreground hover:text-destructive" aria-label="Remover pagamento" onClick={() => setF((x) => ({ ...x, pagamentos: x.pagamentos.filter((i) => i.id !== p.id) }))}><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            <Campo rotulo="Observação"><Input value={f.obs} onChange={(e) => up({ obs: e.target.value })} /></Campo>
          </div>
          <Card className="space-y-1.5 bg-muted/40 p-3 text-sm">
            <p className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{moeda(subV(nf))}</span></p>
            <CampoDesconto valor={f.desconto} tipo={f.desconto_tipo} onValor={(v) => up({ desconto: v })} onTipo={(t) => up({ desconto_tipo: t })} descontoReais={nf.desconto} />
            <p className="flex justify-between text-base font-semibold"><span>Total</span><span className="tabular-nums">{moeda(totV(nf))}</span></p>
            <p className="flex justify-between"><span>Pago</span><span className="tabular-nums">{moeda(pagoV(nf))}</span></p>
            <p className="flex justify-between font-semibold"><span>Saldo</span><span className={saldoV(nf) > 0 ? "tabular-nums text-erro" : "tabular-nums"}>{moeda(saldoV(nf))}</span></p>
            <div className="pt-1"><Badge variant="cinza">Pedido por {f.canal}</Badge></div>
          </Card>
        </div>
        <RegistroAlteracoes refId={v.id} />
        <DialogFooter className="flex-wrap gap-2">
          {!v.cancelada
            ? <Button variant="outline" className="text-erro sm:mr-auto" onClick={cancelar}>Cancelar venda</Button>
            : <Button variant="ok" className="sm:mr-auto" onClick={() => gravar({ cancelada: false, motivo_cancelamento: null }, "Venda reativada")}>Reativar venda</Button>}
          <BotoesRecibo v={nf} tamanho="sm" />
          <Button variant="outline" size="sm" onClick={onFechar}>Fechar</Button>
          <Button variant="marca" size="sm" disabled={ocupado} onClick={() => gravar()}>Salvar alterações</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
