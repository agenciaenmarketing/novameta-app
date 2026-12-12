import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthContext";
import { db, useB } from "@/data";
import { executar } from "@/lib/acoes";
import { MOTIVOS_AJUSTE, ORDEM_TAM } from "@/lib/constantes";
import { minDe, porNome, sku, soma, tamanhosDe, ZERO } from "@/lib/dominio";
import { data, hoje, moeda, num, tamRotulo } from "@/lib/format";
import { cn, normalizar } from "@/lib/utils";
import { Liberadas } from "@/components/vendas/Liberadas";
import { Aviso, Busca, Cabecalho, Kpi, Kpis, Secao, Segmentos, TabelaCard, useConfirmar, Vazio } from "@/components/comum";
import { Button } from "@/components/ui/button";
import { Campo, Checkbox, Input, Select } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function Estoque() {
  const { base, calc } = useB();
  const { pode } = useAuth();
  const [params, setParams] = useSearchParams();
  const { confirmar, dialogo } = useConfirmar();
  const cfg = base.config;
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [forn, setForn] = useState("");
  const [baixo, setBaixo] = useState(false);
  const [cont, setCont] = useState<Record<string, string> | null>(null);
  const [aj, setAj] = useState(params.get("ajuste") === "1");
  const [ocupado, setOcupado] = useState(false);
  const [liberadas, setLiberadas] = useState<string[]>([]);
  useEffect(() => { if (!aj && params.get("ajuste")) setParams({}, { replace: true }); }, [aj, params, setParams]);

  const prods = base.produtos
    .filter((p) => p.ativo !== false)
    .filter((p) => (!cat || p.categoria === cat) && (!forn || p.fornecedor_id === forn) && (!q || normalizar(p.nome).includes(normalizar(q))))
    .filter((p) => !baixo || tamanhosDe(p).some((t) => (calc.est.get(sku(p.id, t.tam)) || ZERO).livre < minDe(p, cfg)))
    .sort(porNome);
  const cols = ORDEM_TAM.filter((t) => prods.some((p) => tamanhosDe(p).some((x) => x.tam === t)));
  const cats = [...new Set(base.produtos.map((p) => p.categoria).filter(Boolean))].sort();
  let pecas = 0, valor = 0;
  for (const p of base.produtos) {
    if (p.ativo === false) continue;
    for (const t of tamanhosDe(p)) { const l = Math.max(0, (calc.est.get(sku(p.id, t.tam)) || ZERO).livre); pecas += l; valor += l * t.preco; }
  }
  const separadas = soma(calc.est.values(), (o) => o.res);

  async function salvarContagem() {
    const itens: { produto_id: string; tamanho: string; delta: number }[] = [];
    for (const [k, val] of Object.entries(cont ?? {})) {
      if (val === "") continue;
      const n = parseInt(val);
      if (isNaN(n)) continue;
      const atual = (calc.est.get(k) || ZERO).livre;
      if (n !== atual) { const [pid, t] = k.split("|"); itens.push({ produto_id: pid, tamanho: t, delta: n - atual }); }
    }
    if (!itens.length) { setCont(null); return toast.info("Nenhuma diferença encontrada na contagem."); }
    setOcupado(true);
    const lib = await executar(() => db.registrarAjuste(hoje(), "Contagem de inventário", `${itens.length} tamanho(s) corrigido(s)`, itens), "Contagem salva");
    setOcupado(false);
    if (lib) { setCont(null); setLiberadas(lib); }
  }
  async function desfazer(id: string) {
    if (!(await confirmar("Desfazer este ajuste?", { descricao: "As quantidades voltam ao que eram antes dele.", perigo: true, acao: "Desfazer" }))) return;
    executar(() => db.remove("ajustes_estoque", { id }), "Ajuste desfeito");
  }
  const ajustes = [...base.ajustes].sort((a, b) => (b.criado_em || b.data).localeCompare(a.criado_em || a.data)).slice(0, 10);

  return (
    <>
      {dialogo}
      <Cabecalho
        titulo="Estoque"
        descricao="Calculado a partir das entradas dos fornecedores, vendas, encomendas separadas e ajustes. Nada é digitado à mão, exceto contagens e ajustes."
        acoes={cont ? (
          <><Button variant="outline" onClick={() => setCont(null)}>Descartar contagem</Button><Button variant="marca" disabled={ocupado} onClick={salvarContagem}>Salvar contagem</Button></>
        ) : (
          <>
            <Button variant="outline" onClick={() => setAj(true)}>Ajuste / entrada avulsa</Button>
            {pode.direcao && <Button variant="marca" onClick={() => setCont(Object.fromEntries(prods.flatMap((p) => tamanhosDe(p).map((t) => [sku(p.id, t.tam), String((calc.est.get(sku(p.id, t.tam)) || ZERO).livre)]))))}>Fazer contagem</Button>}
          </>
        )}
      />
      {aj && <AjusteDialog onFechar={() => setAj(false)} onLiberadas={setLiberadas} />}
      <Kpis className="xl:grid-cols-4">
        <Kpi rotulo="Peças livres em estoque" valor={num(pecas)} detalhe={`valor de venda ${moeda(valor)}`} />
        <Kpi rotulo="Separadas para encomendas" valor={num(separadas)} detalhe="aguardando retirada" />
        <Kpi rotulo="Tamanhos abaixo do mínimo" valor={num(calc.abaixoMin)} tom={calc.abaixoMin ? "down" : ""} detalhe={`mínimo padrão ${cfg.estoque_minimo_padrao} un.`} />
        <Kpi rotulo="A caminho dos fornecedores" valor={num(soma(calc.est.values(), (o) => o.cam))} detalhe={`${calc.abertosPO.length} pedido(s) aberto(s)`} />
      </Kpis>
      {liberadas.length > 0 && <div className="mt-4"><Liberadas ids={liberadas} titulo="Encomendas separadas para retirada" /></div>}
      {cont && <Aviso className="mt-4"><AlertTriangle className="h-4 w-4 shrink-0" /><span>Modo contagem: digite a quantidade <b>livre</b> que está na prateleira. Não conte as peças já separadas para encomendas (prontas para retirada). Só as diferenças serão gravadas como ajuste.</span></Aviso>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Busca valor={q} onChange={setQ} placeholder="Buscar produto" />
        <Select className="w-48" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Todas as categorias</option>{cats.map((c) => <option key={c}>{c}</option>)}</Select>
        <Select className="w-52" value={forn} onChange={(e) => setForn(e.target.value)}><option value="">Todos os fornecedores</option>{base.fornecedores.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</Select>
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={baixo} onChange={setBaixo} /> Só abaixo do mínimo</label>
      </div>
      <div className="my-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded bg-red-100 dark:bg-red-900/50" />zerado</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded bg-marca-laranja/25" />abaixo do mínimo</span>
        <span><b className="text-marca-roxo">+2</b> a caminho</span>
        <span><b className="text-marca-laranja">e1</b> encomendas aguardando</span>
      </div>
      {!prods.length ? <Vazio titulo="Nenhum produto neste filtro" /> : (
        <TabelaCard>
          <table className="tabela">
            <thead><tr><th>Produto</th>{cols.map((t) => <th key={t} className="c">{tamRotulo(t)}</th>)}<th className="n">Total</th></tr></thead>
            <tbody>
              {prods.map((p) => {
                const min = minDe(p, cfg);
                const ts = new Set(tamanhosDe(p).map((t) => t.tam));
                let tot = 0;
                return (
                  <tr key={p.id}>
                    <td className="min-w-[200px]"><b>{p.nome}</b><span className="sub">{calc.fornMap.get(p.fornecedor_id ?? "")?.nome ?? "Sem fornecedor"} · mín. {min}</span></td>
                    {cols.map((t) => {
                      if (!ts.has(t)) return <td key={t} className="c bg-muted/40" />;
                      const k = sku(p.id, t);
                      const o = calc.est.get(k) || ZERO;
                      tot += o.livre;
                      if (cont) return <td key={t} className="c"><Input type="number" min={0} className="mx-auto h-8 w-14 px-1 text-center" aria-label={`${p.nome} ${tamRotulo(t)}`} value={cont[k] ?? ""} onChange={(e) => setCont({ ...cont, [k]: e.target.value })} /></td>;
                      return (
                        <td key={t} className={cn("c tabular-nums", o.livre <= 0 ? "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300" : o.livre < min && "bg-marca-laranja/15")}>
                          <b>{o.livre}</b>
                          {(o.cam > 0 || o.agu > 0) && (
                            <span className="block text-[10px] leading-tight">
                              {o.cam > 0 && <span className="text-marca-roxo">+{o.cam}</span>}{o.cam > 0 && o.agu > 0 && " "}{o.agu > 0 && <span className="font-semibold text-marca-laranja">e{o.agu}</span>}
                            </span>
                          )}
                        </td>
                      );
                    })}
                    <td className="n font-semibold">{tot}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TabelaCard>
      )}
      {ajustes.length > 0 && (
        <Secao titulo="Últimos ajustes" detalhe="Contagens, entradas avulsas, devoluções e perdas">
          <TabelaCard>
            <table className="tabela">
              <thead><tr><th>Data</th><th>Motivo</th><th>Itens</th><th className="n">Peças</th><th>Por</th><th /></tr></thead>
              <tbody>
                {ajustes.map((a) => {
                  const s = soma(a.itens, (i) => i.delta);
                  return (
                    <tr key={a.id}>
                      <td>{data(a.data)}</td>
                      <td>{a.motivo}{a.obs && <span className="sub">{a.obs}</span>}</td>
                      <td className="max-w-[320px] text-xs">{a.itens.slice(0, 3).map((i) => `${calc.prodMap.get(i.produto_id)?.nome ?? "?"} ${tamRotulo(i.tamanho)} (${i.delta > 0 ? "+" : ""}${i.delta})`).join(", ")}{a.itens.length > 3 && ` e mais ${a.itens.length - 3}`}</td>
                      <td className="n">{s > 0 ? "+" : ""}{s}</td>
                      <td className="text-xs">{calc.userMap.get(a.criado_por ?? "") ?? "—"}</td>
                      <td>{pode.direcao && <button className="text-muted-foreground hover:text-destructive" aria-label="Desfazer ajuste" title="Desfazer ajuste" onClick={() => desfazer(a.id)}><Trash2 className="h-4 w-4" /></button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TabelaCard>
        </Secao>
      )}
    </>
  );
}

function AjusteDialog({ onFechar, onLiberadas }: { onFechar: () => void; onLiberadas: (ids: string[]) => void }) {
  const { base, calc } = useB();
  const prods = base.produtos.filter((p) => p.ativo !== false).sort(porNome);
  const [pid, setPid] = useState(prods[0]?.id ?? "");
  const tams = tamanhosDe(calc.prodMap.get(pid));
  const [tam, setTam] = useState(tams[0]?.tam ?? "");
  const [dir, setDir] = useState<"1" | "-1">("1");
  const [q, setQ] = useState("1");
  const [mot, setMot] = useState(MOTIVOS_AJUSTE[0]);
  const [obs, setObs] = useState("");
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => setTam(tamanhosDe(calc.prodMap.get(pid))[0]?.tam ?? ""), [pid, calc.prodMap]);
  const atual = (calc.est.get(sku(pid, tam)) || ZERO).livre;
  const n = parseInt(q) || 0;
  async function ok() {
    if (!pid || !tam || n <= 0) return toast.error("Informe produto, tamanho e quantidade.");
    setOcupado(true);
    const lib = await executar(() => db.registrarAjuste(hoje(), mot, obs, [{ produto_id: pid, tamanho: tam, delta: +dir * n }]), "Estoque ajustado");
    setOcupado(false);
    if (lib) { onLiberadas(lib); onFechar(); }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Ajuste de estoque</DialogTitle></DialogHeader>
        <Segmentos valor={dir} onChange={setDir} opcoes={[["1", "Entrada (+)"], ["-1", "Saída (−)"]]} />
        <div className="grid gap-3 sm:grid-cols-4">
          <Campo rotulo="Produto" className="sm:col-span-2"><Select value={pid} onChange={(e) => setPid(e.target.value)}>{prods.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</Select></Campo>
          <Campo rotulo="Tamanho"><Select value={tam} onChange={(e) => setTam(e.target.value)}>{tams.map((t) => <option key={t.tam} value={t.tam}>{tamRotulo(t.tam)}</option>)}</Select></Campo>
          <Campo rotulo="Quantidade"><Input type="number" min={1} value={q} onChange={(e) => setQ(e.target.value)} /></Campo>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Motivo"><Select value={mot} onChange={(e) => setMot(e.target.value)}>{MOTIVOS_AJUSTE.map((m) => <option key={m}>{m}</option>)}</Select></Campo>
          <Campo rotulo="Observação"><Input value={obs} onChange={(e) => setObs(e.target.value)} /></Campo>
        </div>
        <Aviso tom="neutro"><span>Estoque livre atual: <b>{atual}</b> → depois do ajuste: <b>{atual + +dir * n}</b>{dir === "1" && " · encomendas que esperam por esta peça são separadas automaticamente."}</span></Aviso>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>Cancelar</Button>
          <Button disabled={ocupado} onClick={ok}>Salvar ajuste</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
