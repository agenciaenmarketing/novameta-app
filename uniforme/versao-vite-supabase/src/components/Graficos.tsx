import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { moeda, moedaK, pct } from "@/lib/format";
import { soma } from "@/lib/dominio";

export interface Serie { chave: string; rotulo: string; cor: string }
export const SERIES_TIPO: Serie[] = [
  { chave: "p", rotulo: "Pronta entrega", cor: "var(--serie-1)" },
  { chave: "e", rotulo: "Encomenda", cor: "var(--serie-2)" },
];

/** Colunas empilhadas (ex.: pronta entrega × encomenda por dia). */
export function ColunasEmpilhadas({ dados, series = SERIES_TIPO, fmtEixo = moedaK, fmtValor = moeda, altura = 240 }: {
  dados: ({ label: string; full?: string; extra?: string | null } & Record<string, unknown>)[];
  series?: Serie[]; fmtEixo?: (v: number) => string; fmtValor?: (v: number) => string; altura?: number;
}) {
  return (
    <div style={{ height: altura }} className="w-full text-xs">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "hsl(var(--border))" }} tick={{ fill: "hsl(var(--muted-foreground))" }} interval="preserveStartEnd" minTickGap={6} />
          <YAxis tickFormatter={fmtEixo} tickLine={false} axisLine={false} width={64} tick={{ fill: "hsl(var(--muted-foreground))" }} />
          <Tooltip
            cursor={{ fill: "hsl(var(--muted))", opacity: 0.6 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload as Record<string, unknown> & { label: string; full?: string; extra?: string | null };
              const tot = soma(series, (s) => +(d[s.chave] as number) || 0);
              return (
                <div className="rounded-md border bg-card p-2 text-xs shadow-md">
                  <p className="mb-1 font-semibold">{d.full || d.label}</p>
                  {series.map((s) => (
                    <p key={s.chave} className="flex items-center gap-2">
                      <i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: s.cor }} />
                      {s.rotulo}<span className="ml-auto pl-3 tabular-nums">{fmtValor(+(d[s.chave] as number) || 0)}</span>
                    </p>
                  ))}
                  {series.length > 1 && <p className="mt-1 flex border-t pt-1 font-semibold">Total<span className="ml-auto pl-3 tabular-nums">{fmtValor(tot)}</span></p>}
                  {d.extra && <p className="text-muted-foreground">{d.extra}</p>}
                </div>
              );
            }}
          />
          {series.map((s, i) => (
            <Bar key={s.chave} dataKey={s.chave} stackId="a" fill={s.cor} radius={i === series.length - 1 ? [4, 4, 0, 0] : 0} maxBarSize={28} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Legenda({ series = SERIES_TIPO }: { series?: Serie[] }) {
  return (
    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
      {series.map((s) => (
        <span key={s.chave} className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: s.cor }} />{s.rotulo}</span>
      ))}
    </div>
  );
}

/** Barras horizontais com valor e participação. */
export function BarrasHorizontais({ linhas, fmt = moeda }: { linhas: { rotulo: string; v: number }[]; fmt?: (v: number) => string }) {
  const tot = soma(linhas, (r) => r.v);
  const max = Math.max(1, ...linhas.map((r) => r.v));
  return (
    <div className="space-y-2">
      {linhas.map((r) => (
        <div key={r.rotulo} className="grid grid-cols-[minmax(0,9rem)_1fr_auto_2.5rem] items-center gap-2 text-sm">
          <span className="truncate">{r.rotulo}</span>
          <div className="h-2.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-[var(--serie-1)]" style={{ width: `${(r.v / max) * 100}%` }} /></div>
          <span className="tabular-nums">{fmt(r.v)}</span>
          <span className="text-right text-xs text-muted-foreground">{pct(r.v, tot)}</span>
        </div>
      ))}
    </div>
  );
}

/** Barra de participação pronta entrega × encomenda. */
export function Mistura({ a, b, fmt = moeda }: { a: number; b: number; fmt?: (v: number) => string }) {
  const t = a + b;
  return (
    <div className="space-y-2">
      <div className="flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={`Pronta entrega ${pct(a, t)}, encomenda ${pct(b, t)}`}>
        {t > 0 && <><div style={{ width: `${(a / t) * 100}%`, background: "var(--serie-1)" }} /><div style={{ width: `${(b / t) * 100}%`, background: "var(--serie-2)" }} /></>}
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: "var(--serie-1)" }} />Pronta entrega: <b className="text-foreground">{pct(a, t)}</b> · {fmt(a)}</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: "var(--serie-2)" }} />Encomenda: <b className="text-foreground">{pct(b, t)}</b> · {fmt(b)}</span>
      </div>
    </div>
  );
}
