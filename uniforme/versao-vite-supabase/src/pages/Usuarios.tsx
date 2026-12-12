import { useState } from "react";
import { Pencil, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { db, mudou, useDados } from "@/data";
import { useAuth } from "@/auth/AuthContext";
import type { Papel } from "@/lib/tipos";
import { PAPEIS } from "@/lib/constantes";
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
    const [profiles, roles] = await Promise.all([db.select("profiles"), db.select("user_roles")]);
    return { profiles: profiles.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), roles };
  });
  const [convite, setConvite] = useState<{ nome: string; email: string; papel: Papel } | null>(null);
  const [editarNome, setEditarNome] = useState<{ id: string; nome: string } | null>(null);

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
    try {
      await db.convidarUsuario(convite.email.trim(), convite.nome.trim(), convite.papel);
      toast.success(db.modo === "demo" ? "Usuário criado (demonstração)." : "Convite enviado por e-mail.");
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
        descricao="Convide a equipe e defina o perfil de acesso: Vendedor (secretaria) ou Direção. Mesmo controle do sistema de passeios."
        acoes={<Button onClick={() => setConvite({ nome: "", email: "", papel: "vendedor" })}><UserPlus /> Convidar</Button>}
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
                    </td>
                    <td className="hidden sm:table-cell">{u.email}</td>
                    {(Object.keys(PAPEIS) as Papel[]).map((p) => (
                      <td key={p} className="text-center">
                        <Checkbox checked={papeis.includes(p)} disabled={!u.ativo || (eu && p === "direcao")} onChange={(v) => togglePapel(u.id, p, v)} aria-label={`${PAPEIS[p]} para ${u.nome}`} />
                      </td>
                    ))}
                    <td className="text-right">
                      {!eu && <Button size="sm" variant={u.ativo ? "outline" : "secondary"} onClick={() => ativar(u.id, u.nome, !u.ativo)}>{u.ativo ? "Desativar" : "Reativar"}</Button>}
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
