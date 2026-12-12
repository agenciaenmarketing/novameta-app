import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { db, mudou, useDados } from "@/data";
import { useAuth } from "@/auth/AuthContext";
import type { Segmento, Turma } from "@/lib/types";
import { SEGMENTOS } from "@/lib/rotulos";
import { Cabecalho, Carregando, Erro, Vazio } from "@/components/comum";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Campo, Checkbox, Input, Select } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function Turmas() {
  const { pode } = useAuth();
  const { dados, carregando, erro } = useDados(async () => {
    const [turmas, alunos] = await Promise.all([db.select("turmas"), db.select("alunos", { ativo: true })]);
    const cont = new Map<string, number>();
    alunos.forEach((a) => a.turma_id && cont.set(a.turma_id, (cont.get(a.turma_id) ?? 0) + 1));
    return { turmas: turmas.sort((a, b) => b.ano_letivo - a.ano_letivo || a.nome.localeCompare(b.nome, "pt-BR")), cont };
  });
  const [edit, setEdit] = useState<Partial<Turma> | null>(null);

  const salvar = async () => {
    if (!edit?.nome || !edit.segmento) return toast.error("Informe nome e segmento.");
    try {
      const campos = { nome: edit.nome.trim(), segmento: edit.segmento, ano_letivo: Number(edit.ano_letivo) || new Date().getFullYear(), professor: edit.professor || null, ativo: edit.ativo ?? true };
      if (edit.id) await db.update("turmas", { id: edit.id }, campos);
      else await db.insert("turmas", [campos]);
      toast.success("Turma salva.");
      setEdit(null);
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <>
      <Cabecalho
        titulo="Turmas"
        descricao="Turmas por segmento e ano letivo, com professor(a) responsável."
        acoes={pode.editarPedagogico && <Button onClick={() => setEdit({ segmento: "fund1", ano_letivo: new Date().getFullYear(), ativo: true })}><Plus /> Nova turma</Button>}
      />
      {carregando ? <Carregando /> : erro ? <Erro msg={erro} /> : !dados?.turmas.length ? (
        <Vazio titulo="Nenhuma turma cadastrada" descricao="Cadastre manualmente ou importe a planilha do SophiA em Alunos — as turmas são criadas automaticamente." />
      ) : (
        <Card className="overflow-x-auto">
          <table className="tabela">
            <thead><tr><th>Turma</th><th>Segmento</th><th>Ano letivo</th><th>Professor(a)</th><th className="text-right">Alunos ativos</th><th /></tr></thead>
            <tbody>
              {dados.turmas.map((t) => (
                <tr key={t.id} className={t.ativo ? "" : "opacity-50"}>
                  <td className="font-medium">{t.nome} {!t.ativo && <Badge variant="cinza">inativa</Badge>}</td>
                  <td>{SEGMENTOS[t.segmento]}</td>
                  <td>{t.ano_letivo}</td>
                  <td>{t.professor ?? "—"}</td>
                  <td className="text-right">{dados.cont.get(t.id) ?? 0}</td>
                  <td className="text-right">{pode.editarPedagogico && <Button size="icon" variant="ghost" onClick={() => setEdit(t)} aria-label="Editar"><Pencil /></Button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{edit?.id ? "Editar turma" : "Nova turma"}</DialogTitle></DialogHeader>
          {edit && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Nome" className="sm:col-span-2"><Input value={edit.nome ?? ""} onChange={(e) => setEdit({ ...edit, nome: e.target.value })} placeholder="5º Ano A" /></Campo>
              <Campo rotulo="Segmento">
                <Select value={edit.segmento} onChange={(e) => setEdit({ ...edit, segmento: e.target.value as Segmento })}>
                  {Object.entries(SEGMENTOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </Select>
              </Campo>
              <Campo rotulo="Ano letivo"><Input type="number" value={edit.ano_letivo ?? ""} onChange={(e) => setEdit({ ...edit, ano_letivo: Number(e.target.value) })} /></Campo>
              <Campo rotulo="Professor(a) responsável" className="sm:col-span-2"><Input value={edit.professor ?? ""} onChange={(e) => setEdit({ ...edit, professor: e.target.value })} /></Campo>
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={edit.ativo ?? true} onChange={(v) => setEdit({ ...edit, ativo: v })} /> Ativa</label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)}>Cancelar</Button>
            <Button onClick={salvar}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
