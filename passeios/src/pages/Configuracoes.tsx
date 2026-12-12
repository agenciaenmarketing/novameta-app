import { useEffect, useState } from "react";
import { RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { db, mudou, useDados } from "@/data";
import { dataHora } from "@/lib/format";
import { FORMAS } from "@/lib/rotulos";
import { TAXAS_PADRAO } from "@/lib/precificacao";
import type { FormaPagamento, TaxasPagamento } from "@/lib/types";
import { Num } from "./passeio/AbaPrecificacao";
import ImportarSupabase from "./ImportarSupabase";
import { Cabecalho, Carregando, useConfirmar } from "@/components/comum";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Campo, Input } from "@/components/ui/input";

const ACAO: Record<string, string> = { insert: "criou", update: "alterou", delete: "excluiu" };

export default function Configuracoes() {
  const { confirmar, dialogo } = useConfirmar();
  const { dados, carregando } = useDados(async () => {
    const [cfg, audit, profiles] = await Promise.all([db.select("configuracoes"), db.select("audit_log"), db.select("profiles")]);
    return {
      semaforo: (cfg.find((c) => c.chave === "semaforo")?.valor ?? { faixa_amarela: 15 }) as { faixa_amarela: number },
      taxas: { ...TAXAS_PADRAO, ...((cfg.find((c) => c.chave === "taxas_pagamento")?.valor ?? {}) as Partial<TaxasPagamento>) },
      escola: (cfg.find((c) => c.chave === "escola")?.valor ?? {}) as { nome?: string },
      audit: audit.sort((a, b) => b.em.localeCompare(a.em)).slice(0, 100),
      nomes: new Map(profiles.map((p) => [p.id, p.nome])),
    };
  });
  const [faixa, setFaixa] = useState(15);
  const [taxas, setTaxas] = useState<TaxasPagamento>(TAXAS_PADRAO);
  useEffect(() => { if (dados) { setFaixa(dados.semaforo.faixa_amarela); setTaxas(dados.taxas); } }, [dados]);
  const setTaxa = (f: FormaPagamento, k: "fixo" | "pct", v: number) => setTaxas((t) => ({ ...t, [f]: { ...t[f], [k]: v } }));
  const salvarTaxas = async () => {
    try {
      await db.upsert("configuracoes", [{ chave: "taxas_pagamento", valor: taxas }], "chave");
      toast.success("Taxas salvas. A precificação e o fechamento passam a usar esses valores.");
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const salvar = async () => {
    try {
      await db.upsert("configuracoes", [{ chave: "semaforo", valor: { faixa_amarela: faixa } }], "chave");
      toast.success("Configurações salvas.");
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  if (carregando || !dados) return <Carregando />;

  return (
    <>
      {dialogo}
      <Cabecalho titulo="Configurações" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Semáforo de adesão</CardTitle><CardDescription>Verde ≥ meta; amarelo até X p.p. abaixo; vermelho abaixo disso.</CardDescription></CardHeader>
          <CardContent className="flex items-end gap-3">
            <Campo rotulo="Faixa amarela (p.p.)" className="w-40"><Input type="number" min={0} max={100} value={faixa} onChange={(e) => setFaixa(Number(e.target.value))} /></Campo>
            <Button onClick={salvar}><Save /> Salvar</Button>
          </CardContent>
        </Card>
        <Card className="lg:row-span-2">
          <CardHeader>
            <CardTitle>Taxas por forma de pagamento</CardTitle>
            <CardDescription>Quanto o banco/maquininha cobra em cada forma. Usado na precificação (pelas formas aceitas em cada passeio/evento) e no resultado real do fechamento (pela forma em que cada família pagou).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <table className="tabela">
              <thead><tr><th>Forma</th><th className="w-32">R$ por cobrança</th><th className="w-28">% do valor</th></tr></thead>
              <tbody>
                {(Object.keys(FORMAS) as FormaPagamento[]).map((f) => (
                  <tr key={f}>
                    <td>{FORMAS[f]}</td>
                    <td><Num className="h-8" valor={taxas[f]?.fixo ?? 0} onChange={(n) => setTaxa(f, "fixo", n ?? 0)} /></td>
                    <td><Num className="h-8" valor={taxas[f]?.pct ?? 0} onChange={(n) => setTaxa(f, "pct", n ?? 0)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex justify-end"><Button onClick={salvarTaxas}><Save /> Salvar taxas</Button></div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Identidade</CardTitle><CardDescription>{dados.escola.nome ?? "Colégio Nova Meta"} · amarelo #fff200 e grafite #242021, tipografia Poppins.</CardDescription></CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <div className="flex items-center gap-3"><img src={`${import.meta.env.BASE_URL}logo.png`} alt="Logo" className="h-14 w-auto" /><p>Logo oficial em uso no sistema e nos PDFs.</p></div>
            {db.modo === "demo" && (
              <Button variant="outline" onClick={async () => {
                if (await confirmar("Restaurar dados de demonstração?", { descricao: "Todas as alterações feitas neste navegador serão perdidas.", perigo: true, acao: "Restaurar" })) {
                  db.resetarDemo?.();
                  toast.success("Dados de demonstração restaurados.");
                  mudou();
                }
              }}><RotateCcw /> Restaurar dados de demonstração</Button>
            )}
          </CardContent>
        </Card>
      </div>
      {db.modo === "api" && db.importar && <ImportarSupabase />}
      <Card className="mt-4">
        <CardHeader><CardTitle>Auditoria</CardTitle><CardDescription>Últimas 100 alterações: quem alterou o quê e quando.</CardDescription></CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="tabela">
            <thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Tabela</th><th className="hidden md:table-cell">Detalhe</th></tr></thead>
            <tbody>
              {dados.audit.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap text-xs">{dataHora(a.em)}</td>
                  <td>{a.usuario_id ? dados.nomes.get(a.usuario_id) ?? "—" : "sistema"}</td>
                  <td>{ACAO[a.acao] ?? a.acao}</td>
                  <td>{a.tabela}</td>
                  <td className="hidden max-w-md truncate font-mono text-[11px] text-muted-foreground md:table-cell">{resumo(a.antes, a.depois)}</td>
                </tr>
              ))}
              {!dados.audit.length && <tr><td colSpan={5} className="text-center text-muted-foreground">Nenhuma alteração registrada ainda.</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </>
  );
}

function resumo(antes: unknown, depois: unknown): string {
  if (antes && depois && typeof antes === "object" && typeof depois === "object") {
    const a = antes as Record<string, unknown>, d = depois as Record<string, unknown>;
    return Object.keys(d).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(d[k]) && k !== "updated_at").map((k) => `${k}: ${JSON.stringify(a[k])} → ${JSON.stringify(d[k])}`).join("; ");
  }
  return JSON.stringify(depois ?? antes)?.slice(0, 160) ?? "";
}
