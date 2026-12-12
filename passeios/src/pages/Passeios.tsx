import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, MapPin, CalendarDays } from "lucide-react";
import { db, useDados } from "@/data";
import { useAuth } from "@/auth/AuthContext";
import { data, pct } from "@/lib/format";
import { termos } from "@/lib/termos";
import type { TipoAtividade } from "@/lib/types";
import { Cabecalho, Carregando, Erro, Vazio } from "@/components/comum";
import { BadgeStatus } from "@/components/StatusPasseio";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

export default function Passeios() {
  const { pode } = useAuth();
  const [filtro, setFiltro] = useState<"todos" | TipoAtividade>("todos");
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

  return (
    <>
      <Cabecalho
        titulo="Passeios e Eventos"
        descricao="Cada passeio ou evento percorre o fluxo de adesão, cobrança, realização e fechamento."
        acoes={pode.editarPedagogico && <Button asChild><Link to="/passeios/novo"><Plus /> Novo passeio/evento</Link></Button>}
      />
      {!!dados?.passeios.length && (
        <div className="mb-3 flex gap-1">
          {(["todos", "passeio", "evento"] as const).map((v) => (
            <Button key={v} size="sm" variant={filtro === v ? "default" : "outline"} onClick={() => setFiltro(v)}>
              {v === "todos" ? "Todos" : v === "passeio" ? "🚌 Passeios" : "🎉 Eventos"}
            </Button>
          ))}
        </div>
      )}
      {carregando ? <Carregando /> : erro ? <Erro msg={erro} /> : !dados?.passeios.length ? (
        <Vazio titulo="Nenhum passeio ou evento ainda" descricao="Crie o primeiro e selecione as séries participantes." acao={pode.editarPedagogico && <Button asChild><Link to="/passeios/novo"><Plus /> Novo passeio/evento</Link></Button>} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {dados.passeios.filter((p) => filtro === "todos" || (p.tipo ?? "passeio") === filtro).map((p) => {
            const s = dados.stats.get(p.id) ?? { total: 0, sim: 0 };
            // Financeiro só enxerga participações "Sim": a adesão percentual não faz sentido para ele.
            const adesao = s.total && pode.verPedagogicoCompleto ? (s.sim / s.total) * 100 : null;
            return (
              <Link key={p.id} to={`/passeios/${p.id}`}>
                <Card className="h-full p-4 transition-shadow hover:shadow-md">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold">{p.nome}</h3>
                    <BadgeStatus status={p.status} />
                  </div>
                  <p className="mt-1 text-xs font-medium text-muted-foreground">{termos(p.tipo).emoji} {termos(p.tipo).Nome}</p>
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
      )}
    </>
  );
}
