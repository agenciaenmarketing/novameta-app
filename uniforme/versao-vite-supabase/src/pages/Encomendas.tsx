import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CheckCheck, Download, MessageCircle, Tag } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthContext";
import { db, useB } from "@/data";
import { executar } from "@/lib/acoes";
import { FORMAS } from "@/lib/constantes";
import { diffDias, data, fDias, fmtIn, hoje, moeda, num, nVenda, parseNum, r2 } from "@/lib/format";
import { itemInfo, linkWhats, msgChegada, msgDisponivel, pagInfo, saldoV, sku, soma, ZERO, type VendaC } from "@/lib/dominio";
import { etiquetaPDF } from "@/lib/pdf";
import type { Forma, VendaItem } from "@/lib/tipos";
import { cn, normalizar } from "@/lib/utils";
import { imprimir } from "@/print/imprimir";
import { EtiquetasImpressas } from "@/print/Recibo";
import { Liberadas } from "@/components/vendas/Liberadas";
import { Aviso, Busca, Cabecalho, Kpi, Kpis, Segmentos, Selo, TabelaCard, Tam, Vazio } from "@/components/comum";
import { Button } from "@/components/ui/button";
import { Campo, Checkbox, Input, Select } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Filtro = "disponivel" | "abertas" | "aguardando" | "entregue" | "todas";

