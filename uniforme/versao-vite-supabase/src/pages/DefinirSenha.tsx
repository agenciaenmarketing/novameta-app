import { useState } from "react";
import { toast } from "sonner";
import { db } from "@/data";
import { senhaDefinida } from "@/data/supabaseBackend";
import { useAuth } from "@/auth/AuthContext";
import { Logo } from "@/components/comum";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Campo, Input } from "@/components/ui/input";

/** Primeiro acesso por convite ou recuperação: a pessoa cria a própria senha. */
export default function DefinirSenha({ onPronto }: { onPronto: () => void }) {
  const { usuario } = useAuth();
  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [salvando, setSalvando] = useState(false);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (senha.length < 8) return toast.error("Use pelo menos 8 caracteres.");
    if (senha !== confirma) return toast.error("As senhas não conferem.");
    setSalvando(true);
    try {
      await db.definirSenha(senha);
      senhaDefinida();
      toast.success("Senha criada. Use-a nos próximos acessos.");
      onPronto();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-marca-grafite p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <Logo className="h-20" />
          <CardTitle className="text-xl">Crie sua senha</CardTitle>
          <CardDescription>{usuario?.profile.email}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={salvar} className="space-y-4">
            <Campo rotulo="Nova senha" ajuda="Mínimo de 8 caracteres.">
              <Input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="new-password" required />
            </Campo>
            <Campo rotulo="Repita a senha">
              <Input type="password" value={confirma} onChange={(e) => setConfirma(e.target.value)} autoComplete="new-password" required />
            </Campo>
            <Button type="submit" variant="marca" className="w-full" disabled={salvando}>Salvar senha e entrar</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
