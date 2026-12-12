import { useEffect, useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { db, mudou } from "@/data";
import type { PasseioQ } from "@/hooks/usePasseio";
import { moeda } from "@/lib/format";
import { somenteLeitura } from "@/lib/passeio";
import { termos } from "@/lib/termos";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Num } from "./AbaPrecificacao";

type Linha = { id?: string; categoria: string; descricao: string; valor: number };

/** Evento gratuito para os alunos: sem preço; a Direção só lança o que o colégio vai gastar. */
export function CustosGratuito({ q }: { q: PasseioQ }) {
  const d = q.dados!;
  const p = d.passeio;
  const t = termos(p.tipo);
  const leitura = somenteLeitura(p);
  const deBanco = (): Linha[] => d.custos.map((c) => ({ id: c.id, categoria: c.categoria, descricao: c.descricao ?? "", valor: Number(c.valor_previsto) }));
  const [linhas, setLinhas] = useState<Linha[]>(deBanco);
  const [salvando, setSalvando] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setLinhas(deBanco()), [d.custos]);

  const total = linhas.reduce((s, l) => s + (l.valor || 0), 0);
  const confirmados = d.participacoes.filter((x) => x.resposta === "sim").length;
  const set = (i: number, patch: Partial<Linha>) => setLinhas((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const salvar = async () => {
    const ok = linhas.filter((l) => l.categoria.trim());
    setSalvando(true);
    try {
      const ficam = new Set(ok.filter((l) => l.id).map((l) => l.id!));
      const apagar = d.custos.filter((c) => !ficam.has(c.id)).map((c) => c.id);
      if (apagar.length) await db.remove("custos_passeio", { id: apagar });
      for (const l of ok) {
        const linha = { categoria: l.categoria.trim(), descricao: l.descricao.trim() || null, tipo: "fixo" as const, valor_previsto: l.valor || 0 };
        if (l.id) await db.update("custos_passeio", { id: l.id }, linha);
        else await db.insert("custos_passeio", [{ ...linha, passeio_id: p.id }]);
      }
      toast.success("Custos salvos.");
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSalvando(false);
    }
  };

  if (p.sem_custo) {
    return (
      <Card className="p-6 text-center">
        <p className="text-lg font-semibold">Gratuito e sem custo para o colégio</p>
        <p className="mt-1 text-sm text-muted-foreground">Não há preço nem custos a lançar. Para mudar, edite os dados {t.do} e desmarque "Sem custo para o colégio".</p>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Custos do colégio</CardTitle>
        <CardDescription>
          {t.Nome} gratuit{t.do.startsWith("da") ? "a" : "o"} para os alunos: não há preço. Lance o que o colégio vai gastar; no fechamento você informa o valor realizado e ele entra no DRE.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {linhas.map((l, i) => (
          <div key={l.id ?? `n${i}`} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_140px_auto]">
            <label className="text-sm">{i === 0 && <span className="mb-1 block text-xs text-muted-foreground">Item</span>}<Input value={l.categoria} disabled={leitura} onChange={(e) => set(i, { categoria: e.target.value })} placeholder="Ex.: Lanche, arbitragem" /></label>
            <label className="text-sm">{i === 0 && <span className="mb-1 block text-xs text-muted-foreground">Detalhe</span>}<Input value={l.descricao} disabled={leitura} onChange={(e) => set(i, { descricao: e.target.value })} placeholder="Opcional" /></label>
            <label className="text-sm">{i === 0 && <span className="mb-1 block text-xs text-muted-foreground">Valor total (R$)</span>}<Num valor={l.valor} disabled={leitura} onChange={(n) => set(i, { valor: n })} /></label>
            {!leitura && <Button type="button" size="icon" variant="ghost" className="text-erro" onClick={() => setLinhas((x) => x.filter((_, j) => j !== i))} aria-label="Remover item"><Trash2 /></Button>}
          </div>
        ))}
        {!linhas.length && <p className="text-sm text-muted-foreground">Nenhum custo lançado.</p>}
        <div className="flex flex-wrap items-center gap-2 pt-2">
          {!leitura && <Button type="button" variant="outline" size="sm" onClick={() => setLinhas((x) => [...x, { categoria: "", descricao: "", valor: 0 }])}><Plus /> Adicionar custo</Button>}
          {!leitura && <Button type="button" size="sm" onClick={salvar} disabled={salvando}><Save /> {salvando ? "Salvando…" : "Salvar"}</Button>}
          <span className="flex-1" />
          <span className="text-sm">
            Total: <strong>{moeda(total)}</strong>
            {confirmados > 0 && <span className="text-muted-foreground"> · {moeda(total / confirmados)} por confirmado ({confirmados})</span>}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