export default function Encomendas() {
  const { base, calc } = useB();
  const { pode } = useAuth();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [filtro, setFiltro] = useState<Filtro>(() => {
    const f = params.get("filtro");
    if (f === "separado") return "disponivel";
    return (f as Filtro) || (calc.podeLiberar.length || calc.prz.prontas.length ? "disponivel" : "abertas");
  });
  const [q, setQ] = useState("");
  const [entregar, setEntregar] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [liberadas, setLiberadas] = useState<string[]>([]);
  const H = hoje();
  const prz = calc.prz;

  const rows: { v: VendaC; it: VendaItem; dias: number }[] = [];
  for (const v of base.vendas) {
    if (v.cancelada) continue;
    for (const it of v.itens) if (it.tipo === "encomenda" && it.status !== "cancelado") rows.push({ v, it, dias: diffDias(v.data, it.entregue_em || H) });
  }
  const cnt: Record<Filtro, number> = {
    disponivel: calc.podeLiberar.length + rows.filter((r) => r.it.status === "separado").length,
    abertas: rows.filter((r) => r.it.status !== "entregue").length, aguardando: rows.filter((r) => r.it.status === "aguardando").length,
    entregue: rows.filter((r) => r.it.status === "entregue").length, todas: rows.length,
  };
  const nq = normalizar(q);
  const vis = rows
    .filter((r) => (filtro === "abertas" ? r.it.status !== "entregue" : filtro === "todas" ? true : r.it.status === filtro))
    .filter((r) => !nq || normalizar(r.v.aluno_nome).includes(nq) || normalizar(r.it.nome).includes(nq) || String(r.v.numero).includes(q.trim()) || normalizar(r.v.aluno_responsavel).includes(nq))
    .sort((a, b) => (filtro === "entregue" ? (b.it.entregue_em || "").localeCompare(a.it.entregue_em || "") : a.v.data.localeCompare(b.v.data)));

  const atraso = new Set([...prz.atrasadas, ...prz.paradas].map((e) => e.it.id));

  async function liberar() {
    setOcupado(true);
    const r = await executar(() => db.alocarEncomendas());
    setOcupado(false);
    if (r) {
      setLiberadas(r);
      toast.success(r.length ? `${r.length} encomenda(s) separada(s) para retirada` : "Nada para separar agora.");
    }
  }
  const mudarStatus = (it: VendaItem, status: VendaItem["status"], ok: string) => executar(() => db.update("venda_itens", { id: it.id }, { status }), ok);

  const vEntregar = entregar ? base.vendas.find((x) => x.id === entregar) : null;

  return (
    <>
      <Cabecalho
        titulo="Encomendas"
        descricao="Itens vendidos sem estoque. Quando o fornecedor entrega, eles são separados por ordem de compra e ficam prontos para retirada."
        acoes={calc.podeLiberar.length > 0 && <Button variant="marca" disabled={ocupado} onClick={liberar}><CheckCheck /> Separar {calc.podeLiberar.length} com estoque disponível</Button>}
      />
      {vEntregar && <EntregarDialog v={vEntregar} onFechar={() => setEntregar(null)} />}
      <Kpis className="xl:grid-cols-4">
        <Kpi rotulo="Aguardando fornecedor" valor={`${num(soma(prz.aguardando, (e) => e.it.qtd))} peças`} detalhe={`${prz.aguardando.length} itens`} />
        <Kpi rotulo="Prontas para retirada" valor={`${num(soma(prz.prontas, (e) => e.it.qtd))} peças`} detalhe={prz.paradas.length ? `${prz.paradas.length} há mais de ${prz.prazoRet} dias` : "nenhuma parada"} tom={prz.paradas.length ? "down" : ""} />
        <Kpi rotulo={`Atrasadas (mais de ${prz.prazo} dias)`} valor={num(prz.atrasadas.length)} tom={prz.atrasadas.length ? "down" : "up"} detalhe={prz.atrasadas.length ? "precisam de cobrança ao fornecedor" : "dentro do prazo"} />
        <Kpi rotulo="Tempo médio até entregar" valor={fDias(prz.mediaEntregar)} detalhe={prz.nEntregues ? `${Math.round((prz.noPrazo / prz.nEntregues) * 100)}% no prazo` : "sem entregas ainda"} />
      </Kpis>
      {liberadas.length > 0 && <div className="mt-4"><Liberadas ids={liberadas} titulo="Separadas para retirada agora" /></div>}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Segmentos valor={filtro} onChange={setFiltro} opcoes={([
          ["disponivel", "Com estoque agora"], ["abertas", "Em aberto"], ["aguardando", "Aguardando fornecedor"], ["entregue", "Entregues"], ["todas", "Todas"],
        ] as [Filtro, string][]).map(([k, l]) => [k, <>{l} <span className="text-muted-foreground">{cnt[k]}</span></>])} />
        <Busca valor={q} onChange={setQ} placeholder="Buscar aluno, produto ou nº" />
      </div>
      <div className="mt-3">
        {filtro === "disponivel" ? <ComEstoque busca={nq} onEntregar={setEntregar} onSeparadas={setLiberadas} /> : !vis.length ? (
          <Vazio titulo={filtro === "abertas" ? "Nenhuma encomenda em aberto" : "Nada por aqui"} descricao="Encomendas aparecem quando um item é vendido sem estoque." />
        ) : (
          <TabelaCard>
            <table className="tabela">
              <thead><tr><th>Pedido</th><th>Aluno</th><th>Item</th><th className="n">Espera</th><th>Situação</th><th /></tr></thead>
              <tbody>
                {vis.map(({ v, it, dias }) => {
                  const o = calc.est.get(sku(it.produto_id, it.tamanho)) || ZERO;
                  const wl = it.status === "separado" ? linkWhats(v.aluno_telefone, msgChegada(v, base.config.escola_nome)) : null;
                  return (
                    <tr key={it.id}>
                      <td className="whitespace-nowrap"><span className="numtag">{nVenda(v.numero)}</span><span className="sub">{data(v.data)}</span><span className="sub">{v.canal}</span></td>
                      <td className="min-w-[150px]"><b>{v.aluno_nome}</b><span className="sub">{[v.aluno_serie, v.aluno_turma].filter(Boolean).join(" · ")}</span></td>
                      <td className="min-w-[200px]">
                        <div>{it.nome} <Tam t={it.tamanho} />{it.qtd > 1 && <span className="text-muted-foreground"> ×{it.qtd}</span>}</div>
                        <span className="sub">
                          {it.status === "aguardando" ? (o.livre >= it.qtd ? `Há ${o.livre} livre(s) no estoque` : o.cam > 0 ? `${o.cam} a caminho do fornecedor` : "Ainda sem pedido ao fornecedor")
                            : it.status === "separado" ? `Separado em ${data(it.separado_em)}` : `Entregue em ${data(it.entregue_em)}`}
                        </span>
                      </td>
                      <td className={atraso.has(it.id) ? "n font-bold text-erro" : "n"}>{dias} d</td>
                      <td><div className="flex flex-col items-start gap-1"><Selo e={itemInfo(it)} /><Selo e={pagInfo(v)} /></div></td>
                      <td>
                        <div className="flex justify-end gap-1">
                          {it.status === "aguardando" && o.livre >= it.qtd && <Button size="sm" variant="outline" onClick={() => mudarStatus(it, "separado", "Item separado para retirada")}>Separar do estoque</Button>}
                          {pode.direcao && it.status === "aguardando" && o.livre < it.qtd && o.cam <= 0 && <Button size="sm" variant="ghost" onClick={() => nav("/compras")}>Pedir ao fornecedor</Button>}
                          {it.status === "separado" && (
                            <>
                              {wl && <Button size="sm" variant="outline" asChild title="Avisar no WhatsApp"><a href={wl} target="_blank" rel="noopener noreferrer"><MessageCircle /></a></Button>}
                              <Button size="sm" variant="outline" title="Imprimir etiqueta de reserva" onClick={() => imprimir(<EtiquetasImpressas v={v} itens={[it]} cfg={base.config} />, "etiqueta")}><Tag /></Button>
                              <Button size="sm" variant="outline" title="Etiqueta em PDF" onClick={() => etiquetaPDF(v, [it], base.config)}><Download /></Button>
                              <Button size="sm" variant="ghost" title="Voltar para aguardando" onClick={() => mudarStatus(it, "aguardando", "Item voltou para aguardando")}>Desfazer</Button>
                              <Button size="sm" onClick={() => setEntregar(v.id)}>Entregar</Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TabelaCard>
        )}
      </div>
    </>
  );
}

function EntregarDialog({ v, onFechar }: { v: VendaC; onFechar: () => void }) {
  const prontos = v.itens.filter((i) => i.status === "separado");
  const saldo = saldoV(v);
  const [sel, setSel] = useState(prontos.map((i) => i.id));
  const [valor, setValor] = useState(saldo > 0 ? fmtIn(saldo.toFixed(2)) : "");
  const [forma, setForma] = useState<Forma>("PIX");
  const [ocupado, setOcupado] = useState(false);
  async function ok() {
    if (!sel.length) return toast.error("Marque ao menos um item.");
    const val = r2(parseNum(valor));
    setOcupado(true);
    const r = await executar(async () => {
      await db.update("venda_itens", { id: sel }, { status: "entregue" });
      if (val > 0) await db.insert("venda_pagamentos", [{ venda_id: v.id, data: hoje(), forma, parcelas: 1, valor: val }]);
      return true;
    }, "Entrega registrada");
    setOcupado(false);
    if (r) onFechar();
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Entregar encomenda · nº {nVenda(v.numero)}</DialogTitle>
          <DialogDescription><b className="text-foreground">{v.aluno_nome}</b> · {[v.aluno_serie, v.aluno_turma].filter(Boolean).join(" · ")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {prontos.map((i) => (
            <label key={i.id} className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox checked={sel.includes(i.id)} onChange={(c) => setSel((s) => (c ? [...s, i.id] : s.filter((x) => x !== i.id)))} />
              {i.nome} <Tam t={i.tamanho} /> {i.qtd > 1 && `× ${i.qtd}`}
            </label>
          ))}
        </div>
        {saldo > 0 ? (
          <>
            <Aviso><span><b>Esta venda tem {moeda(saldo)} a pagar.</b> Registre o valor recebido agora (deixe 0 se o pagamento continuar pendente).</span></Aviso>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Valor recebido"><Input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} /></Campo>
              <Campo rotulo="Forma"><Select value={forma} onChange={(e) => setForma(e.target.value as Forma)}>{FORMAS.map((x) => <option key={x}>{x}</option>)}</Select></Campo>
            </div>
          </>
        ) : <Aviso tom="verde">Venda já paga. Só confirme a entrega.</Aviso>}
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>Cancelar</Button>
          <Button disabled={ocupado} onClick={ok}>Confirmar entrega</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Encomendas com peça disponível agora: já separadas (prontas para retirada) ou ainda "aguardando" mas com estoque livre.
 * Daqui a secretaria entrega, cobra pelo WhatsApp, imprime a etiqueta ou separa.
 */
function ComEstoque({ busca, onEntregar, onSeparadas }: { busca: string; onEntregar: (vendaId: string) => void; onSeparadas: (ids: string[]) => void }) {
  const { base, calc } = useB();
  const H = hoje();
  const livres = new Set(calc.podeLiberar.map((x) => x.it.id));
  const paradas = new Set(calc.prz.paradas.map((x) => x.it.id));
  const grupos = base.vendas
    .filter((v) => !v.cancelada)
    .map((v) => ({ v, its: v.itens.filter((i) => i.tipo === "encomenda" && (i.status === "separado" || livres.has(i.id))) }))
    .filter(({ its }) => its.length)
    .filter(({ v, its }) => !busca || normalizar(v.aluno_nome).includes(busca) || normalizar(v.aluno_responsavel).includes(busca) || its.some((i) => normalizar(i.nome).includes(busca)) || String(v.numero).includes(busca))
    .sort((a, b) => a.v.data.localeCompare(b.v.data));
  const separar = (its: VendaItem[]) => executar(() => db.update("venda_itens", { id: its.map((i) => i.id) }, { status: "separado" }), `${its.length} item(ns) separado(s) para retirada`);

  if (!grupos.length) {
    return <Vazio titulo="Nenhuma encomenda com peça disponível" descricao="Quando chegar peça do fornecedor ou entrar estoque avulso, as encomendas que podem ser entregues aparecem aqui, por ordem de compra." />;
  }
  const aCobrar = soma(grupos, (g) => saldoV(g.v));
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {grupos.length} pedido(s) com peça disponível · {moeda(aCobrar)} a cobrar na retirada. Avise o responsável, entregue ou imprima a etiqueta de reserva.
      </p>
      <TabelaCard>
        <table className="tabela">
          <thead><tr><th>Pedido</th><th>Aluno e responsável</th><th>Peças disponíveis</th><th>Pagamento</th><th className="!text-right">Ações</th></tr></thead>
          <tbody>
            {grupos.map(({ v, its }) => {
              const naoSeparados = its.filter((i) => i.status === "aguardando");
              const separados = its.filter((i) => i.status === "separado");
              const wl = linkWhats(v.aluno_telefone, msgDisponivel(v, base.config.escola_nome, its.map((i) => i.id)));
              const saldo = saldoV(v);
              return (
                <tr key={v.id}>
                  <td className="whitespace-nowrap"><span className="numtag">{nVenda(v.numero)}</span><span className="sub">{data(v.data)}</span><span className="sub">{diffDias(v.data, H)} dias de espera</span></td>
                  <td className="min-w-[160px]"><b>{v.aluno_nome}</b><span className="sub">{v.aluno_responsavel || "sem responsável"}</span><span className="sub">{v.aluno_telefone || "sem telefone"}</span></td>
                  <td className="min-w-[200px]">
                    <div className="space-y-1">
                      {its.map((i) => (
                        <div key={i.id}>
                          {i.nome} <Tam t={i.tamanho} />{i.qtd > 1 && <span className="text-muted-foreground"> ×{i.qtd}</span>}
                          <span className={cn("sub", paradas.has(i.id) && "font-semibold text-erro")}>
                            {i.status === "separado" ? `separado em ${data(i.separado_em)}${paradas.has(i.id) ? " · sem retirada" : ""}` : "no estoque, ainda não separado"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </td>
                  <td className="whitespace-nowrap"><Selo e={pagInfo(v)} />{saldo > 0 && <span className="sub">cobrar {moeda(saldo)}</span>}</td>
                  <td>
                    <div className="flex flex-wrap justify-end gap-1">
                      {wl ? (
                        <Button size="sm" variant="outline" asChild title={saldo > 0 ? "Avisar e cobrar no WhatsApp" : "Avisar no WhatsApp"}>
                          <a href={wl} target="_blank" rel="noopener noreferrer"><MessageCircle /> {saldo > 0 ? "Cobrar" : "Avisar"}</a>
                        </Button>
                      ) : null}
                      {separados.length > 0 && <Button size="sm" variant="outline" title="Etiqueta de reserva" onClick={() => imprimir(<EtiquetasImpressas v={v} itens={separados} cfg={base.config} />, "etiqueta")}><Tag /></Button>}
                      {naoSeparados.length > 0 && <Button size="sm" variant="outline" onClick={() => separar(naoSeparados).then((r) => r !== undefined && onSeparadas(naoSeparados.map((i) => i.id)))}>Separar</Button>}
                      <Button size="sm" onClick={async () => { if (!naoSeparados.length || (await separar(naoSeparados)) !== undefined) onEntregar(v.id); }}>Entregar</Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TabelaCard>
    </div>
  );
}
