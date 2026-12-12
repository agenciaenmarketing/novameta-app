import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, MapPin, CalendarDays, Search, X } from "lucide-react";
import { db, useDados } from "@/data";
import { useAuth } from "@/auth/AuthContext";
import { data, pct } from "@/lib/format";
import { termos, TIPOS_ATIVIDADE } from "@/lib/termos";
import type { Passeio, TipoAtividade } from "@/lib/types";
import { Cabecalho, Carregando, Erro, Vazio } from "@/components/comum";
import { BadgeStatus } from "@/components/StatusPasseio";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";

const CHAVE_FILTRO = "novameta-eventos-filtro";
type Filtro = { ano: string; tipo: "todos" | TipoAtividade; tags: string[]; busca: string };

/** Categoria normalizada (registros antigos "evento" → evento pedagógico). */
export const categoria = (p: Pick<Passeio, "tipo">): TipoAtividade => ((p.tipo as string) === "evento" ? "evento_pedagogico" : p.tipo ?? "passeio");

export default function Passeios() {
  const { pode } = useAuth();
  const [f, setF] = useState<Filtro>(() => {
    try {
      const s = sessionStorage.getItem(CHAVE_FILTRO);
      if (s) return JSON.parse(s);
    } catch { /* */ }
    return { ano: "todos", tipo: "todos", tags: [], busca: "" };
  });
  const mudar = (patch: Partial<Filtro>) => setF((x) => {
    const n = { ...x, ...patch };
    try { sessionStorage.setItem(CHAVE_FILTRO, JSON.stringify(n)); } catch { /* */ }
    return n;
  });
  const { dados, carregando, erro } = useDados(async () => {
    const [passeios, parts] = await Promise.all([db.select("passeios"), db.select("participacoes")]);
    const stats = new Map<string, { total: number; sim: number }>();
    for (const p of parts) {
      const s = stats.get(p.passeio_id) ?? { total: 0, sim: 0 };
      s.total++;
      if (p.resposta === "sim") s.sim++;
      stats.set(p.passeio_id, s);
    }
    return { passeios: passeios.sort((a, b) => b.data.localeCompare(a.data)), stats };
  });

  const anos = useMemo(() => [...new Set((dados?.passeios ?? []).map((p) => p.data.slice(0, 4)))].sort().reverse(), [dados]);
  const tags = useMemo(() => [...new Set((dados?.passeios ?? []).flatMap((p) => p.tags ?? []))].sort(), [dados]);
  const lista = (dados?.passeios ?? []).filter((p) =>
    (f.ano === "todos" || p.data.startsWith(f.ano)) &&
    (f.tipo === "todos" || categoria(p) === f.tipo) &&
    f.tags.every((tg) => (p.tags ?? []).includes(tg)) &&
    (!f.busca || `${p.nome} ${p.destino}`.toLowerCase().includes(f.busca.toLowerCase())),
  );
  const filtrando = f.tipo !== "todos" || f.tags.length > 0 || !!f.busca;

  return (
    <>
      <Cabecalho
        titulo="Eventos"
        descricao="Passeios, festas, eventos pedagógicos, formaturas e cursos: respostas das famílias, cobrança, realização e fechamento."
        acoes={pode.editarPedagogico && <Button asChild><Link to="/passeios/novo"><Plus /> Novo evento</Link></Button>}
      />
      {!!dados?.passeios.length && (
        <Card className="mb-4 space-y-3 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Select aria-label="Ano" className="h-9 w-40" value={f.ano} onChange={(e) => mudar({ ano: e.target.value })}>
              {!anos.includes(f.ano) && f.ano !== "todos" && <option value={f.ano}>{f.ano}</option>}
              {anos.map((a) => <option key={a} value={a}>{a}</option>)}
              <option value="todos">Todos os anos</option>
            </Select>
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input className="h-9 pl-8" placeholder="Buscar por nome ou local" value={f.busca} onChange={(e) => mudar({ busca: e.target.value })} />
            </div>
            {filtrando && <Button size="sm" variant="ghost" onClick={() => mudar({ tipo: "todos", tags: [], busca: "" })}><X /> Limpar filtros</Button>}
          </div>
          <div className="flex flex-wrap gap-1">
            {(["todos", ...Object.keys(TIPOS_ATIVIDADE)] as ("todos" | TipoAtividade)[]).map((v) => (
              <Button key={v} size="sm" variant={f.tipo === v ? "default" : "outline"} onClick={() => mudar({ tipo: v })}>
                {v === "todos" ? "Todas as categorias" : `${termos(v).emoji} ${TIPOS_ATIVIDADE[v]}`}
              </Button>
            ))}
          </div>
          {tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">Etiquetas:</span>
              {tags.map((tg) => {
                const on = f.tags.includes(tg);
                return (
                  <button key={tg} type="button" aria-pressed={on} onClick={() => mudar({ tags: on ? f.tags.filter((x) => x !== tg) : [...f.tags, tg] })}
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${on ? "border-transparent bg-marca-amarelo text-marca-grafite" : "hover:bg-muted"}`}>
                    #{tg}
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      )}
      {carregando ? <Carregando /> : erro ? <Erro msg={erro} /> : !dados?.passeios.length ? (
        <Vazio titulo="Nenhum evento ainda" descricao="Crie o primeiro e selecione as séries participantes." acao={pode.editarPedagogico && <Button asChild><Link to="/passeios/novo"><Plus /> Novo evento</Link></Button>} />
      ) : !lista.length ? (
        <Vazio titulo="Nada com esses filtros" descricao="Troque o ano, a categoria ou as etiquetas." />
      ) : (
        <>
          <p className="mb-2 text-sm text-muted-foreground">{lista.length} evento(s)</p>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {lista.map((p) => {
              const s = dados.stats.get(p.id) ?? { total: 0, sim: 0 };
              // Financeiro só enxerga participações "Sim": a adesão percentual não faz sentido para ele.
              const adesao = s.total && pode.verPedagogicoCompleto ? (s.sim / s.total) * 100 : null;
              const t = termos(categoria(p));
              return (
                <Link key={p.id} to={`/passeios/${p.id}`}>
                  <Card className="h-full p-4 transition-shadow hover:shadow-md">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold">{p.nome}</h3>
                      <BadgeStatus status={p.status} />
                    </div>
                    <p className="mt-1 text-xs font-medium text-muted-foreground">{t.emoji} {TIPOS_ATIVIDADE[categoria(p)]}{(p.tags ?? []).map((tg) => ` · #${tg}`).join("")}</p>
                    <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground"><CalendarDays className="h-4 w-4" /> {data(p.data)}</p>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="h-4 w-4" /> {p.destino}</p>
                    {adesao != null ? (
                      <div className="mt-3">
                        <div className="mb-1 flex justify-between text-xs"><span>Adesão {s.sim}/{s.total}</span><span>{pct(adesao, 0)} · meta {pct(p.meta_adesao, 0)}</span></div>
                        <Progress value={adesao} cor={adesao >= p.meta_adesao ? "bg-ok" : "bg-alerta"} />
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-muted-foreground">{s.sim} aluno(s) confirmados</p>
                    )}
                  </Card>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
