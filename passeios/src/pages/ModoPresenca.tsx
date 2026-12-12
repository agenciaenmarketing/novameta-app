import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, Check, HeartPulse } from "lucide-react";
import { toast } from "sonner";
import { db, mudou } from "@/data";
import { useAuth } from "@/auth/AuthContext";
import { usePasseio } from "@/hooks/usePasseio";
import { somenteLeitura } from "@/lib/passeio";
import { normalizar, cn } from "@/lib/utils";
import { Carregando, Erro, useConfirmar } from "@/components/comum";
import { Select } from "@/components/ui/input";
import type { Participacao } from "@/lib/types";

export default function ModoPresenca() {
  const { id } = useParams();
  const { pode } = useAuth();
  const q = usePasseio(id);
  const { confirmar, dialogo } = useConfirmar();
  const [trecho, setTrecho] = useState<"ida" | "volta">("ida");
  const [turma, setTurma] = useState("");
  const [busca, setBusca] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);

  const lista = useMemo(() => {
    if (!q.dados) return [];
    const qn = normalizar(busca);
    return q.dados.participacoes
      .filter((p) => p.resposta === "sim" && (!turma || p.turma_id === turma) && (!qn || normalizar(q.dados!.alunos.get(p.aluno_id)?.nome ?? "").includes(qn)))
      .sort((a, b) => (q.dados!.alunos.get(a.aluno_id)?.nome ?? "").localeCompare(q.dados!.alunos.get(b.aluno_id)?.nome ?? "", "pt-BR"));
  }, [q.dados, turma, busca]);

  if (!pode.editarPedagogico && !pode.professor) return <div className="p-4"><Erro msg="Modo presença é da Coordenação e dos professores." /></div>;
  if (q.carregando && !q.dados) return <Carregando />;
  if (!q.dados || !q.derivados) return <div className="p-4"><Erro msg={q.erro ?? "Passeio/evento não encontrado."} /></div>;
  const d = q.dados;
  const x = q.derivados;
  const leitura = somenteLeitura(d.passeio);
  const campo = trecho === "ida" ? "presenca_ida" : "presenca_volta";
  const presentes = lista.filter((p) => p[campo]).length;

  const marcar = async (p: Participacao) => {
    if (leitura || ocupado) return;
    const novo = !p[campo];
    if (novo && trecho === "ida") {
      const alertas = [!x.pago(p.id) && "sem pagamento confirmado"].filter(Boolean);
      if (alertas.length) {
        const nome = d.alunos.get(p.aluno_id)?.nome;
        const ok = await confirmar(`Atenção: ${nome}`, { descricao: `Aluno ${alertas.join(" e ")}. Confirmar embarque mesmo assim?`, acao: "Confirmar embarque", perigo: true });
        if (!ok) return;
      }
    }
    setOcupado(p.id);
    try {
      await db.update("participacoes", { id: p.id }, { [campo]: novo } as Partial<Participacao>);
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOcupado(null);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-8">
      {dialogo}
      <header className="sticky top-0 z-40 space-y-2 bg-marca-grafite p-3 text-white shadow">
        <div className="flex items-center gap-2">
          <Link to={pode.soProfessor ? "/" : `/passeios/${d.passeio.id}?aba=pedagogico`} aria-label="Voltar" className="p-1"><ArrowLeft /></Link>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{d.passeio.nome}</p>
            <p className="text-xs text-white/70">Check-in · {presentes}/{lista.length} presentes</p>
          </div>
          <div className="flex overflow-hidden rounded-md bg-white/10 text-sm font-semibold">
            {(["ida", "volta"] as const).map((t) => (
              <button key={t} className={cn("px-3 py-1.5", trecho === t && "bg-marca-amarelo text-marca-grafite")} onClick={() => setTrecho(t)}>{t === "ida" ? "Ida" : "Volta"}</button>
            ))}
          </div>
        </div>
        <div className="flex gap-2">
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar aluno" className="h-10 min-w-0 flex-1 rounded-md px-3 text-sm text-black" />
          <Select className="h-10 w-32 text-black" value={turma} onChange={(e) => setTurma(e.target.value)}>
            <option value="">Todas</option>
            {d.todasTurmas.filter((t) => d.participacoes.some((pt) => pt.turma_id === t.id && pt.resposta === "sim")).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </Select>
        </div>
        <div className="h-1.5 overflow-hidden rounded bg-white/20"><div className="h-full bg-marca-amarelo transition-all" style={{ width: `${lista.length ? (presentes / lista.length) * 100 : 0}%` }} /></div>
      </header>

      {leitura && <p className="m-3 rounded bg-muted p-2 text-sm">Encerrado — somente leitura.</p>}
      <ul className="space-y-2 p-3">
        {lista.map((p) => {
          const a = d.alunos.get(p.aluno_id);
          const ok = p[campo];
          const semPg = !x.pago(p.id);
          return (
            <li key={p.id}>
              <button
                onClick={() => marcar(p)}
                disabled={leitura || ocupado === p.id}
                className={cn("flex w-full items-center gap-3 rounded-lg border-2 bg-card p-3 text-left transition-colors active:scale-[0.99]", ok ? "border-ok bg-green-50" : "border-border")}
              >
                <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2", ok ? "border-ok bg-ok text-white" : "border-muted-foreground/30")}>
                  {ok && <Check className="h-6 w-6" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{a?.nome}</span>
                  <span className="block text-xs text-muted-foreground">{x.turmaNome.get(p.turma_id ?? "")}</span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {semPg && <span className="flex items-center gap-1 rounded bg-amber-100 px-1.5 text-[11px] font-medium text-amber-800"><AlertTriangle className="h-3 w-3" /> não pago</span>}
                    {p.observacoes && <span className="flex items-center gap-1 rounded bg-blue-100 px-1.5 text-[11px] font-medium text-blue-800"><HeartPulse className="h-3 w-3" /> {p.observacoes}</span>}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
        {!lista.length && <li className="py-10 text-center text-sm text-muted-foreground">Nenhum aluno confirmado neste filtro.</li>}
      </ul>
    </div>
  );
}
