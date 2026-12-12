import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Copy, Mail, Pencil, Plus, Trash2, Truck, Wallet } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthContext";
import { db, useB } from "@/data";
import { copiar, executar } from "@/lib/acoes";
import {
  custoFornecedor, emailPedido, faltaPO, poAberto, poAtrasado, PO_INFO, porNome, recebidoItem, soma, statusPO, tamanhosDe, tamIdx,
  type LinhaSugestao, type PedidoC,
} from "@/lib/dominio";
import { addDias, data, dataHora, diffDias, fmtIn, hoje, moeda, nPedido, parseNum, tamRotulo } from "@/lib/format";
import { uid } from "@/lib/utils";
import { Aviso, Cabecalho, Progresso, Segmentos, Selo, TabelaCard, Tam, useConfirmar, Vazio } from "@/components/comum";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Campo, Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface ItemRasc { id: string; produto_id: string; nome: string; tamanho: string; qtd: string; custo: string }
interface Rascunho { id?: string; numero?: number; status?: PedidoC["status"]; fornecedor_id: string; data_envio: string; previsao_entrega: string; obs: string; itens: ItemRasc[] }

type Aba = "sugestao" | "montar" | "pedidos";

export default function Compras() {
  const { base, calc } = useB();
  const [params] = useSearchParams();
  const [aba, setAba] = useState<Aba>((params.get("aba") as Aba) || "sugestao");
  const novo = (fid: string, rows: (LinhaSugestao & { qtd: number })[] = []): Rascunho => ({
    fornecedor_id: fid,
    itens: rows.map((r) => ({ id: uid(), produto_id: r.p.id, nome: r.p.nome, tamanho: r.tam, qtd: String(r.qtd), custo: fmtIn(custoFornecedor(r.p, r.tam, fid) ?? "") })),
    previsao_entrega: addDias(hoje(), calc.fornMap.get(fid)?.prazo_medio_dias || 20), data_envio: hoje(), obs: "",
  });
  const [draft, setDraft] = useState<Rascunho>(() => novo(""));
  const nAbertos = base.pedidos.filter((po) => ["rascunho", "enviado", "parcial"].includes(statusPO(po))).length;
  const paraRascunho = (po: PedidoC): Rascunho => ({
    id: po.id, numero: po.numero, status: po.status, fornecedor_id: po.fornecedor_id, data_envio: po.data_envio || hoje(),
    previsao_entrega: po.previsao_entrega || "", obs: po.obs,
    itens: po.itens.map((i) => ({ id: i.id, produto_id: i.produto_id, nome: i.nome, tamanho: i.tamanho, qtd: String(i.qtd), custo: fmtIn(i.custo_unit ?? "") })),
  });

  return (
    <>
      <Cabecalho titulo="Compras" descricao="Sugestão automática por fornecedor, montagem do pedido com e-mail pronto e acompanhamento das entregas." />
      <Segmentos valor={aba} onChange={setAba} opcoes={[
        ["sugestao", <>Sugestão de compra <Badge variant="amarelo" className="ml-1">{calc.sugSkus}</Badge></>],
        ["montar", <>Montar pedido {draft.itens.length > 0 && <Badge variant="cinza" className="ml-1">{draft.itens.length}</Badge>}</>],
        ["pedidos", <>Pedidos ao fornecedor <Badge variant="cinza" className="ml-1">{nAbertos}</Badge></>],
      ]} />
      <div className="mt-4">
        {aba === "sugestao" && <Sugestao onMontar={(fid, rows) => { setDraft(novo(fid, rows)); setAba("montar"); }} />}
        {aba === "montar" && <Montar draft={draft} setDraft={setDraft} limpar={() => setDraft(novo(""))} />}
        {aba === "pedidos" && <ListaPedidos onEditar={(po) => { setDraft(paraRascunho(po)); setAba("montar"); }} />}
      </div>
    </>
  );
}

