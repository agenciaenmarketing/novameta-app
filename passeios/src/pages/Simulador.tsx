import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bus, Plus, RotateCcw, Trash2 } from "lucide-react";
import { db, useDados } from "@/data";
import type { CustoPasseio, FormaPagamento, ParametrosPrecificacao, TipoCusto } from "@/lib/types";
import { useTaxas } from "@/hooks/useTaxas";
import { alunosEstimados, cenario, mixDasFormas, PARAMETROS_PADRAO, pontoEquilibrio, precoParaMargem, resultado, sensibilidade, sugestoes } from "@/lib/precificacao";
import { moeda, pct } from "@/lib/format";
import { FORMAS, SEGMENTOS, TIPOS_CUSTO } from "@/lib/rotulos";
import { cn, uid } from "@/lib/utils";
import { Cabecalho, Kpi } from "@/components/comum";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Campo, Checkbox, Input, Select } from "@/components/ui/input";
import { CampoImposto, Etapa, Num } from "./passeio/AbaPrecificacao";

/** Rascunho levado do simulador para o cadastro do passeio. */
export interface Simulacao {
  nome: string;
  turmas: string[];
  custos: CustoPasseio[];
  params: Omit<ParametrosPrecificacao, "passeio_id">;
  preco: number | null;
  formas?: FormaPagamento[];
}
export const CHAVE_SIMULACAO = "novameta-simulacao";

const custoNovo = (categoria: string, tipo: TipoCusto, valor: number, capacidade: number | null = null): CustoPasseio => ({
  id: `sim-${uid()}`, passeio_id: "", categoria, descricao: null, tipo, valor_previsto: valor, capacidade,
  quantidade_realizada: null, valor_realizado: null, comprovante_url: null,
});

const MODELO: Simulacao = {
  nome: "",
  turmas: [],
  custos: [
    custoNovo("Ônibus", "por_veiculo", 0, 46),
    custoNovo("Ingresso", "por_aluno", 0),
    custoNovo("Lanche", "por_aluno", 0),
    custoNovo("Seguro viagem", "por_aluno", 0),
    custoNovo("Guia / monitoria", "fixo", 0),
  ],
  params: { ...PARAMETROS_PADRAO },
  preco: null,
  formas: ["boleto"],
};

function carregar(): Simulacao {
  try {
    const s = localStorage.getItem(CHAVE_SIMULACAO + "-rascunho");
    if (s) return { ...MODELO, ...JSON.parse(s) };
  } catch { /* sem storage */ }
  return structuredClone(MODELO);
}

