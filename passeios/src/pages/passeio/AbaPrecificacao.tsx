import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { db, mudou, useDados } from "@/data";
import type { PasseioQ } from "@/hooks/usePasseio";
import type { CustoPasseio, ParametrosPrecificacao, TipoAtividade, TipoCusto } from "@/lib/types";
import { FORMAS, TIPOS_CUSTO } from "@/lib/rotulos";
import { alunosEstimados, cenario, cenariosComparados, diasMedios, mixDasFormas, pontoEquilibrio, precificarPlanos, precoParaMargem, resultado, resultadoPlanos, sensibilidade, sugestoes } from "@/lib/precificacao";
import { MODELOS_CUSTO } from "@/lib/modelosCusto";
import { data, moeda, numero, parseMoeda, pct } from "@/lib/format";
import { somenteLeitura } from "@/lib/passeio";
import { cn, uid } from "@/lib/utils";
import { Kpi, TextoMarkdown, useConfirmar } from "@/components/comum";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Campo, Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { termos } from "@/lib/termos";
import { useTaxas } from "@/hooks/useTaxas";

export function Num({ valor, onChange, className, ...p }: { valor: number; onChange: (n: number) => void; className?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">) {
  const [txt, setTxt] = useState(String(valor).replace(".", ","));
  // Só ressincroniza quando o valor muda por fora (não enquanto a pessoa digita "12,").
  useEffect(() => {
    if (parseMoeda(txt) !== valor) setTxt(String(valor).replace(".", ","));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);
  return (
    <Input
      inputMode="decimal"
      className={className}
      value={txt}
      onChange={(e) => {
        setTxt(e.target.value);
        const n = parseMoeda(e.target.value);
        if (n != null) onChange(n);
      }}
      {...p}
    />
  );
}

/** Impostos e taxas em % do preço ou em R$ por aluno. */
export function CampoImposto({ modo, pct, valor, disabled, onChange }: {
  modo: "pct" | "valor"; pct: number; valor: number; disabled?: boolean;
  onChange: (m: { impostos_modo: "pct" | "valor"; impostos_pct: number; impostos_valor: number }) => void;
}) {
  const atual = { impostos_modo: modo, impostos_pct: pct, impostos_valor: valor };
  return (
    <Campo rotulo="Impostos" ajuda={modo === "pct" ? "Percentual sobre o preço. Taxas de boleto/cartão são calculadas à parte." : "Valor em reais por aluno pagante."}>
      <div className="flex gap-2">
        <div className="inline-flex shrink-0 overflow-hidden rounded-md border text-xs font-semibold">
          {(["pct", "valor"] as const).map((m) => (
            <button key={m} type="button" disabled={disabled} onClick={() => onChange({ ...atual, impostos_modo: m })}
              className={cn("px-2.5", modo === m ? "bg-marca-grafite text-white" : "bg-card hover:bg-muted")} aria-pressed={modo === m}>
              {m === "pct" ? "%" : "R$"}
            </button>
          ))}
        </div>
        {modo === "pct"
          ? <Num valor={pct} disabled={disabled} onChange={(n) => onChange({ ...atual, impostos_pct: n })} />
          : <Num valor={valor} disabled={disabled} onChange={(n) => onChange({ ...atual, impostos_valor: n })} />}
      </div>
    </Campo>
  );
}

export function Etapa({ n, titulo, descricao, acoes, children }: { n: number; titulo: string; descricao?: string; acoes?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-marca-grafite text-xs font-bold text-marca-amarelo">{n}</span>
          <div>
            <h2 className="font-semibold">{titulo}</h2>
            {descricao && <p className="text-sm text-muted-foreground">{descricao}</p>}
          </div>
        </div>
        {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
      </div>
      {children}
    </section>
  );
}

export function AbaPrecificacao({ q }: { q: PasseioQ }) {
  const d = q.dados!;
  const x = q.derivados!;
  const p = d.passeio;
  const t = termos(p.tipo);
  const leitura = somenteLeitura(p);
  const { confirmar, dialogo } = useConfirmar();

  // Rascunho local: o que foi digitado e ainda não salvo sobrevive à troca de aba ou de status.
  const chaveRascunho = `novameta-precificacao-${p.id}`;
  const rascunho = useMemo<Rascunho>(() => {
    try { return JSON.parse(sessionStorage.getItem(chaveRascunho) ?? "{}"); } catch { return {}; }
  }, [chaveRascunho]);
  const precoSalvo = x.parametros.preco_escolhido ?? p.valor_final;
  const justSalva = x.parametros.justificativa ?? "";
  const [custos, setCustos] = useState<CustoPasseio[]>(rascunho.custos ?? d.custos);
  // Taxas de pagamento: pelas formas aceitas, com os valores de Configurações (divisão igual entre as formas).
  const taxasCfg = useTaxas();
  const [params, setParams] = useState<ParametrosPrecificacao>(rascunho.params ?? soParametros(x.parametros));
  const [precoEscolhido, setPrecoEscolhido] = useState<number | null>(rascunho.preco !== undefined ? rascunho.preco : precoSalvo);
  const [justificativa, setJustificativa] = useState<string>(rascunho.justificativa ?? justSalva);
  const [gerando, setGerando] = useState(false);
  // Planos: estimativa de escolha (%) e preço por plano. Preço gravado só ao definir os valores finais.
  const planosBase = useMemo(() => d.planos.map((pl) => ({ id: pl.id, mix_pct: Number(pl.mix_pct) || 0, preco: pl.valor != null ? Number(pl.valor) : null as number | null })), [d.planos]);
  const [planosEst, setPlanosEst] = useState(rascunho.planos ?? planosBase);
  useEffect(() => { setPlanosEst((v) => (igual(v.map((x) => x.id), planosBase.map((x) => x.id)) ? v : planosBase)); }, [planosBase]);
  const temPlanos = d.planos.length > 0;

  // Quando os dados do servidor mudam, só substitui o que não foi editado.
  const base = useRef({ custos: d.custos, params: soParametros(x.parametros), preco: precoSalvo, just: justSalva });
  useEffect(() => {
    const novo = { custos: d.custos, params: soParametros(x.parametros), preco: precoSalvo, just: justSalva };
    const b = base.current;
    setCustos((c) => (igual(c, b.custos) ? novo.custos : c));
    setParams((o) => (igual(o, b.params) ? novo.params : o));
    setPrecoEscolhido((v) => (v === b.preco ? novo.preco : v));
    setJustificativa((v) => (v === b.just ? novo.just : v));
    base.current = novo;
  }, [d.custos, x.parametros, precoSalvo, justSalva]);

  const custosSujos = !igual(custos, base.current.custos);
  const paramsSujos = !igual(params, base.current.params);
  const precoSujo = precoEscolhido !== base.current.preco || justificativa !== base.current.just;
  const planosSujos = !igual(planosEst, planosBase);
  const sujo = custosSujos || paramsSujos || precoSujo || planosSujos;

  useEffect(() => {
    try {
      if (sujo) sessionStorage.setItem(chaveRascunho, JSON.stringify({ custos, params, preco: precoEscolhido, justificativa, planos: planosEst } satisfies Rascunho));
      else sessionStorage.removeItem(chaveRascunho);
    } catch { /* sem storage */ }
  }, [sujo, custos, params, precoEscolhido, justificativa, planosEst, chaveRascunho]);
  useEffect(() => {
    if (!sujo) return;
    const aviso = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [sujo]);

  const mix = useMemo(() => mixDasFormas(p.formas_pagamento, taxasCfg), [p.formas_pagamento, taxasCfg]);
  const pc = useMemo(() => ({ ...params, mix_pagamento: mix }), [params, mix]);
  const elegiveis = d.participacoes.length;
  const alunos = alunosEstimados(elegiveis, pc.adesao_estimada);
  const planosCalc = useMemo(() => d.planos.map((pl) => ({ ...pl, mix_pct: planosEst.find((x) => x.id === pl.id)?.mix_pct ?? 0 })), [d.planos, planosEst]);
  const dm = useMemo(() => diasMedios(planosCalc), [planosCalc]);
  const cen = useMemo(() => cenario(custos, pc, alunos, dm), [custos, pc, alunos, dm]);
  const linhasPlanos = useMemo(() => precificarPlanos(custos, pc, planosCalc, alunos), [custos, pc, planosCalc, alunos]);
  const precoPlano = (id: string) => {
    const e = planosEst.find((x) => x.id === id)?.preco;
    return e ?? linhasPlanos.find((l) => l.plano.id === id)?.sugestoes[1].preco ?? 0;
  };
  const precosPlanos = new Map(d.planos.map((pl) => [pl.id, precoPlano(pl.id)]));
  const resPlanos = temPlanos ? resultadoPlanos(linhasPlanos, pc, precosPlanos) : null;
  const setPlanoEst = (id: string, patch: Partial<{ mix_pct: number; preco: number | null }>) => setPlanosEst((l) => l.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const sug = useMemo(() => sugestoes(custos, pc, elegiveis), [custos, pc, elegiveis]);
  const preco = precoEscolhido ?? sug[1].preco ?? 0;
  const res = resPlanos ?? resultado(cen, pc, preco);
  const comparados = useMemo(() => cenariosComparados(custos, pc, elegiveis, preco, planosCalc, precosPlanos),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [custos, pc, elegiveis, preco, planosCalc, JSON.stringify([...precosPlanos])]);
  const categoria: TipoAtividade = (p.tipo as string) === "evento" ? "evento_pedagogico" : p.tipo;
  const sugeridos = MODELOS_CUSTO[categoria].filter((m) => !custos.some((c) => c.categoria.trim().toLowerCase() === m.categoria.toLowerCase()));
  const pe = preco > 0 ? pontoEquilibrio(custos, pc, preco, Math.max(elegiveis * 2, 200)) : null;
  const sens = useMemo(() => sensibilidade(custos, pc, elegiveis, preco), [custos, pc, elegiveis, preco]);
  const precoEquilibrio = precoParaMargem(cen, pc, 0);

  const comparacao = useDados(async () => {
    const [passeios, parts, cobs, custosTodos] = await Promise.all([
      db.select("passeios"), db.select("participacoes"), db.select("cobrancas"), db.select("custos_passeio"),
    ]);
    return passeios
      .filter((o) => o.id !== p.id && o.valor_final != null && (o.status === "realizado" || o.status === "fechado"))
      .sort((a, b) => b.data.localeCompare(a.data))
      .slice(0, 6)
      .map((o) => {
        const ps = parts.filter((y) => y.passeio_id === o.id);
        const sim = ps.filter((y) => y.resposta === "sim").length;
        const nao = ps.filter((y) => y.resposta === "nao");
        const presentes = ps.filter((y) => y.presenca_ida).length;
        const recebido = cobs.filter((c) => c.passeio_id === o.id && c.status === "pago").reduce((s, c) => s + Number(c.valor_pago ?? c.valor ?? 0), 0);
        const custo = custosTodos.filter((c) => c.passeio_id === o.id).reduce((s, c) => s + Number(c.valor_realizado ?? 0), 0);
        return {
          id: o.id, nome: o.nome, data: o.data, valor: o.valor_final!,
          adesao: ps.length ? (sim / ps.length) * 100 : 0,
          custoAluno: presentes ? custo / presentes : null,
          margem: recebido ? ((recebido - custo) / recebido) * 100 : null,
          recusaValor: nao.length ? (nao.filter((y) => y.motivo_nao === "valor").length / nao.length) * 100 : 0,
        };
      });
  }, [p.id]);

  const setParam = <K extends keyof ParametrosPrecificacao>(k: K, v: ParametrosPrecificacao[K]) => setParams((o) => ({ ...o, [k]: v }));
  const setCusto = (id: string, patch: Partial<CustoPasseio>) => setCustos((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  const gravarCustos = async () => {
    const antes = new Map(base.current.custos.map((c) => [c.id, c]));
    const agora = new Set(custos.map((c) => c.id));
    const removidos = base.current.custos.filter((c) => !agora.has(c.id)).map((c) => c.id);
    if (removidos.length) await db.remove("custos_passeio", { id: removidos });
    const novos = custos.filter((c) => !antes.has(c.id) && c.categoria.trim());
    if (novos.length) await db.insert("custos_passeio", novos.map(({ id: _id, ...r }) => ({ ...r, passeio_id: p.id })));
    for (const c of custos) {
      const a = antes.get(c.id);
      if (a && !igual(a, c)) {
        await db.update("custos_passeio", { id: c.id }, { categoria: c.categoria, tipo: c.tipo, valor_previsto: c.valor_previsto, capacidade: c.capacidade, descricao: c.descricao });
      }
    }
    base.current = { ...base.current, custos }; // adota a versão do servidor ao recarregar
  };
  const gravarParametros = async () => {
    await db.upsert("parametros_precificacao", [{ ...params, mix_pagamento: [], passeio_id: p.id }], "passeio_id");
    base.current = { ...base.current, params };
  };
  const gravarPreco = async () => {
    await db.upsert("parametros_precificacao", [{ passeio_id: p.id, preco_escolhido: precoEscolhido, justificativa: justificativa || null }], "passeio_id");
    base.current = { ...base.current, preco: precoEscolhido, just: justificativa };
  };
  const executar = async (passos: (() => Promise<void>)[], msg: string | null) => {
    try {
      for (const f of passos) await f();
      if (msg) toast.success(msg);
      mudou();
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      mudou();
      return false;
    }
  };
  const salvarCustos = () => executar([gravarCustos], "Custos salvos.");
  const salvarParametros = () => executar([gravarParametros], "Parâmetros salvos.");
  const salvarPreco = () => executar([gravarPreco], "Preço e justificativa salvos.");
  const gravarPlanos = async () => {
    for (const pl of planosEst) {
      const b = planosBase.find((x) => x.id === pl.id);
      if (b && b.mix_pct !== pl.mix_pct) await db.update("planos", { id: pl.id }, { mix_pct: pl.mix_pct });
    }
  };
  const salvarPlanos = () => executar([gravarPlanos], "Estimativa dos planos salva.");
  const salvarTudo = () => executar([gravarCustos, gravarParametros, gravarPreco, gravarPlanos], "Precificação salva.");
  const descartar = async () => {
    if (!(await confirmar("Descartar alterações não salvas?", { perigo: true, acao: "Descartar" }))) return;
    const b = base.current;
    setCustos(b.custos); setParams(b.params); setPrecoEscolhido(b.preco); setJustificativa(b.just); setPlanosEst(planosBase);
  };
  const BotaoSalvar = ({ sujoAqui, onClick, rotulo }: { sujoAqui: boolean; onClick: () => void; rotulo: string }) =>
    leitura ? null : (
      <>
        {sujoAqui && <span className="text-xs font-medium text-alerta">● não salvo</span>}
        <Button size="sm" variant={sujoAqui ? "marca" : "outline"} onClick={onClick} disabled={!sujoAqui}><Save /> {sujoAqui ? rotulo : "Salvo"}</Button>
      </>
    );

  const definirValoresPlanos = async () => {
    const precos = d.planos.map((pl) => ({ pl, v: Math.round(precoPlano(pl.id) * 100) / 100 }));
    if (precos.some((x) => !(x.v > 0))) return toast.error("Todos os planos precisam de um preço válido.");
    const libera = p.status === "rascunho" || p.status === "precificacao";
    const ok = await confirmar("Definir os preços dos planos como valores finais?", {
      descricao: `${precos.map((x) => `${x.pl.nome}: ${moeda(x.v)}`).join(" · ")}. ${libera ? `${t.O} passa para “Aberto para adesão”. ` : ""}Cobranças ainda não emitidas usam o preço do plano escolhido.`,
      acao: libera ? "Definir e liberar adesão" : "Definir preços",
    });
    if (!ok) return;
    try {
      if (!(await executar([gravarCustos, gravarParametros, gravarPreco, gravarPlanos], null))) return;
      for (const { pl, v } of precos) await db.update("planos", { id: pl.id }, { valor: v });
      const menor = Math.min(...precos.map((x) => x.v));
      await db.update("passeios", { id: p.id }, { valor_final: menor, ...(libera ? { status: "aberto" as const } : {}) });
      // Cobranças não emitidas: preço do plano de cada família (sem plano: menor preço).
      const planoDaPart = new Map(d.participacoes.map((x) => [x.id, x.plano_id]));
      for (const c of d.cobrancas.filter((c) => c.status === "nao_emitido")) {
        const v = precos.find((x) => x.pl.id === planoDaPart.get(c.participacao_id))?.v ?? menor;
        if (Number(c.valor) !== v) await db.update("cobrancas", { id: c.id }, { valor: v });
      }
      setPlanosEst((l) => l.map((x) => ({ ...x, preco: precos.find((y) => y.pl.id === x.id)?.v ?? x.preco })));
      toast.success(libera ? "Preços definidos e adesão liberada." : "Preços atualizados.");
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const definirValor = async () => {
    if (!preco || preco <= 0) return toast.error("Escolha um preço válido.");
    const libera = p.status === "rascunho" || p.status === "precificacao";
    const ok = await confirmar(`Definir ${moeda(preco)} como valor final?`, {
      descricao: libera ? `${t.O} passa para “Aberto para adesão” e as cobranças ainda não emitidas usam esse valor.` : "Cobranças ainda não emitidas serão atualizadas para o novo valor.",
      acao: libera ? "Definir e liberar adesão" : "Definir valor",
    });
    if (!ok) return;
    try {
      if (!(await executar([gravarCustos, gravarParametros, gravarPreco], null))) return;
      await db.update("passeios", { id: p.id }, { valor_final: preco, ...(libera ? { status: "aberto" as const } : {}) });
      await db.update("cobrancas", { passeio_id: p.id, status: "nao_emitido" }, { valor: preco });
      toast.success(libera ? "Valor definido e adesão liberada." : "Valor atualizado.");
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const gerarJustificativa = async () => {
    setGerando(true);
    const ctx = {
      passeio: { nome: p.nome, destino: p.destino, objetivo: p.objetivo, data: data(p.data), lanche_incluso: p.lanche_incluso },
      preco: moeda(preco),
      alunos_estimados: cen.alunos,
      acompanhantes: cen.acompanhantes,
      veiculos: cen.veiculos,
      custos: custos.map((c) => ({ item: c.categoria, tipo: TIPOS_CUSTO[c.tipo], valor: moeda(c.valor_previsto) })),
      custo_por_aluno: moeda(cen.alunos ? cen.custoTotal / cen.alunos : 0),
      formas_pagamento: p.formas_pagamento.map((f) => FORMAS[f]),
      parcelas_max: p.parcelas_max,
    };
    const ia = await db.ia("justificativa_preco", ctx);
    const inclui = custos.map((c) => c.categoria.toLowerCase()).join(", ");
    setJustificativa(ia ?? `O valor de ${moeda(preco)} por aluno cobre ${inclui}, considerando ${cen.alunos} alunos, ${cen.acompanhantes} acompanhantes e ${cen.veiculos} veículo(s). O custo direto estimado é de ${moeda(cen.alunos ? cen.custoTotal / cen.alunos : 0)} por aluno; a diferença cobre taxas de pagamento, impostos e uma reserva para imprevistos (como ausências de última hora), garantindo a realização do passeio com segurança e qualidade. É possível pagar via ${p.formas_pagamento.map((f) => FORMAS[f]).join(", ")}${p.parcelas_max > 1 ? `, com parcelamento em até ${p.parcelas_max}x no cartão` : ""}.`);
    setGerando(false);
  };

  return (
    <div className="space-y-8">
      {dialogo}
      {sujo && !leitura && (
        <div className="sticky top-14 z-30 flex flex-wrap items-center gap-2 rounded-md border border-marca-amarelo bg-accent p-2 shadow-sm lg:top-2">
          <span className="text-sm font-medium">Há alterações não salvas na precificação.</span>
          <span className="flex-1" />
          <Button size="sm" variant="ghost" onClick={descartar}>Descartar</Button>
          <Button size="sm" variant="marca" onClick={salvarTudo}><Save /> Salvar tudo</Button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Kpi rotulo="Elegíveis" valor={elegiveis} detalhe="alunos participantes" />
        <Kpi rotulo="Alunos estimados" valor={cen.alunos} detalhe={`${pct(params.adesao_estimada, 0)} de adesão`} />
        <Kpi rotulo="Pagantes" valor={cen.pagantes} detalhe={`${params.gratuidades} gratuidade(s)`} />
        <Kpi rotulo="Acompanhantes" valor={cen.acompanhantes} />
        <Kpi rotulo="Veículos" valor={cen.veiculos} />
        <Kpi rotulo="Custo total" valor={moeda(cen.custoTotal)} detalhe={`${moeda(cen.alunos ? cen.custoTotal / cen.alunos : 0)}/aluno`} />
      </div>

      <Etapa n={1} titulo="Custos previstos" descricao={`Fixo = valor total. Por aluno, por aluno por dia, por veículo e por acompanhante = valor unitário.${temPlanos ? ` Custos por dia usam a média de ${numero(dm, 1)} dia(s) dos planos.` : ""}`} acoes={<BotaoSalvar sujoAqui={custosSujos} onClick={salvarCustos} rotulo="Salvar custos" />}>
        {!leitura && sugeridos.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-dashed p-2">
            <span className="text-xs font-medium text-muted-foreground">Itens comuns em {t.nome}:</span>
            {sugeridos.map((m) => (
              <button key={m.categoria} type="button" title={m.dica}
                className="rounded-full border bg-card px-2.5 py-0.5 text-xs font-medium hover:bg-muted"
                onClick={() => setCustos((cs) => [...cs, { id: `novo-${uid()}`, passeio_id: p.id, categoria: m.categoria, descricao: null, tipo: m.tipo, valor_previsto: 0, capacidade: m.capacidade ?? null, quantidade_realizada: null, valor_realizado: null, comprovante_url: null }])}>
                + {m.categoria}
              </button>
            ))}
          </div>
        )}
        <Card>
          <CardContent className="overflow-x-auto pt-4 sm:pt-4">
            <table className="tabela">
              <thead><tr><th>Item</th><th>Tipo</th><th className="w-32">Valor (R$)</th><th className="w-24">Lugares</th><th className="text-right">Total previsto</th><th className="w-10" /></tr></thead>
              <tbody>
                {custos.map((c) => (
                  <tr key={c.id} className={!leitura && !Number(c.valor_previsto) ? "bg-amber-50/60 dark:bg-amber-950/20" : ""}>
                    <td><Input className="h-9 min-w-[180px]" value={c.categoria} disabled={leitura} onChange={(e) => setCusto(c.id, { categoria: e.target.value })} placeholder="Ex.: Ingresso" /></td>
                    <td>
                      <Select className="h-9 min-w-[150px]" value={c.tipo} disabled={leitura} onChange={(e) => setCusto(c.id, { tipo: e.target.value as TipoCusto })}>
                        {Object.entries(TIPOS_CUSTO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </Select>
                    </td>
                    <td><Num className="h-9" valor={c.valor_previsto} disabled={leitura} onChange={(n) => setCusto(c.id, { valor_previsto: n })} /></td>
                    <td>{c.tipo === "por_veiculo" ? <Num className="h-9" valor={c.capacidade ?? 0} disabled={leitura} onChange={(n) => setCusto(c.id, { capacidade: Math.round(n) })} /> : <span className="text-muted-foreground">—</span>}</td>
                    <td className="text-right font-medium tabular-nums">{moeda(cen.linhas.get(c.id) ?? 0)}</td>
                    <td>{!leitura && <Button size="icon" variant="ghost" onClick={() => setCustos(custos.filter((y) => y.id !== c.id))} aria-label="Remover custo"><Trash2 /></Button>}</td>
                  </tr>
                ))}
                {!custos.length && <tr><td colSpan={6} className="text-center text-muted-foreground">Cadastre os custos: ônibus, ingresso, lanche, seguro, guia…</td></tr>}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <td colSpan={4} className="border-t px-3 py-2">
                    {!leitura && (
                      <Button size="sm" variant="outline" onClick={() => setCustos([...custos, { id: `novo-${uid()}`, passeio_id: p.id, categoria: "", descricao: null, tipo: "por_aluno", valor_previsto: 0, capacidade: null, quantidade_realizada: null, valor_realizado: null, comprovante_url: null }])}>
                        <Plus /> Adicionar custo
                      </Button>
                    )}
                  </td>
                  <td className="border-t px-3 py-2 text-right tabular-nums">{moeda(cen.custoTotal)}</td>
                  <td className="border-t" />
                </tr>
              </tfoot>
            </table>
          </CardContent>
        </Card>
      </Etapa>

      <Etapa n={2} titulo="Parâmetros" descricao="Premissas do cálculo. As taxas de boleto/cartão/PIX vêm de Configurações, pelas formas aceitas." acoes={<BotaoSalvar sujoAqui={paramsSujos} onClick={salvarParametros} rotulo="Salvar parâmetros" />}>
        <Card>
          <CardContent className="grid gap-6 pt-4 sm:pt-4 lg:grid-cols-3">
            <fieldset className="space-y-3">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Participação</legend>
              <div className="grid grid-cols-2 gap-3">
                <Campo rotulo="Adesão estimada (%)"><Num valor={params.adesao_estimada} disabled={leitura} onChange={(n) => setParam("adesao_estimada", n)} /></Campo>
                <Campo rotulo="Gratuidades (alunos)"><Num valor={params.gratuidades} disabled={leitura} onChange={(n) => setParam("gratuidades", Math.round(n))} /></Campo>
                <Campo rotulo="1 acompanhante a cada (alunos)"><Num valor={params.alunos_por_acompanhante} disabled={leitura} onChange={(n) => setParam("alunos_por_acompanhante", Math.max(1, Math.round(n)))} /></Campo>
                <Campo rotulo="Mínimo de acompanhantes"><Num valor={params.min_acompanhantes} disabled={leitura} onChange={(n) => setParam("min_acompanhantes", Math.round(n))} /></Campo>
              </div>
            </fieldset>
            <fieldset className="space-y-3">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Deduções</legend>
              <div className="grid grid-cols-2 gap-3">
                <CampoImposto modo={params.impostos_modo ?? "pct"} pct={params.impostos_pct} valor={params.impostos_valor ?? 0} disabled={leitura}
                  onChange={(m) => setParams((o) => ({ ...o, ...m }))} />
                <Campo rotulo="Inadimplência (%)"><Num valor={params.inadimplencia_pct} disabled={leitura} onChange={(n) => setParam("inadimplencia_pct", n)} /></Campo>
              </div>
              <div className="rounded-md bg-muted/60 p-2 text-xs">
                <p className="font-medium">Taxas por forma de pagamento</p>
                {mix.map((m) => (
                  <p key={m.forma} className="text-muted-foreground">{FORMAS[m.forma]}: {m.taxa_fixa ? moeda(m.taxa_fixa) : ""}{m.taxa_fixa && m.taxa_pct ? " + " : ""}{m.taxa_pct ? `${numero(m.taxa_pct)}%` : ""}{!m.taxa_fixa && !m.taxa_pct ? "sem taxa" : ""}</p>
                ))}
                <p className="mt-1 text-muted-foreground">Média por aluno: {moeda(cen.taxaFixaMedia + (preco * cen.taxaPctMedia) / 100)}. Ajuste em Configurações.</p>
              </div>
            </fieldset>
            <fieldset className="space-y-3">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Margens</legend>
              <div className="grid grid-cols-2 gap-3">
                <Campo rotulo="Margem mínima (%)"><Num valor={params.margem_minima_pct} disabled={leitura} onChange={(n) => setParam("margem_minima_pct", n)} /></Campo>
                <Campo rotulo="Margem alvo (%)"><Num valor={params.margem_alvo_pct} disabled={leitura} onChange={(n) => setParam("margem_alvo_pct", n)} /></Campo>
                <Campo rotulo="Margem premium (%)"><Num valor={params.margem_premium_pct} disabled={leitura} onChange={(n) => setParam("margem_premium_pct", n)} /></Campo>
              </div>
            </fieldset>
          </CardContent>
        </Card>
      </Etapa>

      {temPlanos && (
        <Etapa n={3} titulo="Preço por plano" descricao="Cada plano paga o seu custo direto (por aluno e por dia) e uma parte dos custos compartilhados, proporcional aos dias. Ajuste quantos % devem escolher cada plano e o preço de cada um."
          acoes={<BotaoSalvar sujoAqui={planosSujos} onClick={salvarPlanos} rotulo="Salvar estimativa" />}>
          <Card>
            <CardContent className="overflow-x-auto pt-4 sm:pt-4">
              <table className="tabela">
                <thead><tr>
                  <th>Plano</th><th className="w-24">Escolha (%)</th><th className="text-right">Alunos</th>
                  <th className="text-right">Custo direto</th><th className="text-right">+ Rateio</th><th className="text-right">= Custo/aluno</th>
                  <th className="text-right">Sugestões (mín · alvo · premium)</th><th className="w-32">Preço (R$)</th><th className="text-right">Margem</th>
                </tr></thead>
                <tbody>
                  {linhasPlanos.map((l) => {
                    const pr = precoPlano(l.plano.id);
                    const r = resultado(l.cen, pc, pr);
                    const atual = d.planos.find((x) => x.id === l.plano.id)?.valor;
                    return (
                      <tr key={l.plano.id}>
                        <td><div className="font-medium">{l.plano.nome}</div><div className="text-xs text-muted-foreground">{l.plano.dias} dia(s){atual != null ? ` · atual ${moeda(Number(atual))}` : ""}</div></td>
                        <td><Num className="h-9" valor={planosEst.find((x) => x.id === l.plano.id)?.mix_pct ?? 0} disabled={leitura} onChange={(n) => setPlanoEst(l.plano.id, { mix_pct: n })} /></td>
                        <td className="text-right tabular-nums">{numero(l.alunos, 0)}</td>
                        <td className="text-right tabular-nums">{moeda(l.custoDireto)}</td>
                        <td className="text-right tabular-nums">{moeda(l.custoRateado)}</td>
                        <td className="text-right font-medium tabular-nums">{moeda(l.custoPorPagante)}</td>
                        <td className="text-right">
                          <div className="flex justify-end gap-1">
                            {l.sugestoes.map((sg) => (
                              <button key={sg.nome} type="button" disabled={leitura || sg.preco == null} title={`${sg.nome}: margem ${pct(sg.margemPct, 0)}`}
                                onClick={() => setPlanoEst(l.plano.id, { preco: sg.preco })}
                                className={cn("rounded border px-1.5 py-0.5 text-xs tabular-nums hover:bg-muted", sg.preco === pr && "border-marca-grafite bg-accent font-semibold")}>
                                {sg.preco != null ? moeda(sg.preco) : "—"}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td><Num className="h-9" valor={pr} disabled={leitura} onChange={(n) => setPlanoEst(l.plano.id, { preco: n })} /></td>
                        <td className={cn("text-right tabular-nums", r.margem < 0 && "font-semibold text-erro")}>{pct(r.margem * 100)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {Math.round(planosEst.reduce((s2, x) => s2 + x.mix_pct, 0)) !== 100 && (
                <p className="mt-2 text-xs text-alerta">A escolha estimada soma {pct(planosEst.reduce((s2, x) => s2 + x.mix_pct, 0), 0)}; o cálculo considera a proporção entre os planos.</p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardContent className="space-y-4 pt-4 sm:pt-4">
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                <Kpi rotulo="Receita bruta" valor={moeda(res.receitaBruta)} detalhe={`preço médio ${moeda(res.preco)}`} />
                <Kpi rotulo="Taxas + impostos" valor={moeda(res.taxas + res.impostos)} detalhe={`inadimplência ${moeda(res.inadimplencia)}`} />
                <Kpi rotulo="Lucro" valor={moeda(res.lucro)} destaque={res.lucro >= 0 ? "verde" : "vermelho"} />
                <Kpi rotulo="Margem" valor={pct(res.margem * 100)} destaque={res.margem * 100 >= params.margem_alvo_pct ? "verde" : res.margem >= 0 ? "amarelo" : "vermelho"} />
              </div>
              {!leitura && <div className="flex justify-end"><Button variant="marca" onClick={definirValoresPlanos}>Definir preços dos planos</Button></div>}
            </CardContent>
          </Card>
        </Etapa>
      )}

      {!temPlanos && <Etapa n={3} titulo="Escolha do preço" descricao="Três sugestões pela margem. Clique numa delas ou digite outro valor. Salvar guarda o preço em estudo; “Definir como valor final” libera a adesão." acoes={<BotaoSalvar sujoAqui={precoSujo} onClick={salvarPreco} rotulo="Salvar preço" />}>
      <div className="grid gap-3 md:grid-cols-3">
        {sug.map((s) => (
          <Card key={s.nome} className={cn("cursor-pointer p-4 transition-shadow hover:shadow-md", s.preco === preco && "ring-2 ring-marca-grafite")} onClick={() => s.preco && setPrecoEscolhido(s.preco)}>
            <div className="flex items-center justify-between">
              <p className="font-semibold">{s.nome}</p>
              {s.nome === "Recomendado" && <Badge variant="marca">margem alvo</Badge>}
            </div>
            <p className="mt-2 text-3xl font-bold">{s.preco != null ? moeda(s.preco) : "inviável"}</p>
            {s.resultado && (
              <p className="mt-1 text-sm text-muted-foreground">Margem {pct(s.resultado.margem * 100)} · lucro {moeda(s.resultado.lucro)}</p>
            )}
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader><CardTitle>Preço escolhido</CardTitle><CardDescription>Resultado estimado com a adesão prevista.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Campo rotulo="Valor por aluno (R$)" className="sm:w-48"><Num valor={preco} disabled={leitura} onChange={(n) => setPrecoEscolhido(n)} /></Campo>
            {!leitura && <Button variant="marca" onClick={definirValor}>Definir como valor final</Button>}
            {p.valor_final != null && <span className="text-sm text-muted-foreground">Valor atual: <strong>{moeda(p.valor_final)}</strong></span>}
          </div>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
            <Kpi rotulo="Receita bruta" valor={moeda(res.receitaBruta)} />
            <Kpi rotulo="Taxas + impostos" valor={moeda(res.taxas + res.impostos)} detalhe={`inadimplência ${moeda(res.inadimplencia)}`} />
            <Kpi rotulo="Lucro" valor={moeda(res.lucro)} destaque={res.lucro >= 0 ? "verde" : "vermelho"} />
            <Kpi rotulo="Margem" valor={pct(res.margem * 100)} destaque={res.margem * 100 >= params.margem_alvo_pct ? "verde" : res.margem >= 0 ? "amarelo" : "vermelho"} />
            <Kpi rotulo="Ponto de equilíbrio" valor={pe != null ? `${pe} pagantes` : "não atinge"} detalhe={pe != null ? `${pct(elegiveis ? ((pe + params.gratuidades) / elegiveis) * 100 : 0, 0)} de adesão · preço mínimo ${moeda(precoEquilibrio)}` : undefined} destaque={pe != null && pe <= cen.pagantes ? "verde" : "vermelho"} />
          </div>
        </CardContent>
      </Card>

      <ComoCalculado cen={cen} pc={pc} preco={preco} />
      </Etapa>}

      <Etapa n={4} titulo="Riscos e referências" descricao="Como o resultado muda com a adesão e como foram os passeios/eventos anteriores.">
      <Card>
        <CardHeader><CardTitle>Cenários lado a lado</CardTitle><CardDescription>E se a adesão for menor ou maior que a estimada? {temPlanos ? "Com os preços por plano escolhidos." : `No preço de ${moeda(preco)}.`}</CardDescription></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-3">
          {comparados.map((c) => (
            <div key={c.nome} className={cn("rounded-lg border p-3", c.nome === "Realista" && "border-marca-grafite", c.resultado.lucro < 0 && "border-red-300 bg-red-50 dark:bg-red-950/20")}>
              <div className="flex items-baseline justify-between"><p className="font-semibold">{c.nome}</p><span className="text-xs text-muted-foreground">adesão {pct(c.adesao, 0)}</span></div>
              <dl className="mt-2 space-y-1 text-sm">
                <div className="flex justify-between"><dt className="text-muted-foreground">Alunos</dt><dd className="tabular-nums">{numero(c.alunos, 0)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Custo total</dt><dd className="tabular-nums">{moeda(c.custoTotal)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Custo por aluno</dt><dd className="tabular-nums">{moeda(c.custoPorAluno)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Receita</dt><dd className="tabular-nums">{moeda(c.resultado.receitaBruta)}</dd></div>
                <div className="flex justify-between font-semibold"><dt>Lucro</dt><dd className={cn("tabular-nums", c.resultado.lucro < 0 && "text-erro")}>{moeda(c.resultado.lucro)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Margem</dt><dd className="tabular-nums">{pct(c.resultado.margem * 100)}</dd></div>
                {c.precoRecomendado != null && <div className="flex justify-between text-xs"><dt className="text-muted-foreground">Preço p/ margem alvo</dt><dd className="tabular-nums">{moeda(c.precoRecomendado)}</dd></div>}
              </dl>
            </div>
          ))}
        </CardContent>
      </Card>
      <div className="grid gap-4 xl:grid-cols-2">
        {!temPlanos && <Card>
          <CardHeader><CardTitle>Sensibilidade à adesão</CardTitle><CardDescription>No preço de {moeda(preco)}.</CardDescription></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="tabela">
              <thead><tr><th>Adesão</th><th className="text-right">Alunos</th><th className="text-right">Custo/aluno</th><th className="text-right">Lucro</th><th className="text-right">Margem</th></tr></thead>
              <tbody>
                {sens.map((l) => (
                  <tr key={l.adesao} className={l.lucro < 0 ? "bg-red-50 text-red-800" : ""}>
                    <td>{pct(l.adesao, 0)}</td>
                    <td className="text-right">{l.alunos}</td>
                    <td className="text-right">{moeda(l.custoPorAluno)}</td>
                    <td className="text-right font-medium">{moeda(l.lucro)}</td>
                    <td className="text-right">{pct(l.margem * 100)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>}

        <Card className={temPlanos ? "xl:col-span-2" : undefined}>
          <CardHeader><CardTitle>Eventos anteriores</CardTitle><CardDescription>Realizados ou fechados, para comparação.</CardDescription></CardHeader>
          <CardContent className="overflow-x-auto">
            {comparacao.dados?.length ? (
              <table className="tabela">
                <thead><tr><th>Nome</th><th className="text-right">Valor</th><th className="text-right">Adesão</th><th className="text-right">Custo/aluno</th><th className="text-right">Margem</th><th className="text-right">Recusa “valor”</th></tr></thead>
                <tbody>
                  {comparacao.dados.map((c) => (
                    <tr key={c.id}>
                      <td><div className="font-medium">{c.nome}</div><div className="text-xs text-muted-foreground">{data(c.data)}</div></td>
                      <td className="text-right">{moeda(c.valor)}</td>
                      <td className="text-right">{pct(c.adesao, 0)}</td>
                      <td className="text-right">{c.custoAluno != null ? moeda(c.custoAluno) : "—"}</td>
                      <td className="text-right">{c.margem != null ? pct(c.margem) : "—"}</td>
                      <td className={cn("text-right", c.recusaValor >= 40 && "font-semibold text-erro")}>{pct(c.recusaValor, 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="text-sm text-muted-foreground">Sem passeios/eventos anteriores com fechamento.</p>}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Justificativa do preço</CardTitle>
          <Button size="sm" variant="outline" onClick={gerarJustificativa} disabled={gerando || leitura}><Sparkles /> {gerando ? "Gerando…" : "Gerar com IA"}</Button>
        </CardHeader>
        <CardContent>
          {leitura ? (justificativa ? <TextoMarkdown texto={justificativa} /> : <p className="text-sm text-muted-foreground">Sem justificativa.</p>) : (
            <Textarea rows={6} value={justificativa} onChange={(e) => setJustificativa(e.target.value)} placeholder={`Gere com IA ou escreva um texto curto explicando a composição do valor para as famílias e a equipe (${numero(cen.alunos, 0)} alunos estimados).`} />
          )}
          {!leitura && <div className="mt-2 flex justify-end gap-2"><BotaoSalvar sujoAqui={precoSujo} onClick={salvarPreco} rotulo="Salvar preço e justificativa" /></div>}
        </CardContent>
      </Card>
      </Etapa>
    </div>
  );
}

/** Explicação curta, com os números do evento, de como o preço sai da conta. */
function ComoCalculado({ cen, pc, preco }: { cen: ReturnType<typeof cenario>; pc: ParametrosPrecificacao; preco: number }) {
  if (!cen.pagantes) return null;
  const custoPag = cen.custoTotal / cen.pagantes;
  const imp = pc.impostos_modo === "valor" ? 0 : pc.impostos_pct;
  const deducoes = cen.taxaPctMedia * 100 + imp + pc.inadimplencia_pct;
  return (
    <details className="rounded-md border bg-muted/40 p-3 text-sm">
      <summary className="cursor-pointer font-medium">Como o preço é calculado</summary>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
        <li>Custo total {moeda(cen.custoTotal)} ÷ {cen.pagantes} pagantes = <strong className="text-foreground">{moeda(custoPag)}</strong> por aluno pagante.</li>
        <li>Somam-se as taxas fixas de pagamento{pc.impostos_modo === "valor" ? " e o imposto por aluno" : ""}: {moeda(cen.taxaFixaMedia + (pc.impostos_modo === "valor" ? Number(pc.impostos_valor) || 0 : 0))}.</li>
        <li>Do preço saem {pct(deducoes)} (taxas % de cartão, impostos e inadimplência) e a margem desejada.</li>
        <li>Preço = custo ÷ (100% − deduções − margem). Ex.: margem alvo {pct(pc.margem_alvo_pct, 0)} → divide por {pct(100 - deducoes - pc.margem_alvo_pct)}.</li>
        <li>No preço escolhido ({moeda(preco)}), cada pagante deixa {moeda(preco - custoPag)} acima do custo direto, antes das deduções.</li>
      </ol>
    </details>
  );
}

interface Rascunho {
  planos?: { id: string; mix_pct: number; preco: number | null }[];
  custos?: CustoPasseio[];
  params?: ParametrosPrecificacao;
  preco?: number | null;
  justificativa?: string;
}

/** Só os campos de parâmetros editados na etapa 2 (sem preço/justificativa, salvos na etapa 3). */
function soParametros(pp: ParametrosPrecificacao): ParametrosPrecificacao {
  const { preco_escolhido: _p, justificativa: _j, ...resto } = pp as ParametrosPrecificacao & { created_at?: string };
  return { ...resto, mix_pagamento: [] };
}

function igual(a: unknown, b: unknown) {
  return JSON.stringify(a, (_k, v) => (typeof v === "string" && v !== "" && !isNaN(Number(v)) && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v)) ===
    JSON.stringify(b, (_k, v) => (typeof v === "string" && v !== "" && !isNaN(Number(v)) && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v));
}