function Sugestao({ onMontar }: { onMontar: (fid: string, rows: (LinhaSugestao & { qtd: number })[]) => void }) {
  const { calc } = useB();
  const [qt, setQt] = useState<Record<string, string>>({});
  const [fora, setFora] = useState<Record<string, boolean>>({});
  if (!calc.sug.length) return <Vazio titulo="Nada para comprar agora" descricao="Estoque acima do mínimo, encomendas cobertas e pedidos a caminho suficientes." />;
  return (
    <div className="space-y-4">
      <Aviso tom="neutro"><span>Sugerido = encomendas aguardando + estoque-alvo − estoque livre − o que já está a caminho. O estoque-alvo é o maior valor entre o mínimo do produto e o que se vendeu nos últimos 30 dias. Ajuste as quantidades antes de montar o pedido.</span></Aviso>
      {calc.sug.map((g) => {
        const f = calc.fornMap.get(g.fid);
        const rows = g.rows.map((r) => ({ ...r, qtdTxt: qt[r.k] ?? String(r.sug), on: !fora[r.k] }));
        const sel = rows.filter((r) => r.on && parseInt(r.qtdTxt) > 0);
        return (
          <Card key={g.fid} className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-3 border-b p-4">
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold">{f?.nome ?? "Sem fornecedor definido"}</p>
                <p className="text-xs text-muted-foreground">{f?.email || "cadastre o fornecedor do produto em Produtos e preços"}{f?.prazo_medio_dias ? ` · prazo médio ${f.prazo_medio_dias} dias` : ""}</p>
              </div>
              <span className="text-sm text-muted-foreground">{soma(sel, (r) => parseInt(r.qtdTxt) || 0)} peças em {sel.length} itens</span>
              <Button variant="marca" disabled={!sel.length || !f} onClick={() => onMontar(g.fid, sel.map((r) => ({ ...r, qtd: parseInt(r.qtdTxt) })))}>Montar pedido</Button>
            </div>
            <div className="overflow-x-auto">
              <table className="tabela">
                <thead><tr><th /><th>Produto</th><th>Tam.</th><th className="n">Livre</th><th className="n">Mín.</th><th className="n">Encomendas</th><th className="n">A caminho</th><th className="n">Vendas 30d</th><th className="n">Pedir</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.k} className={r.on ? "" : "apagada"}>
                      <td><Checkbox checked={r.on} onChange={(c) => setFora({ ...fora, [r.k]: !c })} aria-label="Incluir" /></td>
                      <td>{r.p.nome}</td><td><Tam t={r.tam} /></td>
                      <td className={r.livre <= 0 ? "n text-erro" : "n"}>{r.livre}</td><td className="n">{r.min}</td>
                      <td className={r.agu ? "n font-bold text-marca-laranja" : "n"}>{r.agu || "—"}</td><td className="n">{r.cam || "—"}</td><td className="n">{r.giro || "—"}</td>
                      <td className="n"><Input type="number" min={0} className="ml-auto h-8 w-20 text-right" value={r.qtdTxt} onChange={(e) => setQt({ ...qt, [r.k]: e.target.value })} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

function CaixaEmail({ po, aviso }: { po: Parameters<typeof emailPedido>[0]; aviso?: string }) {
  const { base, calc } = useB();
  const em = emailPedido(po, calc.fornMap.get(po.fornecedor_id), base.config);
  const mail = em.para ? `mailto:${em.para}?subject=${encodeURIComponent(em.assunto)}&body=${encodeURIComponent(em.corpo)}` : null;
  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-baseline gap-2"><b>E-mail para o fornecedor</b>{aviso && <span className="text-xs text-muted-foreground">{aviso}</span>}</div>
      <div className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-2 text-sm">
        <span className="text-xs uppercase text-muted-foreground">Para</span>
        <span className="truncate">{em.para || <span className="text-erro">fornecedor sem e-mail cadastrado</span>}</span>
        {em.para ? <Button size="icon" variant="ghost" aria-label="Copiar e-mail" onClick={() => copiar(em.para, "E-mail do fornecedor copiado")}><Copy /></Button> : <span />}
        <span className="text-xs uppercase text-muted-foreground">Assunto</span>
        <span className="truncate">{em.assunto}</span>
        <Button size="icon" variant="ghost" aria-label="Copiar assunto" onClick={() => copiar(em.assunto, "Assunto copiado")}><Copy /></Button>
      </div>
      <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-md border bg-muted/40 p-3 font-sans text-xs leading-relaxed">{em.corpo}</pre>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => copiar(em.corpo, "Texto do e-mail copiado")}><Copy /> Copiar texto</Button>
        <Button variant="outline" onClick={() => copiar(em.assunto, "Assunto copiado")}><Copy /> Copiar assunto</Button>
        {mail && <Button variant="outline" asChild><a href={mail} target="_blank" rel="noopener noreferrer"><Mail /> Abrir no app de e-mail</a></Button>}
      </div>
      <p className="text-xs text-muted-foreground">Se o botão do app de e-mail não abrir, copie o texto e cole numa nova mensagem.</p>
    </Card>
  );
}

function Montar({ draft: d, setDraft, limpar }: { draft: Rascunho; setDraft: (d: Rascunho) => void; limpar: () => void }) {
  const { base, calc } = useB();
  const [todos, setTodos] = useState(false);
  const [np, setNp] = useState("");
  const [nt, setNt] = useState("");
  const [nq, setNq] = useState("1");
  const [ocupado, setOcupado] = useState(false);
  const forns = base.fornecedores.filter((f) => f.ativo !== false).sort(porNome);
  const prods = base.produtos.filter((p) => p.ativo !== false && (todos || !d.fornecedor_id || p.fornecedor_id === d.fornecedor_id)).sort(porNome);
  const pSel = calc.prodMap.get(np);
  const tams = tamanhosDe(pSel);
  const old = d.id ? base.pedidos.find((x) => x.id === d.id) : undefined;
  const up = (p: Partial<Rascunho>) => setDraft({ ...d, ...p });
  const upIt = (id: string, p: Partial<ItemRasc>) => setDraft({ ...d, itens: d.itens.map((i) => (i.id === id ? { ...i, ...p } : i)) });

  function add() {
    if (!pSel || !nt) return toast.error("Escolha produto e tamanho.");
    const q = parseInt(nq) || 0;
    if (q <= 0) return;
    const ex = d.itens.find((i) => i.produto_id === np && i.tamanho === nt);
    if (ex) upIt(ex.id, { qtd: String((parseInt(ex.qtd) || 0) + q) });
    else up({ itens: [...d.itens, { id: uid(), produto_id: np, nome: pSel.nome, tamanho: nt, qtd: String(q), custo: fmtIn(custoFornecedor(pSel, nt, d.fornecedor_id) ?? "") }] });
    setNq("1");
  }
  const prev = {
    numero: d.numero ?? null, fornecedor_id: d.fornecedor_id, data_envio: d.data_envio, previsao_entrega: d.previsao_entrega || null, obs: d.obs,
    itens: d.itens.map((i) => ({ produto_id: i.produto_id, nome: i.nome, tamanho: i.tamanho, qtd: parseInt(i.qtd) || 0, custo_unit: i.custo === "" ? null : parseNum(i.custo) })),
  };
  const enviado = !!old && old.status !== "rascunho";

  async function gravar(enviar: boolean) {
    if (!d.fornecedor_id) return toast.error("Escolha o fornecedor.");
    const itens = d.itens.map((i) => ({ id: i.id, produto_id: i.produto_id, tamanho: i.tamanho, qtd: parseInt(i.qtd) || 0, custo_unit: i.custo === "" ? null : parseNum(i.custo) })).filter((i) => i.qtd > 0);
    if (!itens.length) return toast.error("Adicione itens ao pedido.");
    const status = old && old.status !== "rascunho" ? old.status : enviar ? "enviado" : "rascunho";
    setOcupado(true);
    const p = await executar(
      () => db.salvarPedido({ id: d.id, fornecedor_id: d.fornecedor_id, data_envio: status === "rascunho" ? null : d.data_envio || hoje(), previsao_entrega: d.previsao_entrega || null, obs: d.obs, status }, itens),
      enviar && (!old || old.status === "rascunho") ? "Pedido gerado. Envie o e-mail ao fornecedor." : "Pedido salvo",
    );
    setOcupado(false);
    if (p) setDraft({ ...d, id: p.id, numero: p.numero, status: p.status, itens: d.itens.filter((i) => (parseInt(i.qtd) || 0) > 0) });
  }
  const pecas = soma(prev.itens, (i) => i.qtd);
  const valor = soma(prev.itens, (i) => i.qtd * (i.custo_unit || 0));

  return (
    <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
      <Card className="space-y-4 p-4">
        <div className="flex items-center gap-2">
          <b className="text-base">{d.id ? `Pedido ${nPedido(d.numero)}` : "Novo pedido ao fornecedor"}</b>
          {old && <Selo e={PO_INFO[statusPO(old)]} />}
          <Button variant="ghost" size="sm" className="ml-auto" onClick={limpar}>Limpar</Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo rotulo="Fornecedor">
            <Select value={d.fornecedor_id} disabled={!!old?.entregas.length}
              onChange={(e) => up({ fornecedor_id: e.target.value, previsao_entrega: d.previsao_entrega || addDias(hoje(), calc.fornMap.get(e.target.value)?.prazo_medio_dias || 20) })}>
              <option value="">Escolha…</option>
              {forns.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
            </Select>
          </Campo>
          <Campo rotulo="Data do pedido"><Input type="date" value={d.data_envio} onChange={(e) => up({ data_envio: e.target.value })} /></Campo>
          <Campo rotulo="Entrega desejada até"><Input type="date" value={d.previsao_entrega} onChange={(e) => up({ previsao_entrega: e.target.value })} /></Campo>
        </div>
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Itens</p>
          {!d.itens.length ? <p className="text-sm text-muted-foreground">Nenhum item. Adicione abaixo ou use a sugestão de compra.</p> : (
            <TabelaCard>
              <table className="tabela">
                <thead><tr><th>Produto</th><th>Tam.</th><th className="n">Qtd</th><th className="n">Custo unit.</th><th /></tr></thead>
                <tbody>
                  {[...d.itens].sort((a, b) => a.nome.localeCompare(b.nome) || tamIdx(a.tamanho) - tamIdx(b.tamanho)).map((i) => {
                    const rec = old ? recebidoItem(old, i.id) : 0;
                    return (
                      <tr key={i.id}>
                        <td>{i.nome}{rec > 0 && <span className="sub">{rec} já recebida(s)</span>}</td><td><Tam t={i.tamanho} /></td>
                        <td className="n"><Input type="number" min={rec || 0} className="ml-auto h-8 w-20 text-right" value={i.qtd} onChange={(e) => upIt(i.id, { qtd: e.target.value })} /></td>
                        <td className="n"><Input inputMode="decimal" className="ml-auto h-8 w-24 text-right" placeholder="opcional" value={i.custo} onChange={(e) => upIt(i.id, { custo: e.target.value })} /></td>
                        <td>{!rec && <button className="text-muted-foreground hover:text-destructive" aria-label="Remover" onClick={() => up({ itens: d.itens.filter((x) => x.id !== i.id) })}><Trash2 className="h-4 w-4" /></button>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TabelaCard>
          )}
          <div className="flex flex-wrap items-end gap-2">
            <Campo rotulo="Adicionar produto" className="min-w-[12rem] flex-1">
              <Select value={np} onChange={(e) => { setNp(e.target.value); setNt(tamanhosDe(calc.prodMap.get(e.target.value))[0]?.tam ?? ""); }}>
                <option value="">Escolha…</option>
                {prods.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </Select>
            </Campo>
            <Campo rotulo="Tam."><Select className="w-24" value={nt} onChange={(e) => setNt(e.target.value)}>{tams.map((t) => <option key={t.tam} value={t.tam}>{tamRotulo(t.tam)}</option>)}</Select></Campo>
            <Campo rotulo="Qtd"><Input type="number" min={1} className="w-20" value={nq} onChange={(e) => setNq(e.target.value)} /></Campo>
            <Button variant="outline" onClick={add}><Plus /> Adicionar</Button>
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground"><Checkbox checked={todos} onChange={setTodos} /> Mostrar produtos de outros fornecedores</label>
        </div>
        <Campo rotulo="Observações para o fornecedor"><Textarea rows={2} value={d.obs} onChange={(e) => up({ obs: e.target.value })} placeholder="Ex.: bordado do brasão no peito esquerdo" /></Campo>
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex-1 text-sm text-muted-foreground">{pecas} peças{valor > 0 ? ` · custo estimado ${moeda(valor)}` : ""}</span>
          {enviado ? <Button variant="marca" disabled={ocupado} onClick={() => gravar(true)}>Salvar alterações</Button> : (
            <>
              <Button variant="outline" disabled={ocupado} onClick={() => gravar(false)}>Salvar rascunho</Button>
              <Button variant="marca" disabled={ocupado} onClick={() => gravar(true)}>Gerar pedido e e-mail</Button>
            </>
          )}
        </div>
      </Card>
      <CaixaEmail po={prev} aviso={!enviado ? (d.numero ? `rascunho nº ${nPedido(d.numero)}` : "o número do pedido é gerado ao salvar") : `pedido enviado em ${data(old!.data_envio)}`} />
    </div>
  );
}

function ListaPedidos({ onEditar }: { onEditar: (po: PedidoC) => void }) {
  const { base, calc } = useB();
  const [f, setF] = useState<"abertos" | "parcial" | "recebido" | "todos">("abertos");
  const [det, setDet] = useState<string | null>(null);
  const H = hoje();
  const pos = base.pedidos
    .filter((po) => { const st = statusPO(po); return f === "abertos" ? ["rascunho", "enviado", "parcial"].includes(st) : f === "todos" ? true : st === f; })
    .sort((a, b) => b.numero - a.numero);
  const poDet = det ? base.pedidos.find((x) => x.id === det) : null;
  return (
    <div className="space-y-3">
      {poDet && <PedidoDetalhe po={poDet} onFechar={() => setDet(null)} onEditar={(po) => { setDet(null); onEditar(po); }} />}
      <Segmentos valor={f} onChange={setF} opcoes={[["abertos", "Em aberto"], ["parcial", "Entrega parcial"], ["recebido", "Recebidos"], ["todos", "Todos"]]} />
      {!pos.length ? <Vazio titulo="Nenhum pedido aqui" descricao="Monte um pedido a partir da sugestão de compra." /> : (
        <TabelaCard>
          <table className="tabela">
            <thead><tr><th>Pedido</th><th>Fornecedor</th><th>Enviado</th><th>Previsão</th><th>Recebido</th><th>Situação</th></tr></thead>
            <tbody>
              {pos.map((po) => {
                const tot = soma(po.itens, (i) => i.qtd);
                const rec = soma(po.itens, (i) => Math.min(i.qtd, recebidoItem(po, i.id)));
                return (
                  <tr key={po.id} className="clicavel" tabIndex={0} onClick={() => setDet(po.id)} onKeyDown={(e) => e.key === "Enter" && setDet(po.id)}>
                    <td className="numtag">{nPedido(po.numero)}</td><td><b>{calc.fornMap.get(po.fornecedor_id)?.nome ?? "—"}</b></td><td>{data(po.data_envio)}</td>
                    <td>{data(po.previsao_entrega)}{poAtrasado(po, H) && <span className="sub font-semibold text-erro">{diffDias(po.previsao_entrega, H)} dias de atraso</span>}</td>
                    <td><div className="flex items-center gap-2"><Progresso valor={rec} total={tot} className="w-20" /><span className="text-xs tabular-nums">{rec}/{tot}</span></div></td>
                    <td><Selo e={PO_INFO[statusPO(po)]} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TabelaCard>
      )}
    </div>
  );
}

function PedidoDetalhe({ po, onFechar, onEditar }: { po: PedidoC; onFechar: () => void; onEditar: (po: PedidoC) => void }) {
  const { calc } = useB();
  const { pode } = useAuth();
  const nav = useNavigate();
  const { confirmar, dialogo } = useConfirmar();
  const f = calc.fornMap.get(po.fornecedor_id);
  const st = statusPO(po);
  const temEnt = po.entregas.length > 0;

  async function acao(k: "cancelar" | "encerrar" | "reabrir" | "excluir") {
    const textos = {
      excluir: ["Excluir este rascunho?", "O rascunho some da lista."],
      cancelar: ["Cancelar este pedido?", "Os itens voltam para a sugestão de compra."],
      encerrar: [`Encerrar as ${faltaPO(po)} peças que faltam?`, "Elas voltam para a sugestão de compra."],
      reabrir: ["Reabrir este pedido?", "O que falta volta a contar como a caminho."],
    }[k];
    if (!(await confirmar(textos[0], { descricao: textos[1], perigo: k !== "reabrir" }))) return;
    const r = await executar(async () => {
      if (k === "excluir") return db.remove("pedidos_fornecedor", { id: po.id });
      if (k === "cancelar") return db.update("pedidos_fornecedor", { id: po.id }, { status: "cancelado" });
      if (k === "encerrar") return db.update("pedidos_fornecedor", { id: po.id }, { saldo_encerrado: true });
      return db.update("pedidos_fornecedor", { id: po.id }, { saldo_encerrado: false, status: po.status === "cancelado" ? "enviado" : po.status });
    }, { excluir: "Rascunho excluído", cancelar: "Pedido cancelado", encerrar: "Pendência encerrada", reabrir: "Pedido reaberto" }[k]);
    if (r !== undefined) onFechar();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-3xl">
        {dialogo}
        <DialogHeader><DialogTitle>Pedido {nPedido(po.numero)} · {f?.nome}</DialogTitle></DialogHeader>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Selo e={PO_INFO[st]} />
          <span className="text-muted-foreground">Enviado em {data(po.data_envio)} · previsão {data(po.previsao_entrega)}</span>
          {poAtrasado(po) && <Badge variant="vermelho">{diffDias(po.previsao_entrega, hoje())} dias de atraso</Badge>}
        </div>
        <TabelaCard>
          <table className="tabela">
            <thead><tr><th>Produto</th><th>Tam.</th><th className="n">Pedido</th><th className="n">Recebido</th><th className="n">Falta</th></tr></thead>
            <tbody>
              {[...po.itens].sort((a, b) => a.nome.localeCompare(b.nome) || tamIdx(a.tamanho) - tamIdx(b.tamanho)).map((i) => {
                const r = recebidoItem(po, i.id);
                return <tr key={i.id}><td>{i.nome}</td><td><Tam t={i.tamanho} /></td><td className="n">{i.qtd}</td><td className="n">{r}</td><td className={i.qtd - r > 0 ? "n font-bold" : "n"}>{Math.max(0, i.qtd - r)}</td></tr>;
              })}
            </tbody>
          </table>
        </TabelaCard>
        {temEnt && (
          <div className="space-y-1 text-sm">
            <b>Entregas</b>
            {po.entregas.map((e) => (
              <p key={e.id} className="text-muted-foreground">{data(e.data)} · {soma(Object.values(e.itens), (x) => x)} peças{e.nota_fiscal ? ` · NF ${e.nota_fiscal}` : ""} · {calc.userMap.get(e.registrado_por ?? "") ?? "—"} · registrado em {dataHora(e.criado_em)}</p>
            ))}
          </div>
        )}
        {st !== "rascunho" && <CaixaEmail po={{ ...po, itens: po.itens }} />}
        <DialogFooter className="flex-wrap gap-2">
          {st === "rascunho" && <Button variant="outline" className="text-erro sm:mr-auto" onClick={() => acao("excluir")}>Excluir rascunho</Button>}
          {st === "enviado" && !temEnt && <Button variant="outline" className="text-erro sm:mr-auto" onClick={() => acao("cancelar")}>Cancelar pedido</Button>}
          {st === "parcial" && <Button variant="outline" className="text-erro sm:mr-auto" onClick={() => acao("encerrar")}>Encerrar pendência</Button>}
          {(st === "encerrado" || st === "cancelado") && <Button variant="outline" className="sm:mr-auto" onClick={() => acao("reabrir")}>Reabrir</Button>}
          {pode.direcao && st !== "rascunho" && st !== "cancelado" && <Button variant="outline" onClick={() => nav(`/financeiro?lancar=${po.id}`)}><Wallet /> Lançar pagamento</Button>}
          {poAberto(po) && <Button variant="outline" onClick={() => nav(`/chegada?pedido=${po.id}`)}><Truck /> Registrar chegada</Button>}
          {!["cancelado", "recebido", "encerrado"].includes(st) && <Button onClick={() => onEditar(po)}><Pencil /> Editar</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