export default function Simulador() {
  const nav = useNavigate();
  const [sim, setSim] = useState<Simulacao>(carregar);
  const [elegiveisManual, setElegiveisManual] = useState<number | null>(null);
  const base = useDados(async () => {
    const [turmas, alunos] = await Promise.all([db.select("turmas", { ativo: true }), db.select("alunos", { ativo: true })]);
    const cont = new Map<string, number>();
    alunos.forEach((a) => a.turma_id && cont.set(a.turma_id, (cont.get(a.turma_id) ?? 0) + 1));
    return { turmas: turmas.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true })), cont };
  });

  useEffect(() => {
    try { localStorage.setItem(CHAVE_SIMULACAO + "-rascunho", JSON.stringify(sim)); } catch { /* */ }
  }, [sim]);

  const elegiveisTurmas = sim.turmas.reduce((s, t) => s + (base.dados?.cont.get(t) ?? 0), 0);
  const elegiveis = elegiveisManual ?? elegiveisTurmas;
  const taxas = useTaxas();
  const formas = sim.formas?.length ? sim.formas : (["boleto"] as FormaPagamento[]);
  const params = { ...PARAMETROS_PADRAO, ...sim.params, mix_pagamento: mixDasFormas(formas, taxas), arredondamento: 1, passeio_id: "" } as ParametrosPrecificacao;
  const cen = useMemo(() => cenario(sim.custos, params, alunosEstimados(elegiveis, params.adesao_estimada)), [sim, elegiveis, taxas]); // eslint-disable-line react-hooks/exhaustive-deps
  const sug = useMemo(() => sugestoes(sim.custos, params, elegiveis), [sim, elegiveis, taxas]); // eslint-disable-line react-hooks/exhaustive-deps
  const preco = sim.preco ?? sug[1].preco ?? 0;
  const res = resultado(cen, params, preco);
  const pe = preco > 0 ? pontoEquilibrio(sim.custos, params, preco, Math.max(elegiveis * 2, 200)) : null;
  const sens = useMemo(() => (elegiveis ? sensibilidade(sim.custos, params, elegiveis, preco) : []), [sim, elegiveis, preco, taxas]); // eslint-disable-line react-hooks/exhaustive-deps

  const setParam = <K extends keyof Simulacao["params"]>(k: K, v: Simulacao["params"][K]) => setSim((s) => ({ ...s, params: { ...s.params, [k]: v } }));
  const setCusto = (id: string, patch: Partial<CustoPasseio>) => setSim((s) => ({ ...s, custos: s.custos.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));

  const criarPasseio = () => {
    try { sessionStorage.setItem(CHAVE_SIMULACAO, JSON.stringify({ ...sim, preco })); } catch { /* */ }
    nav("/passeios/novo");
  };

  return (
    <div className="space-y-8">
      <Cabecalho
        titulo="Simulador de preço"
        descricao="Faça contas antes de criar o passeio ou evento. Nada é salvo no sistema até você clicar em “Criar com este cálculo”."
        acoes={
          <>
            <Button variant="ghost" onClick={() => { setSim(structuredClone(MODELO)); setElegiveisManual(null); }}><RotateCcw /> Limpar</Button>
            <Button variant="marca" onClick={criarPasseio} disabled={!elegiveis || !preco}><Bus /> Criar com este cálculo</Button>
          </>
        }
      />

      <Etapa n={1} titulo="Quem vai" descricao="Marque as séries convidadas ou informe o número de alunos.">
        <Card>
          <CardContent className="space-y-4 pt-4 sm:pt-4">
            <Campo rotulo="Nome (opcional)" className="max-w-md">
              <Input value={sim.nome} onChange={(e) => setSim({ ...sim, nome: e.target.value })} placeholder="Ex.: Wet'n Wild 2027" />
            </Campo>
            {base.dados?.turmas.length ? (
              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {base.dados.turmas.map((t) => (
                  <label key={t.id} className={cn("flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm hover:bg-muted/40", sim.turmas.includes(t.id) && "border-marca-grafite bg-accent/50")}>
                    <Checkbox checked={sim.turmas.includes(t.id)} onChange={(v) => { setElegiveisManual(null); setSim({ ...sim, turmas: v ? [...sim.turmas, t.id] : sim.turmas.filter((x) => x !== t.id) }); }} />
                    <span className="font-medium">{t.nome}</span>
                    <span className="ml-auto text-xs text-muted-foreground" title={SEGMENTOS[t.segmento]}>{base.dados!.cont.get(t.id) ?? 0}</span>
                  </label>
                ))}
              </div>
            ) : <p className="text-sm text-muted-foreground">Cadastre a base de alunos para escolher as séries, ou informe o número abaixo.</p>}
            <div className="grid max-w-xl grid-cols-2 gap-3">
              <Campo rotulo="Alunos elegíveis" ajuda={elegiveisManual == null ? "Somado das séries marcadas" : "Valor digitado"}>
                <Num valor={elegiveis} onChange={(n) => setElegiveisManual(Math.max(0, Math.round(n)))} />
              </Campo>
              <Campo rotulo="Adesão estimada (%)"><Num valor={sim.params.adesao_estimada} onChange={(n) => setParam("adesao_estimada", n)} /></Campo>
            </div>
          </CardContent>
        </Card>
      </Etapa>

      <Etapa n={2} titulo="Custos" descricao="Fixo = valor total. Por aluno, por veículo e por acompanhante = valor unitário.">
        <Card>
          <CardContent className="overflow-x-auto pt-4 sm:pt-4">
            <table className="tabela">
              <thead><tr><th>Item</th><th>Tipo</th><th className="w-32">Valor (R$)</th><th className="w-24">Lugares</th><th className="text-right">Total</th><th className="w-10" /></tr></thead>
              <tbody>
                {sim.custos.map((c) => (
                  <tr key={c.id}>
                    <td><Input className="h-9 min-w-[180px]" value={c.categoria} onChange={(e) => setCusto(c.id, { categoria: e.target.value })} /></td>
                    <td>
                      <Select className="h-9 min-w-[150px]" value={c.tipo} onChange={(e) => setCusto(c.id, { tipo: e.target.value as TipoCusto })}>
                        {Object.entries(TIPOS_CUSTO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </Select>
                    </td>
                    <td><Num className="h-9" valor={c.valor_previsto} onChange={(n) => setCusto(c.id, { valor_previsto: n })} /></td>
                    <td>{c.tipo === "por_veiculo" ? <Num className="h-9" valor={c.capacidade ?? 0} onChange={(n) => setCusto(c.id, { capacidade: Math.round(n) })} /> : <span className="text-muted-foreground">—</span>}</td>
                    <td className="text-right font-medium tabular-nums">{moeda(cen.linhas.get(c.id) ?? 0)}</td>
                    <td><Button size="icon" variant="ghost" onClick={() => setSim({ ...sim, custos: sim.custos.filter((y) => y.id !== c.id) })} aria-label="Remover custo"><Trash2 /></Button></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <td colSpan={4} className="border-t px-3 py-2"><Button size="sm" variant="outline" onClick={() => setSim({ ...sim, custos: [...sim.custos, custoNovo("", "por_aluno", 0)] })}><Plus /> Adicionar custo</Button></td>
                  <td className="border-t px-3 py-2 text-right tabular-nums">{moeda(cen.custoTotal)}</td>
                  <td className="border-t" />
                </tr>
              </tfoot>
            </table>
          </CardContent>
        </Card>
      </Etapa>

      <Etapa n={3} titulo="Premissas" descricao="Acompanhantes, deduções e margens.">
        <Card>
          <CardContent className="grid grid-cols-2 gap-3 pt-4 sm:grid-cols-4 sm:pt-4 lg:grid-cols-9">
            <Campo rotulo="Gratuidades"><Num valor={sim.params.gratuidades} onChange={(n) => setParam("gratuidades", Math.round(n))} /></Campo>
            <Campo rotulo="1 acomp. a cada"><Num valor={sim.params.alunos_por_acompanhante} onChange={(n) => setParam("alunos_por_acompanhante", Math.max(1, Math.round(n)))} /></Campo>
            <Campo rotulo="Mín. acomp."><Num valor={sim.params.min_acompanhantes} onChange={(n) => setParam("min_acompanhantes", Math.round(n))} /></Campo>
            <div className="col-span-2"><CampoImposto modo={sim.params.impostos_modo ?? "pct"} pct={sim.params.impostos_pct} valor={sim.params.impostos_valor ?? 0} onChange={(m) => setSim((s) => ({ ...s, params: { ...s.params, ...m } }))} /></div>
            <Campo rotulo="Formas de pagamento" className="col-span-2 sm:col-span-4 lg:col-span-9" ajuda="As taxas de cada forma vêm de Configurações.">
              <div className="flex flex-wrap gap-3">
                {(Object.keys(FORMAS) as FormaPagamento[]).map((fp) => (
                  <label key={fp} className="flex items-center gap-1.5 text-sm">
                    <Checkbox checked={formas.includes(fp)} onChange={(v) => setSim((s) => ({ ...s, formas: v ? [...formas, fp] : formas.filter((y) => y !== fp) }))} /> {FORMAS[fp]}
                  </label>
                ))}
              </div>
            </Campo>
            <Campo rotulo="Inadimplência %"><Num valor={sim.params.inadimplencia_pct} onChange={(n) => setParam("inadimplencia_pct", n)} /></Campo>
            <Campo rotulo="Margem mín. %"><Num valor={sim.params.margem_minima_pct} onChange={(n) => setParam("margem_minima_pct", n)} /></Campo>
            <Campo rotulo="Margem alvo %"><Num valor={sim.params.margem_alvo_pct} onChange={(n) => setParam("margem_alvo_pct", n)} /></Campo>
            <Campo rotulo="Margem premium %"><Num valor={sim.params.margem_premium_pct} onChange={(n) => setParam("margem_premium_pct", n)} /></Campo>
          </CardContent>
        </Card>
      </Etapa>

      <Etapa n={4} titulo="Resultado" descricao="Clique numa sugestão ou digite o seu preço.">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Kpi rotulo="Alunos estimados" valor={cen.alunos} detalhe={`${cen.pagantes} pagantes`} />
          <Kpi rotulo="Acompanhantes" valor={cen.acompanhantes} />
          <Kpi rotulo="Veículos" valor={cen.veiculos} />
          <Kpi rotulo="Custo por aluno" valor={moeda(cen.alunos ? cen.custoTotal / cen.alunos : 0)} detalhe={`total ${moeda(cen.custoTotal)}`} />
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {sug.map((s) => (
            <Card key={s.nome} className={cn("cursor-pointer p-4 transition-shadow hover:shadow-md", s.preco === preco && "ring-2 ring-marca-grafite")} onClick={() => s.preco && setSim({ ...sim, preco: s.preco })}>
              <p className="font-semibold">{s.nome}</p>
              <p className="mt-1 text-3xl font-bold">{s.preco != null ? moeda(s.preco) : "—"}</p>
              {s.resultado && <p className="mt-1 text-sm text-muted-foreground">Margem {pct(s.resultado.margem * 100)} · lucro {moeda(s.resultado.lucro)}</p>}
            </Card>
          ))}
        </div>
        <Card>
          <CardContent className="flex flex-col gap-4 pt-4 sm:pt-4 lg:flex-row lg:items-end">
            <Campo rotulo="Preço por aluno (R$)" className="lg:w-48"><Num valor={preco} onChange={(n) => setSim({ ...sim, preco: n })} /></Campo>
            <div className="grid flex-1 grid-cols-2 gap-2 lg:grid-cols-4">
              <Kpi rotulo="Receita bruta" valor={moeda(res.receitaBruta)} />
              <Kpi rotulo="Lucro" valor={moeda(res.lucro)} destaque={res.lucro >= 0 ? "verde" : "vermelho"} />
              <Kpi rotulo="Margem" valor={pct(res.margem * 100)} destaque={res.margem * 100 >= sim.params.margem_alvo_pct ? "verde" : res.margem >= 0 ? "amarelo" : "vermelho"} />
              <Kpi rotulo="Ponto de equilíbrio" valor={pe != null ? `${pe} pagantes` : "—"} detalhe={pe != null && elegiveis ? `${pct(((pe + sim.params.gratuidades) / elegiveis) * 100, 0)} de adesão · mínimo ${moeda(precoParaMargem(cen, params, 0))}` : undefined} destaque={pe != null && pe <= cen.pagantes ? "verde" : "vermelho"} />
            </div>
          </CardContent>
        </Card>
        {sens.length > 0 && (
          <Card>
            <CardHeader><CardTitle>E se a adesão for diferente?</CardTitle><CardDescription>No preço de {moeda(preco)}. Linhas em vermelho dão prejuízo.</CardDescription></CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="tabela">
                <thead><tr><th>Adesão</th><th className="text-right">Alunos</th><th className="text-right">Custo/aluno</th><th className="text-right">Lucro</th><th className="text-right">Margem</th></tr></thead>
                <tbody>
                  {sens.map((l) => (
                    <tr key={l.adesao} className={l.lucro < 0 ? "bg-red-50 text-red-800" : ""}>
                      <td>{pct(l.adesao, 0)}</td><td className="text-right">{l.alunos}</td><td className="text-right">{moeda(l.custoPorAluno)}</td>
                      <td className="text-right font-medium">{moeda(l.lucro)}</td><td className="text-right">{pct(l.margem * 100)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </Etapa>
    </div>
  );
}
