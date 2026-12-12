import { useMemo, useState } from "react";
import { Search, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/data";
import { executar } from "@/lib/acoes";
import { SERIES_SUG } from "@/lib/constantes";
import { porNome } from "@/lib/dominio";
import type { Aluno } from "@/lib/tipos";
import { normalizar } from "@/lib/utils";
import { Button } from "./ui/button";
import { Campo, Input } from "./ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";

export type AlunoForm = Partial<Aluno> & { nome: string };

/** Busca na base por nome, responsável, série/turma ou matrícula. */
export function AlunoPicker({ alunos, onEscolher, onNovo, placeholder = "Buscar aluno, responsável, turma ou matrícula", autoFocus }: {
  alunos: Aluno[]; onEscolher: (a: Aluno) => void; onNovo?: (nome: string) => void; placeholder?: string; autoFocus?: boolean;
}) {
  const [q, setQ] = useState("");
  const [aberto, setAberto] = useState(false);
  const res = useMemo(() => {
    const n = normalizar(q);
    if (!n) return [];
    return alunos
      .filter((a) => a.ativo !== false && (normalizar(a.nome).includes(n) || normalizar(a.responsavel).includes(n) || normalizar(`${a.serie} ${a.turma}`).includes(n) || (a.matricula ?? "") === q.trim()))
      .sort(porNome).slice(0, 8);
  }, [q, alunos]);
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
      <Input
        type="search" className="pl-9" placeholder={placeholder} value={q} autoComplete="off" autoFocus={autoFocus}
        onChange={(e) => { setQ(e.target.value); setAberto(true); }}
        onFocus={() => setAberto(true)} onBlur={() => setTimeout(() => setAberto(false), 180)}
      />
      {aberto && q.trim() && (
        <div className="absolute z-30 mt-1 max-h-80 w-full overflow-y-auto rounded-md border bg-card shadow-lg">
          {res.map((a) => (
            <button key={a.id} type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-muted" onMouseDown={(e) => e.preventDefault()} onClick={() => { onEscolher(a); setQ(""); setAberto(false); }}>
              <b>{a.nome}</b>
              <span className="sub">{[a.serie, a.turma && "turma " + a.turma].filter(Boolean).join(" · ")}{a.responsavel ? " · Resp.: " + a.responsavel : ""}</span>
            </button>
          ))}
          {!res.length && <p className="px-3 py-2 text-sm text-muted-foreground">Nenhum aluno com esse nome na base.</p>}
          {onNovo && (
            <button type="button" className="flex w-full items-center gap-2 border-t px-3 py-2 text-left text-sm font-medium hover:bg-muted" onMouseDown={(e) => e.preventDefault()} onClick={() => { onNovo(q.trim()); setQ(""); setAberto(false); }}>
              <UserPlus className="h-4 w-4" /> Cadastrar “{q.trim()}” como novo aluno
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function CamposAluno({ f, set, series }: { f: AlunoForm; set: (f: AlunoForm) => void; series: string[] }) {
  const up = (k: keyof Aluno, v: string) => set({ ...f, [k]: v });
  return (
    <div className="grid gap-3">
      <Campo rotulo="Nome do aluno"><Input value={f.nome} onChange={(e) => up("nome", e.target.value)} autoFocus /></Campo>
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo rotulo="Série / ano">
          <Input list="dl-series" value={f.serie ?? ""} onChange={(e) => up("serie", e.target.value)} />
          <datalist id="dl-series">{series.map((s) => <option key={s} value={s} />)}</datalist>
        </Campo>
        <Campo rotulo="Turma"><Input value={f.turma ?? ""} onChange={(e) => up("turma", e.target.value)} /></Campo>
        <Campo rotulo="Matrícula"><Input value={f.matricula ?? ""} onChange={(e) => up("matricula", e.target.value)} /></Campo>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo rotulo="Responsável"><Input value={f.responsavel ?? ""} onChange={(e) => up("responsavel", e.target.value)} /></Campo>
        <Campo rotulo="Telefone / WhatsApp"><Input type="tel" value={f.telefone ?? ""} onChange={(e) => up("telefone", e.target.value)} /></Campo>
        <Campo rotulo="E-mail"><Input type="email" value={f.email ?? ""} onChange={(e) => up("email", e.target.value)} /></Campo>
      </div>
    </div>
  );
}

export const seriesDe = (alunos: Aluno[]) => [...new Set([...SERIES_SUG, ...alunos.map((a) => a.serie).filter(Boolean)])];

export async function salvarAluno(f: AlunoForm): Promise<Aluno | undefined> {
  if (!f.nome?.trim()) {
    toast.error("Informe o nome do aluno.");
    return;
  }
  const linha: Partial<Aluno> = {
    nome: f.nome.trim(), serie: (f.serie ?? "").trim(), turma: (f.turma ?? "").trim(), matricula: (f.matricula ?? "").trim() || null,
    responsavel: (f.responsavel ?? "").trim(), telefone: (f.telefone ?? "").trim(), email: (f.email ?? "").trim(), ativo: f.ativo !== false,
  };
  return executar(async () => {
    if (f.id) return (await db.update("alunos", { id: f.id }, linha))[0];
    return (await db.insert("alunos", [linha]))[0];
  }, "Aluno salvo");
}

export function NovoAlunoDialog({ inicial, alunos, onFechar, onSalvo }: { inicial: string; alunos: Aluno[]; onFechar: () => void; onSalvo: (a: Aluno) => void }) {
  const [f, setF] = useState<AlunoForm>({ nome: inicial });
  const [ocupado, setOcupado] = useState(false);
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Cadastrar aluno</DialogTitle>
          <DialogDescription>O aluno fica na base e a venda guarda o histórico de compras dele.</DialogDescription>
        </DialogHeader>
        <CamposAluno f={f} set={setF} series={seriesDe(alunos)} />
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>Cancelar</Button>
          <Button disabled={ocupado} onClick={async () => { setOcupado(true); const a = await salvarAluno(f); setOcupado(false); if (a) onSalvo(a); }}>Salvar aluno</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
