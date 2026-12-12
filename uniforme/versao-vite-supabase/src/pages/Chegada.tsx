import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { db, useB } from "@/data";
import { executar } from "@/lib/acoes";
import { data, diffDias, hoje, num, nPedido } from "@/lib/format";
import { faltaPO, poAberto, poAtrasado, PO_INFO, recebidoItem, soma, statusPO, tamIdx } from "@/lib/dominio";
import { cn } from "@/lib/utils";
import { Liberadas } from "@/components/vendas/Liberadas";
import { Aviso, Cabecalho, Progresso, Secao, Selo, TabelaCard, Tam, useConfirmar, Vazio } from "@/components/comum";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Campo, Input } from "@/components/ui/input";

export default function Chegada() {
  const { base, calc } = useB();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { confirmar, dialogo } = useConfirmar();
  const H = hoje();
  const abertos = base.pedidos.filter(poAberto).sort((a, b) => (a.previsao_entrega || "9").localeCompare(b.previsao_entrega || "9"));
  const [sel, setSel] = useState<string | null>(params.get("pedido") || abertos[0]?.id || null);
  const po = base.pedidos.find((x) => x.id === sel) ?? null;
  const [qt, setQt] = useState<Record<string, string>>({});
  const [dia, setDia] = useState(H);
  const [nf, setNf] = useState("");
  const [res, setRes] = useState<{ tot: number; falta: number; num: number; lib: string[] } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { setQt({}); setNf(""); }, [sel]);

  const recentes = base.pedidos
    .filter((x) => ["recebido", "encerrado"].includes(statusPO(x)))
    .sort((a, b) => (b.entregas.at(-1)?.data || "").localeCompare(a.entregas.at(-1)?.data || ""))
    .slice(0, 6);

  async function registrar() {
    if (!po) return;
    const itens = po.itens.map((it) => ({ pedido_item_id: it.id, qtd: parseInt(qt[it.id] || "0") || 0 })).filter((i) => i.qtd > 0);
    const tot = soma(itens, (i) => i.qtd);
    if (!tot) return toast.error("Informe quantas peças chegaram em pelo menos um item.");
    setOcupado(true);
    const lib = await executar(() => db.registrarEntrega(po.id, dia || H, nf.trim(), itens));
    setOcupado(false);
    if (lib) {
      const falta = Math.max(0, faltaPO(po) - soma(po.itens, (it) => Math.min(parseInt(qt[it.id] || "0") || 0, Math.max(0, it.qtd - recebidoItem(po, it.id)))));
      setRes({ tot, falta, num: po.numero, lib });
      setQt({});
      setNf("");
      toast.success(`${tot} peças registradas`);
      window.scrollTo(0, 0);
    }
  }
  async function encerrar() {
    if (!po) return;
    const ok = await confirmar("Encerrar pendência?", {
      descricao: `O fornecedor não vai entregar as ${faltaPO(po)} peças que faltam? O pedido será fechado e essas peças voltam para a sugestão de compra.`,
      acao: "Encerrar", perigo: true,
    });
    if (!ok) return;
    if (await executar(() => db.update("pedidos_fornecedor", { id: po.id }, { saldo_encerrado: true }), "Pendência encerrada")) setSel(null);
  }

  const forn = po ? calc.fornMap.get(po.fornecedor_id) : null;
  return (
    <>
      {dialogo}
      <Cabecalho
        titulo="Chegada de produtos"
        descricao="Registre só o que o fornecedor entregou. O que faltar continua pendente no pedido, e as encomendas dos alunos são separadas automaticamente."
        acoes={<Button variant="outline" onClick={() => nav("/estoque?ajuste=1")}>Entrada sem pedido</Button>}
      />
      {res && (
        <div className="mb-5 space-y-2">
          <Aviso tom="verde" className="flex-col">
            <b>{num(res.tot)} peças registradas no pedido {nPedido(res.num)}.</b>
            <span>{res.falta > 0 ? `O pedido continua pendente: faltam ${num(res.falta)} peças.` : "Pedido recebido por completo."}</span>
            {!res.lib.length && <span>Nenhuma encomenda de aluno esperava por essas peças. Tudo entrou como estoque livre.</span>}
          </Aviso>
          <Liberadas ids={res.lib} titulo="Encomendas separadas para retirada" />
        </div>
      )}
      {!abertos.length && !po ? (
        <Vazio titulo="Nenhum pedido aguardando entrega" descricao="Pedidos ao fornecedor marcados como enviados aparecem aqui. Monte um em Compras." acao={<Button onClick={() => nav("/compras")}>Ir para Compras</Button>} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Pedidos aguardando entrega ({abertos.length})</p>
            {abertos.map((x) => {
              const f = calc.fornMap.get(x.fornecedor_id);
              const tot = soma(x.itens, (i) => i.qtd);
              const rec = tot - faltaPO(x);
              return (
                <button key={x.id} onClick={() => { setSel(x.id); setRes(null); }}
                  className={cn("w-full space-y-1.5 rounded-lg border bg-card p-3 text-left transition hover:shadow-sm", sel === x.id && "border-marca-grafite ring-2 ring-marca-amarelo dark:border-marca-amarelo")}>
                  <div className="flex items-center gap-2"><span className="numtag">{nPedido(x.numero)}</span><Selo e={PO_INFO[statusPO(x)]} /></div>
                  <p className="font-semibold">{f?.nome ?? "Fornecedor"}</p>
                  <p className="text-xs text-muted-foreground">{rec}/{tot} peças · previsão {data(x.previsao_entrega)}</p>
                  {poAtrasado(x, H) && <p className="text-xs font-semibold text-erro">{diffDias(x.previsao_entrega, H)} dias de atraso</p>}
                  <Progresso valor={rec} total={tot} />
                </button>
              );
            })}
          </div>
          {po ? (
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-start gap-3 border-b p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><span className="numtag">{nPedido(po.numero)}</span><Selo e={PO_INFO[statusPO(po)]} /></div>
                  <p className="text-base font-semibold">{forn?.nome}</p>
                  <p className="text-xs text-muted-foreground">Enviado em {data(po.data_envio)} · previsão {data(po.previsao_entrega)}{po.entregas.length ? ` · ${po.entregas.length} entrega(s) anteriores` : ""}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => setQt(Object.fromEntries(po.itens.map((i) => [i.id, String(Math.max(0, i.qtd - recebidoItem(po, i.id)))]).filter(([, f]) => f !== "0")))}>
                  Marcar tudo que falta
                </Button>
              </div>
              <div className="overflow-x-auto">
                <table className="tabela">
                  <thead><tr><th>Produto</th><th>Tam.</th><th className="n">Pedido</th><th className="n">Já chegou</th><th className="n">Falta</th><th className="n">Chegou agora</th></tr></thead>
                  <tbody>
                    {[...po.itens].sort((a, b) => a.nome.localeCompare(b.nome) || tamIdx(a.tamanho) - tamIdx(b.tamanho)).map((it) => {
                      const rec = recebidoItem(po, it.id);
                      const f = Math.max(0, it.qtd - rec);
                      return (
                        <tr key={it.id} className={f ? "" : "apagada"}>
                          <td>{it.nome}</td><td><Tam t={it.tamanho} /></td><td className="n">{it.qtd}</td><td className="n">{rec}</td>
                          <td className={cn("n", f > 0 && "font-bold")}>{f}</td>
                          <td className="n"><Input type="number" min={0} className="ml-auto h-8 w-20 text-right" placeholder="0" value={qt[it.id] ?? ""} onChange={(e) => setQt({ ...qt, [it.id]: e.target.value })} aria-label={`Chegou agora ${it.nome} ${it.tamanho}`} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="space-y-3 border-t p-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Campo rotulo="Data da chegada"><Input type="date" value={dia} onChange={(e) => setDia(e.target.value)} /></Campo>
                  <Campo rotulo="Nota fiscal / romaneio (opcional)"><Input value={nf} onChange={(e) => setNf(e.target.value)} /></Campo>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="marca" disabled={ocupado} onClick={registrar}>{ocupado ? "Registrando…" : "Registrar entrada"}</Button>
                  <span className="flex-1 text-xs text-muted-foreground">Peças a mais do que o pedido também entram no estoque.</span>
                  {statusPO(po) === "parcial" && <Button size="sm" variant="outline" className="text-erro" onClick={encerrar}>Encerrar pendência</Button>}
                </div>
              </div>
            </Card>
          ) : <Vazio titulo="Escolha um pedido" descricao="Selecione um pedido ao lado para registrar o que chegou." />}
        </div>
      )}
      {recentes.length > 0 && (
        <Secao titulo="Recebidos recentemente">
          <TabelaCard>
            <table className="tabela">
              <thead><tr><th>Pedido</th><th>Fornecedor</th><th>Última entrega</th><th className="n">Peças</th><th>Situação</th></tr></thead>
              <tbody>
                {recentes.map((x) => (
                  <tr key={x.id}>
                    <td className="numtag">{nPedido(x.numero)}</td><td>{calc.fornMap.get(x.fornecedor_id)?.nome ?? "—"}</td><td>{data(x.entregas.at(-1)?.data)}</td>
                    <td className="n">{soma(x.itens, (i) => Math.min(i.qtd, recebidoItem(x, i.id)))}/{soma(x.itens, (i) => i.qtd)}</td><td><Selo e={PO_INFO[statusPO(x)]} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TabelaCard>
        </Secao>
      )}
    </>
  );
}
