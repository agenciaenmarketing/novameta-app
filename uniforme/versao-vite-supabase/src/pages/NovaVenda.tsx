import { useMemo, useState } from "react";
import { CheckCircle2, Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { db, useB } from "@/data";
import { executar } from "@/lib/acoes";
import { CANAIS, FORMAS } from "@/lib/constantes";
import {
  ativos, calcDesconto, faixaPreco, pagInfo, porNome, resumoItens, saldoV, sku, soma, tamanhosDe, totV, ZERO, type ProdutoC, type Tamanho,
} from "@/lib/dominio";
import { data, hoje, moeda, num, nVenda, parseNum, r2, tamRotulo } from "@/lib/format";
import type { Aluno, Canal, Forma, TipoDesconto } from "@/lib/tipos";
import { cn, normalizar, uid } from "@/lib/utils";
import { AlunoPicker, NovoAlunoDialog } from "@/components/Alunos";
import { CampoDesconto } from "@/components/vendas/CampoDesconto";
import { Busca, Cabecalho, Segmentos, Selo, Tam, Vazio } from "@/components/comum";
import { BotoesRecibo } from "@/components/vendas/AcoesRecibo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Campo, Input, Select } from "@/components/ui/input";

interface Linha { id: string; k: string; produto_id: string; nome: string; tamanho: string; qtd: number; preco: number; custo: number | null; tipo: "pronta" | "encomenda" }
type AlunoSel = (Partial<Aluno> & { nome: string; avulso?: boolean }) | null;

export default function NovaVenda() {
  const { base, calc } = useB();
  const [aluno, setAluno] = useState<AlunoSel>(null);
  const [novoAluno, setNovoAluno] = useState<string | null>(null);
  const [canal, setCanal] = useState<Canal>("Secretaria");
  const [cart, setCart] = useState<Linha[]>([]);
  const [desc, setDesc] = useState("");
  const [descTipo, setDescTipo] = useState<TipoDesconto>("valor");
  const [pag, setPag] = useState({ pronta: "pago" as "pago" | "pendente", enc: "retirada" as "pago" | "retirada" | "sinal", sinal: "", forma: "PIX" as Forma, parcelas: 1 });
  const [obs, setObs] = useState("");
  const [busca, setBusca] = useState("");
  const [cat, setCat] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [feitaId, setFeitaId] = useState<string | null>(null);

  const prods = useMemo(() => base.produtos.filter((p) => p.ativo !== false).sort(porNome), [base.produtos]);
  const cats = [...new Set(prods.map((p) => p.categoria).filter(Boolean))].sort();
  const lista = prods.filter((p) => (!cat || p.categoria === cat) && (!busca || normalizar(p.nome).includes(normalizar(busca))));
  const livre = (k: string) => (calc.est.get(k) || ZERO).livre;
  const usado = (k: string, exceto?: string) => soma(cart.filter((l) => l.k === k && l.tipo === "pronta" && l.id !== exceto), (l) => l.qtd);
  const disp = (k: string, exceto?: string) => livre(k) - usado(k, exceto);

  function addItem(p: ProdutoC, t: Tamanho) {
    const k = sku(p.id, t.tam);
    const tipo = disp(k) >= 1 ? "pronta" : "encomenda";
    setCart((c) => {
      const i = c.findIndex((l) => l.k === k && l.tipo === tipo);
      if (i >= 0) return c.map((l, j) => (j === i ? { ...l, qtd: l.qtd + 1 } : l));
      return [...c, { id: uid(), k, produto_id: p.id, nome: p.nome, tamanho: t.tam, qtd: 1, preco: t.preco, custo: t.custo, tipo }];
    });
    toast.success(`${p.nome} ${tamRotulo(t.tam)} — ${tipo === "pronta" ? "pronta entrega" : "encomenda"}`, { duration: 1500 });
  }
  function setQtd(l: Linha, q: number) {
    if (q < 1) return setCart((c) => c.filter((x) => x.id !== l.id));
    if (l.tipo === "pronta" && q > l.qtd && disp(l.k, l.id) < q) {
      const max = Math.max(0, disp(l.k, l.id));
      const resto = q - max;
      setCart((c) => {
        const n = c.map((x) => (x.id === l.id ? { ...x, qtd: max } : x)).filter((x) => x.qtd > 0);
        const j = n.findIndex((x) => x.k === l.k && x.tipo === "encomenda");
        if (j >= 0) n[j] = { ...n[j], qtd: n[j].qtd + resto };
        else n.push({ ...l, id: uid(), qtd: resto, tipo: "encomenda" });
        return n;
      });
      return toast.warning(`Só há ${max} em estoque. ${resto} un. foi para encomenda.`);
    }
    setCart((c) => c.map((x) => (x.id === l.id ? { ...x, qtd: q } : x)));
  }
  function setTipo(l: Linha, tipo: Linha["tipo"]) {
    if (tipo === "pronta" && disp(l.k, l.id) < l.qtd) return toast.warning("Estoque insuficiente para pronta entrega.");
    setCart((c) => c.map((x) => (x.id === l.id ? { ...x, tipo } : x)));
  }

  const subP = r2(soma(cart.filter((l) => l.tipo === "pronta"), (l) => l.qtd * l.preco));
  const subE = r2(soma(cart.filter((l) => l.tipo === "encomenda"), (l) => l.qtd * l.preco));
  const sub = r2(subP + subE);
  const descN = calcDesconto(sub, descTipo, parseNum(desc));
  const total = r2(sub - descN);
  const f = sub > 0 ? total / sub : 1;
  let agora = 0;
  if (subP > 0 && pag.pronta === "pago") agora += subP * f;
  if (subE > 0) {
    if (pag.enc === "pago") agora += subE * f;
    else if (pag.enc === "sinal") agora += parseNum(pag.sinal);
  }
  agora = r2(Math.min(agora, total));
  const depois = r2(total - agora);

  async function registrar() {
    if (!aluno || !aluno.nome?.trim()) return toast.error("Escolha o aluno antes de registrar.");
    if (!cart.length) return toast.error("Adicione pelo menos um produto.");
    setOcupado(true);
    const agoraIso = new Date().toISOString();
    const v = await executar(() => db.salvarVenda(
      {
        aluno_id: aluno.id ?? null, aluno_nome: aluno.nome.trim(), aluno_serie: aluno.serie ?? "", aluno_turma: aluno.turma ?? "",
        aluno_responsavel: aluno.responsavel ?? "", aluno_telefone: aluno.telefone ?? "", canal, desconto: descN,
        desconto_tipo: descTipo, desconto_percentual: descTipo === "percentual" && descN > 0 ? Math.min(100, parseNum(desc)) : null, obs: obs.trim(),
      },
      cart.map((l) => ({
        produto_id: l.produto_id, nome: l.nome, tamanho: l.tamanho, qtd: l.qtd, preco_unit: l.preco, custo: l.custo, tipo: l.tipo,
        status: l.tipo === "pronta" ? "entregue" : "aguardando", entregue_em: l.tipo === "pronta" ? agoraIso : null,
      })),
      agora > 0 ? [{ forma: pag.forma, parcelas: pag.forma === "Cartão de crédito" ? pag.parcelas : 1, valor: agora, data: hoje() }] : [],
    ));
    setOcupado(false);
    if (v) {
      setFeitaId(v.id);
      toast.success(`Venda nº ${nVenda(v.numero)} registrada`);
      window.scrollTo(0, 0);
    }
  }
  function nova() {
    setAluno(null); setCart([]); setDesc(""); setDescTipo("valor"); setObs(""); setCanal("Secretaria"); setAberto(null); setFeitaId(null);
    setPag({ pronta: "pago", enc: "retirada", sinal: "", forma: "PIX", parcelas: 1 });
  }

  const hist = aluno?.id ? base.vendas.filter((v) => v.aluno_id === aluno.id && !v.cancelada).sort((a, b) => b.data.localeCompare(a.data)) : [];
  const saldoAluno = r2(soma(hist, (v) => saldoV(v)));
  const feita = feitaId ? base.vendas.find((v) => v.id === feitaId) : null;

  if (feita) {
    const temEnc = ativos(feita).some((i) => i.tipo === "encomenda");
    return (
      <>
        <Cabecalho titulo="Venda registrada" descricao={`Nº ${nVenda(feita.numero)} · ${feita.aluno_nome} · ${moeda(totV(feita))}`} />
        <Card className="max-w-2xl space-y-4 p-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-9 w-9 shrink-0 text-ok" />
            <div>
              <p className="text-lg font-semibold">Pedido nº {nVenda(feita.numero)} salvo</p>
              <p className="text-sm text-muted-foreground">
                {temEnc ? "Os itens de encomenda já aparecem em Encomendas e entram na sugestão de compra ao fornecedor." : "Itens entregues e estoque atualizado."}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2"><Selo e={pagInfo(feita)} />{temEnc && <Badge variant="amarelo">Com encomenda</Badge>}<Badge variant="cinza">Pedido por {feita.canal}</Badge></div>
          <div className="flex flex-wrap gap-2">
            <BotoesRecibo v={feita} />
            <Button variant="marca" onClick={nova}><Plus /> Nova venda</Button>
          </div>
          <p className="text-xs text-muted-foreground">O recibo sai em duas vias (responsável e secretaria) numa folha A4, com linha de corte.</p>
        </Card>
      </>
    );
  }

  return (
    <>
      <Cabecalho titulo="Nova venda" descricao="Com estoque, o item sai na hora como pronta entrega. Sem estoque, vira encomenda e entra na sugestão de compra." />
      {novoAluno !== null && (
        <NovoAlunoDialog inicial={novoAluno} alunos={base.alunos} onFechar={() => setNovoAluno(null)} onSalvo={(a) => { setAluno(a); setNovoAluno(null); }} />
      )}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1fr)_320px] md:items-start xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          <Card className="p-4">
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-marca-amarelo text-xs font-bold text-marca-grafite">1</span>
              <h3 className="font-semibold">Aluno</h3>
              <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
                <span className="text-xs text-muted-foreground">Pedido feito por</span>
                <Segmentos pequeno valor={canal} onChange={setCanal} opcoes={CANAIS.map((c) => [c, c])} />
              </div>
            </div>
            {!aluno ? (
              <div className="space-y-2">
                <AlunoPicker alunos={base.alunos} onEscolher={setAluno} onNovo={setNovoAluno} />
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>{base.alunos.length ? `${num(base.alunos.length)} alunos na base.` : "A base de alunos está vazia. Importe a planilha em Alunos."}</span>
                  <Button variant="ghost" size="sm" onClick={() => setAluno({ avulso: true, nome: "", serie: "", turma: "", responsavel: "", telefone: "" })}>Venda sem cadastro</Button>
                </div>
              </div>
            ) : aluno.avulso ? (
              <div className="space-y-3 rounded-md border p-3">
                <div className="flex items-center"><b className="text-sm">Venda sem cadastro</b><Button variant="ghost" size="sm" className="ml-auto" onClick={() => setAluno(null)}>Buscar na base</Button></div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Campo rotulo="Nome do aluno"><Input value={aluno.nome} onChange={(e) => setAluno({ ...aluno, nome: e.target.value })} /></Campo>
                  <Campo rotulo="Série"><Input value={aluno.serie} onChange={(e) => setAluno({ ...aluno, serie: e.target.value })} /></Campo>
                  <Campo rotulo="Responsável"><Input value={aluno.responsavel} onChange={(e) => setAluno({ ...aluno, responsavel: e.target.value })} /></Campo>
                  <Campo rotulo="Telefone"><Input type="tel" value={aluno.telefone} onChange={(e) => setAluno({ ...aluno, telefone: e.target.value })} /></Campo>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-start gap-3 rounded-md border bg-accent/40 p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{aluno.nome}</p>
                  <p className="text-sm text-muted-foreground">
                    {[aluno.serie, aluno.turma && "turma " + aluno.turma].filter(Boolean).join(" · ") || "Sem série"}
                    {aluno.responsavel ? " · Resp.: " + aluno.responsavel : ""}{aluno.telefone ? " · " + aluno.telefone : ""}
                  </p>
                  {hist.length ? (
                    <div className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                      <p className="font-semibold text-foreground">Histórico: {hist.length} compra{hist.length > 1 ? "s" : ""} · {moeda(soma(hist, (v) => totV(v)))}</p>
                      {hist.slice(0, 3).map((v) => <p key={v.id}>{data(v.data)} · nº {nVenda(v.numero)} · {resumoItens(v)}</p>)}
                    </div>
                  ) : <p className="mt-1 text-xs text-muted-foreground">Primeira compra deste aluno.</p>}
                  {saldoAluno > 0 && <Badge variant="vermelho" className="mt-2">Tem {moeda(saldoAluno)} em aberto</Badge>}
                </div>
                <Button variant="outline" size="sm" onClick={() => setAluno(null)}>Trocar aluno</Button>
              </div>
            )}
          </Card>

          <Card className="p-4">
            <div className="mb-3 flex items-center gap-3">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-marca-amarelo text-xs font-bold text-marca-grafite">2</span>
              <h3 className="font-semibold">Produtos</h3>
            </div>
            <Busca valor={busca} onChange={setBusca} placeholder="Buscar produto" className="sm:w-full" />
            <div className="mt-3 flex flex-wrap gap-1.5">
              {["", ...cats].map((c) => (
                <button key={c || "todos"} onClick={() => setCat(c)} className={cn("rounded-full border px-3 py-1 text-xs font-medium", cat === c ? "border-marca-grafite bg-marca-grafite text-white dark:border-marca-amarelo dark:bg-marca-amarelo dark:text-marca-grafite" : "hover:bg-muted")}>
                  {c || "Todos"}
                </button>
              ))}
            </div>
            {!prods.length ? (
              <div className="mt-3"><Vazio titulo="Nenhum produto cadastrado" descricao="A direção cadastra produtos e preços em Produtos e preços." /></div>
            ) : (
              <div className="mt-3 divide-y rounded-md border">
                {lista.map((p) => {
                  const tams = tamanhosDe(p);
                  const totL = soma(tams, (t) => Math.max(0, disp(sku(p.id, t.tam))));
                  const open = aberto === p.id;
                  return (
                    <div key={p.id} className={cn(open && "bg-muted/30")}>
                      <button className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted/40" aria-expanded={open} onClick={() => setAberto(open ? null : p.id)}>
                        <span className="min-w-0 flex-1"><span className="block text-sm font-medium leading-snug">{p.nome}</span><span className="sub">{p.categoria} · {faixaPreco(p)}</span></span>
                        <Badge className="shrink-0" variant={totL > 0 ? "verde" : "cinza"}>{totL > 0 ? `${totL} em estoque` : "Sem estoque"}</Badge>
                      </button>
                      {open && (
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2 px-3 pb-3">
                          {tams.map((t) => {
                            const l = disp(sku(p.id, t.tam));
                            return (
                              <button key={t.tam} onClick={() => addItem(p, t)} aria-label={`Adicionar ${p.nome} tamanho ${tamRotulo(t.tam)}`}
                                className={cn("flex flex-col items-center rounded-md border bg-card px-2 py-2 text-center transition hover:border-marca-grafite hover:shadow-sm dark:hover:border-marca-amarelo", l <= 0 && "border-dashed")}>
                                <b className="text-base">{tamRotulo(t.tam)}</b>
                                <small className={cn("whitespace-nowrap text-[11px]", l > 0 ? "text-ok" : "text-marca-laranja")}>{l > 0 ? `estoque: ${l}` : "encomenda"}</small>
                                <em className="text-xs not-italic text-muted-foreground">{moeda(t.preco)}</em>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
                {!lista.length && <p className="p-3 text-sm text-muted-foreground">Nenhum produto encontrado.</p>}
              </div>
            )}
          </Card>
        </div>

        {cart.length > 0 && (
          <button
            className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 flex items-center justify-between rounded-lg bg-marca-grafite px-4 py-3 text-sm font-semibold text-white shadow-lg md:hidden"
            onClick={() => document.getElementById("pdv-pedido")?.scrollIntoView({ behavior: "smooth", block: "start" })}
          >
            <span className="flex items-center gap-2"><ShoppingCart className="h-4 w-4" /> Ver pedido · {soma(cart, (l) => l.qtd)} peça(s)</span>
            <span className="text-marca-amarelo">{moeda(total)}</span>
          </button>
        )}

        <Card id="pdv-pedido" className="mb-20 scroll-mt-20 overflow-hidden md:sticky md:top-20 md:mb-0 lg:top-6">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h3 className="font-semibold">Pedido</h3>
            <span className="text-xs text-muted-foreground">{cart.length ? `${soma(cart, (l) => l.qtd)} peça(s)` : ""}</span>
          </div>
          <div className="divide-y md:max-h-[38vh] md:overflow-y-auto">
            {!cart.length ? <p className="p-4 text-sm text-muted-foreground">Toque num produto e escolha o tamanho para adicionar.</p> : cart.map((l) => {
              const podePronta = disp(l.k, l.id) >= l.qtd;
              return (
                <div key={l.id} className="space-y-2 px-4 py-3">
                  <div className="flex gap-2">
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{l.nome}</p><p className="text-xs text-muted-foreground">{moeda(l.preco)} cada</p></div>
                    <b className="text-sm tabular-nums">{moeda(l.qtd * l.preco)}</b>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Tam t={l.tamanho} />
                    <div className="flex items-center rounded-md border">
                      <button className="px-2 py-1" aria-label="Diminuir" onClick={() => setQtd(l, l.qtd - 1)}><Minus className="h-3.5 w-3.5" /></button>
                      <span className="w-6 text-center text-sm tabular-nums">{l.qtd}</span>
                      <button className="px-2 py-1" aria-label="Aumentar" onClick={() => setQtd(l, l.qtd + 1)}><Plus className="h-3.5 w-3.5" /></button>
                    </div>
                    <div className="seg sm">
                      <button data-on={l.tipo === "pronta"} disabled={!podePronta && l.tipo !== "pronta"} className="disabled:opacity-40" onClick={() => setTipo(l, "pronta")}>Pronta</button>
                      <button data-on={l.tipo === "encomenda"} onClick={() => setTipo(l, "encomenda")}>Encomenda</button>
                    </div>
                    <button className="ml-auto text-muted-foreground hover:text-destructive" aria-label="Remover" onClick={() => setCart((c) => c.filter((x) => x.id !== l.id))}><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              );
            })}
          </div>
          {cart.length > 0 && (
            <>
              <div className="space-y-1.5 border-t bg-muted/40 px-4 py-3 text-sm">
                {subP > 0 && <p className="flex justify-between"><span>Pronta entrega</span><span className="tabular-nums">{moeda(subP)}</span></p>}
                {subE > 0 && <p className="flex justify-between"><span>Encomenda</span><span className="tabular-nums">{moeda(subE)}</span></p>}
                <CampoDesconto valor={desc} tipo={descTipo} onValor={setDesc} onTipo={setDescTipo} descontoReais={descN} />
                <p className="flex justify-between pt-1 text-base font-semibold"><span>Total</span><span className="tabular-nums">{moeda(total)}</span></p>
              </div>
              <div className="space-y-3 border-t px-4 py-3">
                {subP > 0 && (
                  <div className="space-y-1.5">
                    <p className="flex justify-between text-sm"><span>Pronta entrega</span><span className="tabular-nums">{moeda(subP * f)}</span></p>
                    <Segmentos pequeno valor={pag.pronta} onChange={(v) => setPag({ ...pag, pronta: v })} opcoes={[["pago", "Pago agora"], ["pendente", "Fica pendente"]]} />
                  </div>
                )}
                {subE > 0 && (
                  <div className="space-y-1.5">
                    <p className="flex justify-between text-sm"><span>Encomenda já foi paga?</span><span className="tabular-nums">{moeda(subE * f)}</span></p>
                    <Segmentos pequeno valor={pag.enc} onChange={(v) => setPag({ ...pag, enc: v })} opcoes={[["pago", "Sim, paga"], ["retirada", "Não, paga na retirada"], ["sinal", "Sinal"]]} />
                    {pag.enc === "sinal" && (
                      <div className="flex items-center gap-2 text-sm"><span className="text-muted-foreground">Valor do sinal</span><Input className="h-8 w-28 text-right" inputMode="decimal" placeholder="0,00" value={pag.sinal} onChange={(e) => setPag({ ...pag, sinal: e.target.value })} /></div>
                    )}
                  </div>
                )}
                {agora > 0 && (
                  <div className="grid grid-cols-2 gap-2">
                    <Campo rotulo="Forma de pagamento" className={pag.forma === "Cartão de crédito" ? "" : "col-span-2"}>
                      <Select value={pag.forma} onChange={(e) => setPag({ ...pag, forma: e.target.value as Forma })}>{FORMAS.map((x) => <option key={x}>{x}</option>)}</Select>
                    </Campo>
                    {pag.forma === "Cartão de crédito" && (
                      <Campo rotulo="Parcelas">
                        <Select value={pag.parcelas} onChange={(e) => setPag({ ...pag, parcelas: +e.target.value })}>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}x</option>)}</Select>
                      </Campo>
                    )}
                  </div>
                )}
              </div>
              <div className="space-y-1 border-t bg-muted/40 px-4 py-3 text-sm">
                <p className="flex justify-between"><span>Recebido agora</span><b className="tabular-nums">{moeda(agora)}</b></p>
                <p className="flex justify-between"><span>Fica a receber</span><b className={cn("tabular-nums", depois > 0 && "text-erro")}>{moeda(depois)}</b></p>
              </div>
              <div className="space-y-2 border-t px-4 py-3">
                <Campo rotulo="Observação (opcional)"><Input value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: troca combinada, entregar ao irmão" /></Campo>
                <Button variant="marca" size="lg" className="w-full" disabled={ocupado} onClick={registrar}>{ocupado ? "Salvando…" : "Registrar venda"}</Button>
                <Button variant="ghost" size="sm" className="w-full" onClick={() => setCart([])}>Limpar pedido</Button>
              </div>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
