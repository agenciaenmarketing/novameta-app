import { useMemo, useState } from "react";
import { Download, Pencil, Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { db, mudou, useDados } from "@/data";
import { useAuth } from "@/auth/AuthContext";
import type { Aluno } from "@/lib/types";
import { normalizar } from "@/lib/utils";
import { exportar } from "@/lib/exportar";
import { matriculaPorNome } from "@/lib/importacao";
import { Busca, Cabecalho, Carregando, Erro, Vazio } from "@/components/comum";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Campo, Checkbox, Input, Select } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ImportarAlunos } from "./ImportarAlunos";

export default function Alunos() {
  const { pode } = useAuth();
  const { dados, carregando, erro } = useDados(async () => {
    const [alunos, turmas] = await Promise.all([db.select("alunos"), db.select("turmas")]);
    return { alunos: alunos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), turmas: turmas.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")) };
  });
  const [busca, setBusca] = useState("");
  const [turma, setTurma] = useState("");
  const [inativos, setInativos] = useState(false);
  const [edit, setEdit] = useState<Partial<Aluno> | null>(null);
  const [importar, setImportar] = useState(false);

  const turmaNome = useMemo(() => new Map(dados?.turmas.map((t) => [t.id, t.nome])), [dados]);
  const lista = useMemo(() => {
    if (!dados) return [];
    const q = normalizar(busca);
    return dados.alunos.filter((a) =>
      (inativos || a.ativo) && (!turma || a.turma_id === turma) &&
      (!q || normalizar(a.nome).includes(q) || a.matricula.includes(q) || normalizar(a.responsavel ?? "").includes(q)));
  }, [dados, busca, turma, inativos]);

  const salvar = async () => {
    if (!edit?.nome?.trim() || !edit.turma_id) return toast.error("Nome completo e série/turma são obrigatórios.");
    const campos = {
      matricula: edit.matricula?.trim() || matriculaPorNome(edit.nome), nome: edit.nome.trim(), turma_id: edit.turma_id || null,
      responsavel: edit.responsavel || null, telefone: edit.telefone || null, email: edit.email || null, ativo: edit.ativo ?? true,
    };
    try {
      if (edit.id) await db.update("alunos", { id: edit.id }, campos);
      else await db.insert("alunos", [campos]);
      toast.success("Aluno salvo.");
      setEdit(null);
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <>
      <Cabecalho
        titulo="Base de alunos"
        descricao="Base fixa de alunos usada em todos os passeios e eventos. Atualize pela planilha do SophiA (nome completo e série) ou cadastre manualmente."
        acoes={
          <>
            <Button variant="outline" onClick={() => exportar("alunos", lista.map((a) => ({ Matrícula: a.matricula, Nome: a.nome, Turma: turmaNome.get(a.turma_id ?? "") ?? "", Responsável: a.responsavel, Telefone: a.telefone, "E-mail": a.email, Ativo: a.ativo ? "Sim" : "Não" })))}>
              <Download /> Exportar
            </Button>
            {pode.editarPedagogico && (
              <>
                <Button variant="outline" onClick={() => setImportar(true)}><Upload /> Atualizar base (planilha)</Button>
                <Button onClick={() => setEdit({ ativo: true })}><Plus /> Novo aluno</Button>
              </>
            )}
          </>
        }
      />
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <Busca valor={busca} onChange={setBusca} placeholder="Nome, matrícula ou responsável" />
        <Select className="sm:w-48" value={turma} onChange={(e) => setTurma(e.target.value)}>
          <option value="">Todas as turmas</option>
          {dados?.turmas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
        </Select>
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={inativos} onChange={setInativos} /> Mostrar inativos</label>
        <span className="text-sm text-muted-foreground sm:ml-auto">{lista.length} aluno(s)</span>
      </div>
      {carregando ? <Carregando /> : erro ? <Erro msg={erro} /> : !lista.length ? (
        <Vazio titulo="Nenhum aluno encontrado" descricao="Importe a lista do SophiA ou cadastre manualmente." acao={pode.editarPedagogico && <Button onClick={() => setImportar(true)}><Upload /> Importar</Button>} />
      ) : (
        <Card className="overflow-x-auto">
          <table className="tabela">
            <thead><tr><th>Matrícula</th><th>Nome</th><th>Turma</th><th className="hidden md:table-cell">Responsável</th><th className="hidden md:table-cell">Telefone</th><th /></tr></thead>
            <tbody>
              {lista.map((a) => (
                <tr key={a.id} className={a.ativo ? "" : "opacity-50"}>
                  <td className="font-mono text-xs">{a.matricula.startsWith("NOME-") ? "—" : a.matricula}</td>
                  <td className="font-medium">{a.nome} {!a.ativo && <Badge variant="cinza">inativo</Badge>}</td>
                  <td>{turmaNome.get(a.turma_id ?? "") ?? "—"}</td>
                  <td className="hidden md:table-cell">{a.responsavel ?? "—"}</td>
                  <td className="hidden md:table-cell">{a.telefone ?? "—"}</td>
                  <td className="text-right">{pode.editarPedagogico && <Button size="icon" variant="ghost" onClick={() => setEdit(a)} aria-label="Editar"><Pencil /></Button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{edit?.id ? "Editar aluno" : "Novo aluno"}</DialogTitle></DialogHeader>
          {edit && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Matrícula (opcional)"><Input value={edit.matricula?.startsWith("NOME-") ? "" : edit.matricula ?? ""} onChange={(e) => setEdit({ ...edit, matricula: e.target.value })} /></Campo>
              <Campo rotulo="Série / turma *">
                <Select value={edit.turma_id ?? ""} onChange={(e) => setEdit({ ...edit, turma_id: e.target.value || null })}>
                  <option value="">—</option>
                  {dados?.turmas.filter((t) => t.ativo).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                </Select>
              </Campo>
              <Campo rotulo="Nome completo *" className="sm:col-span-2"><Input value={edit.nome ?? ""} onChange={(e) => setEdit({ ...edit, nome: e.target.value })} /></Campo>
              <Campo rotulo="Responsável" className="sm:col-span-2"><Input value={edit.responsavel ?? ""} onChange={(e) => setEdit({ ...edit, responsavel: e.target.value })} /></Campo>
              <Campo rotulo="Telefone (WhatsApp)"><Input value={edit.telefone ?? ""} onChange={(e) => setEdit({ ...edit, telefone: e.target.value })} placeholder="(11) 99999-9999" /></Campo>
              <Campo rotulo="E-mail"><Input type="email" value={edit.email ?? ""} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Campo>
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={edit.ativo ?? true} onChange={(v) => setEdit({ ...edit, ativo: v })} /> Ativo</label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)}>Cancelar</Button>
            <Button onClick={salvar}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {importar && dados && <ImportarAlunos alunos={dados.alunos} turmas={dados.turmas} onFechar={() => setImportar(false)} />}
    </>
  );
}
