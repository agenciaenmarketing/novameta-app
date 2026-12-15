// Visão rápida do caixa do evento: quanto entrou, o que falta e onde está a pendência.
import { useMemo } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { PasseioQ } from "@/hooks/usePasseio";
import type { FormaPagamento, StatusCobrancaEfetivo } from "@/lib/types";
import { FORMAS } from "@/lib/rotulos";
import { statusCobrancaEfetivo } from "@/lib/cobranca";
import { data, moeda } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Fatia = "pago" | "a_vencer" | "vencido" | "a_emitir";
const FATIAS: Record<Fatia, { rotulo: string; cor: string }> = {
  pago: { rotulo: "Recebido", cor: "bg-ok" },
  a_vencer: { rotulo: "Emitido, a vencer", cor: "bg-sky-500" },
  vencido: { rotulo: "Vencido", cor: "bg-erro" },
  a_emitir: { rotulo: "Cobrança a emitir", cor: "bg-muted-foreground/40" },
};
const fatiaDe = (s: StatusCobrancaEfetivo): Fatia | null =>
  s === "pago" ? "pago" : s === "emitido" ? "a_vencer" : s === "vencido" ? "vencido" : s === "nao_emitido" ? "a_emitir" : null;

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const curto = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export function RaioXFinanceiro({ q, hoje }: { q: PasseioQ; hoje: string }) {
  const d = q.dados!;
  const x = q.derivados!;
  const p = d.passeio;

  const r = useMemo(() => {
    const tot: Record<Fatia, { v: number; n: number }> = { pago: { v: 0, n: 0 }, a_vencer: { v: 0, n: 0 }, vencido: { v: 0, n: 0 }, a_emitir: { v: 0, n: 0 } };
    const salas = new Map<string, { nome: string; total: number; pagos: number; aberto: number; vencidos: number }>();
    const formas = new Map<FormaPagamento | "sem", { v: number; n: number }>();
    const porDia = new Map<string, number>();
    let isentos = 0;
    for (const pt of d.participacoes) {
      if (pt.resposta !== "sim") continue;
      const c = x.cobPorPart.get(pt.id);
      const s = statusCobrancaEfetivo(c, hoje);
      if (s === "isento") isentos++;
      const f = fatiaDe(s);
      if (!f) continue;
      const valor = Number(c?.valor ?? p.valor_final ?? 0);
      const recebido = Number(c?.valor_pago ?? valor);
      tot[f].v += f === "pago" ? recebido : valor;
      tot[f].n++;
      const sala = salas.get(pt.turma_id ?? "") ?? { nome: x.turmaNome.get(pt.turma_id ?? "") ?? "Sem sala", total: 0, pagos: 0, aberto: 0, vencidos: 0 };
      sala.total++;
      if (f === "pago") sala.pagos++;
      else sala.aberto += valor;
      if (f === "vencido") sala.vencidos++;
      salas.set(pt.turma_id ?? "", sala);
      if (f === "pago") {
        const k = c?.forma ?? "sem";
        const fm = formas.get(k) ?? { v: 0, n: 0 };
        fm.v += recebido; fm.n++;
        formas.set(k, fm);
        if (c?.pago_em) porDia.set(c.pago_em, (porDia.get(c.pago_em) ?? 0) + recebido);
      }
    }
    const previsto = tot.pago.v + tot.a_vencer.v + tot.vencido.v + tot.a_emitir.v;
    let acum = 0;
    const serie = [...porDia.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([dia, v]) => ({ dia, acumulado: Math.round((acum += v) * 100) / 100 }));
    const listaSalas = [...salas.values()].sort((a, b) => pct(a.pagos, a.total) - pct(b.pagos, b.total) || a.nome.localeCompare(b.nome, "pt-BR"));
    const listaFormas = [...formas.entries()].sort((a, b) => b[1].v - a[1].v);
    return { tot, previsto, serie, listaSalas, listaFormas, isentos };
  }, [d.participacoes, x, p.valor_final, hoje]);

  const { tot, previsto } = r;
  const recebidoPct = pct(tot.pago.v, previsto);

  return (
    <div className="space-y-3">
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Recebido</p>
              <p className="font-display text-2xl font-bold tabular-nums sm:text-3xl">
                {moeda(tot.pago.v)} <span className="text-base font-normal text-muted-foreground">de {moeda(previsto)}</span>
              </p>
            </div>
            <p className="font-display text-3xl font-bold tabular-nums text-ok">{recebidoPct}%</p>
          </div>
          <div className="flex h-4 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={`${recebidoPct}% recebido`}>
            {(Object.keys(FATIAS) as Fatia[]).map((f) => tot[f].v > 0 && (
              <div key={f} className={cn("h-full", FATIAS[f].cor)} style={{ width: `${(tot[f].v / previsto) * 100}%` }} title={`${FATIAS[f].rotulo}: ${moeda(tot[f].v)}`} />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm lg:grid-cols-4">
            {(Object.keys(FATIAS) as Fatia[]).map((f) => (
              <div key={f} className="flex items-start gap-2">
                <span className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", FATIAS[f].cor)} />
                <div>
                  <p className="text-muted-foreground">{FATIAS[f].rotulo}</p>
                  <p className={cn("font-semibold tabular-nums", f === "vencido" && tot.vencido.n > 0 && "text-erro")}>{moeda(tot[f].v)} <span className="font-normal text-muted-foreground">· {tot[f].n}</span></p>
                </div>
              </div>
            ))}
          </div>
          {r.isentos > 0 && <p className="text-xs text-muted-foreground">{r.isentos} isento(s) fora da conta.</p>}
        </CardContent>
      </Card>

      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader className="pb-2"><CardTitle className="text-base">Pagamento por sala</CardTitle></CardHeader>
          <CardContent className="max-h-72 space-y-2 overflow-y-auto">
            {r.listaSalas.map((s) => (
              <div key={s.nome} className="text-sm">
                <div className="flex justify-between gap-2">
                  <span className="font-medium">{s.nome}</span>
                  <span className="tabular-nums text-muted-foreground">{s.pagos}/{s.total}{s.vencidos ? <span className="text-erro"> · {s.vencidos} vencido(s)</span> : null}</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div className={cn("h-full", pct(s.pagos, s.total) === 100 ? "bg-ok" : s.vencidos ? "bg-erro" : "bg-alerta")} style={{ width: `${pct(s.pagos, s.total)}%` }} />
                </div>
                {s.aberto > 0 && <p className="text-xs text-muted-foreground">Falta {moeda(s.aberto)}</p>}
              </div>
            ))}
            {!r.listaSalas.length && <p className="text-sm text-muted-foreground">Ninguém confirmado ainda.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Recebido por forma</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {r.listaFormas.map(([k, v]) => (
              <div key={k} className="text-sm">
                <div className="flex justify-between gap-2">
                  <span>{k === "sem" ? "Não informada" : FORMAS[k]}</span>
                  <span className="tabular-nums">{moeda(v.v)} <span className="text-muted-foreground">· {v.n}</span></span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-marca-roxo" style={{ width: `${pct(v.v, tot.pago.v)}%` }} />
                </div>
              </div>
            ))}
            {!r.listaFormas.length && <p className="text-sm text-muted-foreground">Nenhum pagamento ainda.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Entradas ao longo do tempo</CardTitle></CardHeader>
          <CardContent>
            {r.serie.length > 1 ? (
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={r.serie} margin={{ left: -10, right: 8, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="dia" tickFormatter={curto} fontSize={11} />
                    <YAxis fontSize={11} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                    <Tooltip formatter={(v) => moeda(Number(v))} labelFormatter={(l) => data(String(l))} />
                    {p.vencimento_pagamento && <ReferenceLine x={p.vencimento_pagamento} stroke="hsl(var(--erro))" strokeDasharray="4 4" label={{ value: "venc.", fontSize: 10 }} />}
                    <ReferenceLine y={previsto} stroke="hsl(var(--ok))" strokeDasharray="4 4" />
                    <Line type="stepAfter" dataKey="acumulado" name="Recebido acumulado" stroke="hsl(var(--ok))" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">O gráfico aparece quando houver pagamentos em mais de um dia.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
