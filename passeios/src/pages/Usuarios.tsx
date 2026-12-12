import { useState } from "react";
import { Pencil, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { db, mudou, useDados } from "@/data";
import { useAuth } from "@/auth/AuthContext";
import type { Papel } from "@/lib/types";
import { PAPEIS } from "@/lib/rotulos";
import { Cabecalho, Carregando, Erro, useConfirmar } from "@/components/comum";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Campo, Checkbox, Input, Select } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function Usuarios() {
  const { usuario, atualizar } = useAuth();
  const { confirmar, dialogo } = useConfirmar();
  const { dados, carregando, erro } = useDados(async () => {
    const [profiles, roles, vinculos, turmas] = await Promise.all([db.select("profiles"), db.select("user_roles"), db.select("professor_turmas"), db.select("turmas", { ativo: true })]);
    return {
      profiles: profiles.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), roles, vinculos,
      turmas: turmas.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true })),
    };
  });
  const [convite, setConvite] = useState<{ nome: string; email: string; papel: Papel; turmas: string[] } | null>(null);
  const [editarNome, setEditarNome] = useState<{ id: string; nome: string } | null>(null);
  const [turmasDe, setTurmasDe] = useState<{ id: string; nome: string; turmas: string[] } | null>(null);
  const turmasDoUsuario = (id: string) => dados?.vinculos.filter((v) => v.user_id === id).map((v) => v.turma_id) ?? [];
  const nomeTurma = (id: string) => dados?.turmas.find((t) => t.id === id)?.nome ?? "";

  const salvarTurmas = async (userId: string, turmas: string[]) => {
    await db.remove("professor_turmas", { user_id: userId });
    if (turmas.length) await db.insert("professor_turmas", turmas.map((turma_id) => ({ user_id: userId, turma_id })));
  };

  const papeisDe = (id: string) => dados?.roles.filter((r) => r.user_id === id).map((r) => r.role) ?? [];

  const togglePapel = async (userId: string, papel: Papel, ligado: boolean) => {
    const atuais = papeisDe(userId);
    const novos = ligado ? [...new Set([...atuais, papel])] : atuais.filter((p) => p !== papel);
    try {
      await db.definirPapeis(userId, novos);
      toast.success("Perfis atualizados.");
      mudou();
      if (userId === usuario?.profile.id) atualizar();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const ativar = async (userId: string, nome: string, ativo: boolean) => {
    if (!ativo && !(await confirmar(`Desativar ${nome}?`, { descricao: "A pessoa perde o acesso imediatamente. É possível reativar depois.", perigo: true, acao: "Desativar" }))) return;
    try {
      await db.ativarUsuario(userId, ativo);
      toast.success(ativo ? "Usuário reativado." : "Usuário desativado.");
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const excluir = async (userId: string, nome: string) => {
    if (!(await confirmar(`Apagar ${nome}?`, { descricao: "A conta é apagada de vez: a pessoa perde o acesso e sai desta lista. O que ela já registrou nos eventos continua salvo. Para um afastamento temporário, use Desativar.", perigo: true, acao: "Apagar usuário" }))) return;
    try {
      await db.excluirUsuario!(userId);
      toast.success("Usuário apagado.");
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const salvarNome = async () => {
    const nome = editarNome?.nome.trim();
    if (!editarNome || !nome) return toast.error("Informe o nome.");
    try {
      await db.update("profiles", { id: editarNome.id }, { nome });
      toast.success("Nome atualizado.");
      setEditarNome(null);
      mudou();
      if (editarNome.id === usuario?.profile.id) atualizar();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const convidar = async () => {
    if (!convite?.email || !convite.nome) return toast.error("Informe nome e e-mail.");
    if (convite.papel === "professor" && !convite.turmas.length) return toast.error("Escolha ao menos uma turma do(a) professor(a).");
    try {
      const novoId = await db.convidarUsuario(convite.email.trim(), convite.nome.trim(), convite.papel);
      if (convite.papel === "professor" && novoId) await salvarTurmas(novoId, convite.turmas);
      const link = db.ultimoConvite?.();
      if (link) {
        toast.success("Convite enviado por e-mail.", {
          description: "Se não chegar, copie o link e mande por outro canal (vale 7 dias, uso único).",
          duration: 20000,
          action: { label: "Copiar link", onClick: () => navigator.clipboard?.writeText(link).then(() => toast.success("Link copiado.")) },
        });
      } else {
        toast.success(db.modo === "demo" ? "Usuário criado (demonstração)." : db.modo === "api" ? "Perfil liberado (a pessoa já tem acesso ao portal)." : "Convite enviado por e-mail.");
      }
      setConvite(null);
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <>
      {dialogo}
      <Cabecalho
        titulo="Usuários"
        descricao="Convide a equipe, defina o perfil de acesso, desative ou apague contas."
        acoes={<Button onClick={() => setConvite({ nome: "", email: "", papel: "coordenacao", turmas: [] })}><UserPlus /> Convidar</Button>}
      />
      {carregando ? <Carregando /> : erro ? <Erro msg={erro} /> : (
        <Card className="overflow-x-auto">
          <table className="tabela">
            <thead><tr><th>Nome</th><th className="hidden sm:table-cell">E-mail</th>{(Object.keys(PAPEIS) as Papel[]).map((p) => <th key={p} className="text-center">{PAPEIS[p].split(" ")[0]}</th>)}<th /></tr></thead>
            <tbody>
              {dados?.profiles.map((u) => {
                const papeis = papeisDe(u.id);
                const eu = u.id === usuario?.profile.id;
                return (
                  <tr key={u.id} className={u.ativo ? "" : "opacity-50"}>
                    <td className="font-medium">
                      {u.nome}{" "}
                      <button type="button" className="inline-flex align-middle text-muted-foreground hover:text-foreground" onClick={() => setEditarNome({ id: u.id, nome: u.nome })} aria-label={`Editar nome de ${u.nome}`} title="Editar nome"><Pencil className="h-3.5 w-3.5" /></button>
                      {" "}{eu && <Badge variant="marca">você</Badge>} {!u.ativo && <Badge variant="cinza">desativado</Badge>}
                      {papeis.includes("professor") && (
                        <button type="button" className="mt-0.5 block text-left text-xs font-normal text-muted-foreground hover:underline" onClick={() => setTurmasDe({ id: u.id, nome: u.nome, turmas: turmasDoUsuario(u.id) })}>
                          Turmas: {turmasDoUsuario(u.id).map(nomeTurma).join(", ") || "nenhuma — clique para vincular"}
                        </button>
                      )}
                    </td>
                    <td className="hidden sm:table-cell">{u.email}</td>
                    {(Object.keys(PAPEIS) as Papel[]).map((p) => (
                      <td key={p} className="text-center">
                        <Checkbox checked={papeis.includes(p)} disabled={!u.ativo || (eu && p === "direcao")} onChange={(v) => togglePapel(u.id, p, v)} aria-label={`${PAPEIS[p]} para ${u.nome}`} />
                      </td>
                    ))}
                    <td className="text-right">
                      {!eu && (
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant={u.ativo ? "outline" : "secondary"} onClick={() => ativar(u.id, u.nome, !u.ativo)}>{u.ativo ? "Desativar" : "Reativar"}</Button>
                          {db.excluirUsuario && <Button size="icon" variant="ghost" className="text-erro" onClick={() => excluir(u.id, u.nome)} aria-label={`Apagar ${u.nome}`} title="Apagar usuário"><Trash2 /></Button>}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      <Dialog open={!!editarNome} onOpenChange={(o) => !o && setEditarNome(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar nome</DialogTitle>
            <DialogDescription>O nome aparece no sistema e nos registros de quem fez cada alteração.</DialogDescription>
          </DialogHeader>
          {editarNome && (
            <Campo rotulo="Nome completo">
              <Input autoFocus value={editarNome.nome} onChange={(e) => setEditarNome({ ...editarNome, nome: e.target.value })} onKeyDown={(e) => e.key === "Enter" && salvarNome()} />
            </Campo>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditarNome(null)}>Cancelar</Button>
            <Button onClick={salvarNome}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!turmasDe} onOpenChange={(o) => !o && setTurmasDe(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Turmas — {turmasDe?.nome}</DialogTitle>
            <DialogDescription>O(a) professor(a) vê só os eventos dessas turmas.</DialogDescription>
          </DialogHeader>
          {turmasDe && <EscolherTurmas turmas={dados?.turmas ?? []} sel={turmasDe.turmas} onChange={(t) => setTurmasDe({ ...turmasDe, turmas: t })} />}
          <DialogFooter>
            <Button variant="outline" onClick={() => setTurmasDe(null)}>Cancelar</Button>
            <Button onClick={async () => {
              try {
                await salvarTurmas(turmasDe!.id, turmasDe!.turmas);
                toast.success("Turmas atualizadas.");
                setTurmasDe(null);
                mudou();
              } catch (e) { toast.error((e as Error).message); }
            }}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!convite} onOpenChange={(o) => !o && setConvite(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Convidar usuário</DialogTitle>
            <DialogDescription>A pessoa recebe um e-mail para definir a senha.</DialogDescription>
          </DialogHeader>
          {convite && (
            <div className="grid gap-3">
              <Campo rotulo="Nome"><Input value={convite.nome} onChange={(e) => setConvite({ ...convite, nome: e.target.value })} /></Campo>
              <Campo rotulo="E-mail"><Input type="email" value={convite.email} onChange={(e) => setConvite({ ...convite, email: e.target.value })} /></Campo>
              <Campo rotulo="Perfil">
                <Select value={convite.papel} onChange={(e) => setConvite({ ...convite, papel: e.target.value as Papel })}>
                  {(Object.keys(PAPEIS) as Papel[]).map((p) => <option key={p} value={p}>{PAPEIS[p]}</option>)}
                </Select>
              </Campo>
              {convite.papel === "professor" && (
                <Campo rotulo="Turmas do(a) professor(a)" ajuda="Ele(a) só verá os eventos dessas turmas.">
                  <EscolherTurmas turmas={dados?.turmas ?? []} sel={convite.turmas} onChange={(t) => setConvite({ ...convite, turmas: t })} />
                </Campo>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConvite(null)}>Cancelar</Button>
            <Button onClick={convidar}>Convidar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function EscolherTurmas({ turmas, sel, onChange }: { turmas: { id: string; nome: string }[]; sel: string[]; onChange: (t: string[]) => void }) {
  return (
    <div className="grid max-h-60 gap-1.5 overflow-y-auto sm:grid-cols-3">
      {turmas.map((t) => (
        <label key={t.id} className="flex cursor-pointer items-center gap-2 rounded border px-2 py-1.5 text-sm hover:bg-muted/40">
          <Checkbox checked={sel.includes(t.id)} onChange={(v) => onChange(v ? [...sel, t.id] : sel.filter((x) => x !== t.id))} />
          {t.nome}
        </label>
      ))}
      {!turmas.length && <p className="text-sm text-muted-foreground">Cadastre as turmas primeiro (base de alunos).</p>}
    </div>
  );
}
