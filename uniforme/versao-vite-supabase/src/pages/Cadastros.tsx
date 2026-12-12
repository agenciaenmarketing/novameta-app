import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { db, useB } from "@/data";
import { executar } from "@/lib/acoes";
import { GRUPOS, ORDEM_GRUPOS } from "@/lib/constantes";
import { componentesDe, porNome, type ProdutoC } from "@/lib/dominio";
import { fmtIn, moeda, parseNum, r2 } from "@/lib/format";
import type { Grade, Produto } from "@/lib/tipos";
import { cn, uid } from "@/lib/utils";
import { Busca, Cabecalho, TabelaCard, Vazio } from "@/components/comum";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Campo, Checkbox, Input, Select } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { normalizar } from "@/lib/utils";

const margem = (preco?: number, custo?: number | null) => (preco && custo != null ? Math.round(((preco - custo) / preco) * 100) : null);

export default function Cadastros() {
  const { base, calc } = useB();
  const [pm, setPm] = useState<Partial<ProdutoC> | null>(null);
  const [q, setQ] = useState("");
  const prods = [...base.produtos].filter((p) => !q || normalizar(p.nome).includes(normalizar(q))).sort(porNome);
  return (
    <>
      <Cabecalho
        titulo="Produtos e preços"
        descricao="Preço de venda e custo por grade de tamanho. O custo é a soma dos componentes (confecção, bordado, etc.), cada um com o seu fornecedor."
        acoes={<Button variant="marca" onClick={() => setPm({})}><Plus /> Novo produto</Button>}
      />
      {pm && <ProdutoDialog p={pm} onFechar={() => setPm(null)} />}
      <Busca valor={q} onChange={setQ} placeholder="Buscar produto" />
      <div className="mt-3">
        {!prods.length ? <Vazio titulo="Nenhum produto encontrado" /> : (
          <TabelaCard>
            <table className="tabela">
              <thead>
                <tr><th>Produto</th>{ORDEM_GRUPOS.map((g) => <th key={g} className="n">{GRUPOS[g].rotulo}</th>)}<th className="n">Mín.</th></tr>
              </thead>
              <tbody>
                {prods.map((p) => (
                  <tr key={p.id} className={p.ativo === false ? "clicavel apagada" : "clicavel"} tabIndex={0} onClick={() => setPm(p)} onKeyDown={(e) => e.key === "Enter" && setPm(p)}>
                    <td className="min-w-[230px]">
                      <b>{p.nome}</b>{p.ativo === false && <Badge variant="cinza" className="ml-1.5">fora de venda</Badge>}
                      <span className="sub">{p.categoria} · {calc.fornMap.get(p.fornecedor_id ?? "")?.nome ?? "sem fornecedor"}</span>
                      <span className="sub">Custo: {componentesDe(p).join(" + ") || "não informado"}</span>
                    </td>
                    {ORDEM_GRUPOS.map((g) => {
                      const m = margem(p.precos[g], p.custos[g]);
                      return (
                        <td key={g} className="n whitespace-nowrap">
                          {p.precos[g] ? moeda(p.precos[g]!) : <span className="text-muted-foreground">—</span>}
                          {p.precos[g] && p.custos[g] != null && <span className={cn("sub", m != null && m < 20 && "text-erro")} title={`custo ${moeda(p.custos[g]!)}`}>margem {m}%</span>}
                        </td>
                      );
                    })}
                    <td className="n">{p.estoque_minimo ?? <span className="text-muted-foreground">{base.config.estoque_minimo_padrao}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TabelaCard>
        )}
      </div>
    </>
  );
}

interface Componente { chave: string; nome: string; fornecedor_id: string; valores: Record<Grade, string> }
const vazioGrades = () => Object.fromEntries(ORDEM_GRUPOS.map((g) => [g, ""])) as Record<Grade, string>;

function ProdutoDialog({ p, onFechar }: { p: Partial<ProdutoC>; onFechar: () => void }) {
  const { base } = useB();
  const [f, setF] = useState(() => ({
    nome: p.nome ?? "", categoria: p.categoria ?? "", fornecedor_id: p.fornecedor_id ?? "", minimo: p.estoque_minimo == null ? "" : String(p.estoque_minimo), ativo: p.ativo !== false,
    precos: Object.fromEntries(ORDEM_GRUPOS.map((g) => [g, fmtIn(p.precos?.[g] ?? "")])) as Record<Grade, string>,
  }));
  const [comps, setComps] = useState<Componente[]>(() => {
    const nomes = p.componentes?.length ? [...new Set(p.componentes.map((c) => c.componente))] : ["Confecção"];
    return nomes.map((nome) => {
      const cs = p.componentes?.filter((c) => c.componente === nome) ?? [];
      const valores = vazioGrades();
      for (const c of cs) valores[c.grade] = fmtIn(c.valor);
      return { chave: uid(), nome, fornecedor_id: cs[0]?.fornecedor_id ?? "", valores };
    });
  });
  const [ocupado, setOcupado] = useState(false);
  const up = (x: Partial<typeof f>) => setF((o) => ({ ...o, ...x }));
  const upC = (chave: string, x: Partial<Componente>) => setComps((cs) => cs.map((c) => (c.chave === chave ? { ...c, ...x } : c)));
  const cats = [...new Set(base.produtos.map((x) => x.categoria).filter(Boolean))];
  const grades = ORDEM_GRUPOS.filter((g) => f.precos[g] !== "" && parseNum(f.precos[g]) > 0);
  const total = (g: Grade) => {
    const vs = comps.filter((c) => c.valores[g] !== "");
    return vs.length ? r2(vs.reduce((s, c) => s + parseNum(c.valores[g]), 0)) : null;
  };
  const fornecedores = [...base.fornecedores].filter((x) => x.ativo !== false || x.id === f.fornecedor_id).sort(porNome);

  async function ok() {
    if (!f.nome.trim()) return toast.error("Informe o nome do produto.");
    if (!grades.length) return toast.error("Informe o preço de pelo menos uma grade.");
    const nomes = comps.map((c) => c.nome.trim()).filter(Boolean);
    if (new Set(nomes.map((n) => n.toLowerCase())).size !== nomes.length) return toast.error("Há dois componentes de custo com o mesmo nome.");
    const linha: Partial<Produto> = { nome: f.nome.trim(), categoria: f.categoria.trim(), fornecedor_id: f.fornecedor_id || null, estoque_minimo: f.minimo === "" ? null : parseInt(f.minimo), ativo: f.ativo };
    setOcupado(true);
    const r = await executar(async () => {
      const id = p.id ?? (await db.insert("produtos", [linha]))[0].id;
      if (p.id) await db.update("produtos", { id }, linha);
      const sem = ORDEM_GRUPOS.filter((g) => !grades.includes(g));
      if (sem.length) await db.remove("produto_precos", { produto_id: id, grade: sem });
      await db.upsert("produto_precos", grades.map((g) => ({ produto_id: id, grade: g, preco_venda: r2(parseNum(f.precos[g])) })), "produto_id,grade");
      await db.remove("produto_custos", { produto_id: id });
      const custos = comps.filter((c) => c.nome.trim()).flatMap((c) => grades.filter((g) => c.valores[g] !== "").map((g) => ({
        produto_id: id, componente: c.nome.trim(), fornecedor_id: c.fornecedor_id || null, grade: g, valor: r2(parseNum(c.valores[g])),
      })));
      if (custos.length) await db.insert("produto_custos", custos);
      return id;
    }, "Produto salvo");
    setOcupado(false);
    if (r) onFechar();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{p.id ? "Editar produto" : "Novo produto"}</DialogTitle>
          <DialogDescription>Deixe o preço vazio nas grades que o produto não tem.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
          <Campo rotulo="Nome"><Input value={f.nome} onChange={(e) => up({ nome: e.target.value })} /></Campo>
          <Campo rotulo="Categoria"><Input list="dl-cats" value={f.categoria} onChange={(e) => up({ categoria: e.target.value })} /><datalist id="dl-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist></Campo>
        </div>
        <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
          <Campo rotulo="Fornecedor principal (recebe o pedido de compra)">
            <Select value={f.fornecedor_id} onChange={(e) => up({ fornecedor_id: e.target.value })}><option value="">Sem fornecedor</option>{fornecedores.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</Select>
          </Campo>
          <Campo rotulo="Estoque mínimo por tamanho"><Input type="number" min={0} placeholder={`padrão: ${base.config.estoque_minimo_padrao}`} value={f.minimo} onChange={(e) => up({ minimo: e.target.value })} /></Campo>
        </div>

        <div className="overflow-x-auto rounded-lg border">
          <table className="tabela">
            <thead>
              <tr>
                <th className="min-w-[200px]">Grade</th>
                {ORDEM_GRUPOS.map((g) => <th key={g} className="n min-w-[96px]">{GRUPOS[g].rotulo}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr className="bg-accent/40">
                <td><b>Preço de venda</b></td>
                {ORDEM_GRUPOS.map((g) => (
                  <td key={g} className="n"><Input inputMode="decimal" className="ml-auto h-8 w-24 text-right" placeholder="não vende" aria-label={`Preço ${GRUPOS[g].rotulo}`} value={f.precos[g]} onChange={(e) => up({ precos: { ...f.precos, [g]: e.target.value } })} /></td>
                ))}
              </tr>
              {comps.map((c) => (
                <tr key={c.chave}>
                  <td>
                    <div className="flex items-start gap-1.5">
                      <div className="grid flex-1 gap-1">
                        <Input className="h-8" placeholder="Ex.: Bordado" value={c.nome} aria-label="Componente do custo" onChange={(e) => upC(c.chave, { nome: e.target.value })} />
                        <Select className="h-8 text-xs" value={c.fornecedor_id} aria-label="Fornecedor do componente" onChange={(e) => upC(c.chave, { fornecedor_id: e.target.value })}>
                          <option value="">Fornecedor do produto</option>
                          {fornecedores.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                        </Select>
                      </div>
                      <button className="mt-2 text-muted-foreground hover:text-destructive" aria-label="Remover componente" onClick={() => setComps((cs) => cs.filter((x) => x.chave !== c.chave))}><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                  {ORDEM_GRUPOS.map((g) => (
                    <td key={g} className="n align-top">
                      <Input inputMode="decimal" className="ml-auto h-8 w-24 text-right" placeholder="—" disabled={!grades.includes(g)} aria-label={`${c.nome || "Componente"} ${GRUPOS[g].rotulo}`} value={c.valores[g]} onChange={(e) => upC(c.chave, { valores: { ...c.valores, [g]: e.target.value } })} />
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <td colSpan={ORDEM_GRUPOS.length + 1}>
                  <Button size="sm" variant="outline" onClick={() => setComps((cs) => [...cs, { chave: uid(), nome: "", fornecedor_id: "", valores: vazioGrades() }])}><Plus /> Adicionar componente de custo</Button>
                </td>
              </tr>
              <tr className="font-semibold">
                <td>Custo total<span className="sub">margem sobre o preço</span></td>
                {ORDEM_GRUPOS.map((g) => {
                  const t = total(g);
                  const m = margem(parseNum(f.precos[g]) || undefined, t);
                  return (
                    <td key={g} className="n">
                      {grades.includes(g) && t != null ? moeda(t) : "—"}
                      {grades.includes(g) && m != null && <span className={cn("sub", m < 20 && "text-erro")}>{m}%</span>}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">Cada componente pode ter um fornecedor próprio (ex.: bordado). O pedido de compra usa o custo dos componentes daquele fornecedor; a margem usa o custo total.</p>
        <DialogFooter className="items-center">
          <label className="mr-auto flex items-center gap-2 text-sm"><Checkbox checked={f.ativo} onChange={(c) => up({ ativo: c })} /> À venda</label>
          <Button variant="outline" onClick={onFechar}>Cancelar</Button>
          <Button disabled={ocupado} onClick={ok}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
