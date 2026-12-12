import { useState } from "react";
import { Navigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthContext";
import { db } from "@/data";
import { DEMO_USUARIOS } from "@/data/seed";
import { PAPEIS } from "@/lib/constantes";
import { Logo } from "@/components/comum";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Campo, Input } from "@/components/ui/input";

export default function Login() {
  const { usuario, carregando } = useAuth();
  const [modo, setModo] = useState<"entrar" | "cadastrar">("entrar");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [nome, setNome] = useState("");
  const [enviando, setEnviando] = useState(false);

  if (!carregando && usuario) return <Navigate to="/" replace />;

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    try {
      if (modo === "entrar") await db.entrar(email, senha);
      else {
        await db.cadastrar(email, senha, nome);
        toast.success("Conta criada. Verifique seu e-mail para confirmar o acesso.");
      }
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-marca-grafite p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <Logo className="h-20" />
          <CardTitle className="text-xl">Uniformes</CardTitle>
          <CardDescription>Colégio Nova Meta</CardDescription>
        </CardHeader>
        <CardContent>
          {db.modo === "demo" ? (
            <div className="space-y-3">
              <p className="rounded-md bg-accent p-3 text-sm">
                <strong>Ambiente de teste.</strong> Dados fictícios salvos só neste navegador. Escolha um usuário para entrar:
              </p>
              {DEMO_USUARIOS.map((u) => (
                <Button key={u.profile.id} variant={u.papel === "direcao" ? "marca" : "outline"} className="w-full justify-start" onClick={() => db.trocarUsuarioDemo?.(u.profile.id)}>
                  {u.profile.nome}
                  <span className="ml-auto text-xs opacity-60">{PAPEIS[u.papel]}</span>
                </Button>
              ))}
              <p className="text-xs text-muted-foreground">Para usar com banco real, configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY.</p>
            </div>
          ) : (
            <form onSubmit={enviar} className="space-y-4">
              {modo === "cadastrar" && (
                <Campo rotulo="Nome">
                  <Input value={nome} onChange={(e) => setNome(e.target.value)} required autoComplete="name" />
                </Campo>
              )}
              <Campo rotulo="E-mail">
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
              </Campo>
              <Campo rotulo="Senha">
                <Input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required minLength={6} autoComplete={modo === "entrar" ? "current-password" : "new-password"} />
              </Campo>
              <Button type="submit" variant="marca" className="w-full" disabled={enviando}>
                {modo === "entrar" ? "Entrar" : "Criar conta"}
              </Button>
              {modo === "entrar" && (
                <button type="button" className="w-full text-center text-sm text-muted-foreground underline" onClick={async () => {
                  if (!email) return toast.error("Digite seu e-mail acima e clique de novo em “Esqueci minha senha”.");
                  try {
                    await db.recuperarSenha(email);
                    toast.success("Enviamos um link para criar uma nova senha. Confira também o spam.");
                  } catch (err) {
                    toast.error((err as Error).message);
                  }
                }}>
                  Esqueci minha senha
                </button>
              )}
              <button type="button" className="w-full text-center text-sm text-muted-foreground underline" onClick={() => setModo(modo === "entrar" ? "cadastrar" : "entrar")}>
                {modo === "entrar" ? "Primeiro acesso? Criar conta" : "Já tenho conta"}
              </button>
              {modo === "cadastrar" && (
                <p className="text-xs text-muted-foreground">O primeiro cadastro do sistema vira Direção. Os demais entram por convite da Direção (em Usuários) ou precisam ter o perfil liberado por ela.</p>
              )}
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
